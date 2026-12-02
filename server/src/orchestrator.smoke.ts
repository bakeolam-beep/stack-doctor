import { randomUUID } from 'node:crypto';
import { runChecks } from './orchestrator.js';
import { onCheckEvent } from './event-bus.js';
import db from './db.js';
import type { CheckEvent } from './types/events.js';

let passed = 0;
let failed = 0;

function check(name: string, condition: boolean): void {
  if (condition) {
    passed++;
    console.log(`  PASS ${name}`);
  } else {
    failed++;
    console.log(`  FAIL ${name}`);
  }
}

const checkId = randomUUID();
const url = 'https://example.com';
const events: CheckEvent[] = [];

console.log(`Starting orchestrator run`);
console.log(`  checkId: ${checkId}`);
console.log(`  url:     ${url}`);

const unsubscribe = onCheckEvent(checkId, (event) => {
  events.push(event);
  const moduleTag = 'module' in event ? ` (${event.module})` : '';
  console.log(`  [event] ${event.type}${moduleTag}`);
});

await runChecks(checkId, url);

unsubscribe();

console.log('\n--- Assertions ---');

// 1-2: Event envelope
check('first event is check_started', events[0]?.type === 'check_started');
check('last event is check_complete',
  events[events.length - 1]?.type === 'check_complete');

// 3-4: No duplicate terminal events
check('exactly 1 check_started',
  events.filter((e) => e.type === 'check_started').length === 1);
check('exactly 1 check_complete',
  events.filter((e) => e.type === 'check_complete').length === 1);

// 5-7: All five module_results present
const moduleResults = events.filter((e) => e.type === 'module_result');
check('exactly 5 module_result events', moduleResults.length === 5);

const modules = new Set(
  moduleResults
    .filter((e): e is Extract<CheckEvent, { type: 'module_result' }> => e.type === 'module_result')
    .map((e) => e.module)
);
check('modules are dns, http, tls, websocket, headers',
  modules.size === 5 &&
  modules.has('dns') &&
  modules.has('http') &&
  modules.has('tls') &&
  modules.has('websocket') &&
  modules.has('headers'));

// 8: No probe crashes
const moduleErrors = events.filter((e) => e.type === 'module_error');
check('no module_error events', moduleErrors.length === 0);

// 9: Exactly one verdict
const verdictEvents = events.filter((e) => e.type === 'verdict');
check('exactly 1 verdict event', verdictEvents.length === 1);

// 10: Verdict value is valid
const verdictEvent = verdictEvents[0];
const verdictValue = verdictEvent?.type === 'verdict' ? verdictEvent.verdict : null;
check('verdict is one of the four valid values',
  verdictValue === 'healthy' ||
  verdictValue === 'config_issue' ||
  verdictValue === 'upstream_outage' ||
  verdictValue === 'unknown');

// 11: Verdict is not unknown (all 5 modules completed → should be determinate)
check('verdict is not unknown (all 5 modules completed)',
  verdictValue !== 'unknown');

// 12-13: Verdict ordering
const verdictIndex = events.findIndex((e) => e.type === 'verdict');
const lastModuleResultIndex = events
  .map((e, i) => ({ e, i }))
  .filter(({ e }) => e.type === 'module_result')
  .pop()?.i ?? -1;
const completeIndex = events.findIndex((e) => e.type === 'check_complete');
check('verdict comes after all module_results',
  verdictIndex > lastModuleResultIndex);
check('verdict comes before check_complete',
  verdictIndex < completeIndex);

// 14-18: Verdict shape
check('verdict has evidence array',
  verdictEvent?.type === 'verdict' && Array.isArray(verdictEvent.evidence));
check('verdict has hypotheses array',
  verdictEvent?.type === 'verdict' && Array.isArray(verdictEvent.hypotheses));

// 19-20: DB persistence
const dbCheckRow = db
  .prepare('SELECT id, target_url, verdict, verdict_confidence FROM checks WHERE id = ?')
  .get(checkId) as
  | { id: string; target_url: string; verdict: string | null; verdict_confidence: number | null }
  | undefined;
check('DB has 1 checks row for this checkId', dbCheckRow !== undefined);
check('DB check target_url matches', dbCheckRow?.target_url === url);
check('DB check verdict populated',
  typeof dbCheckRow?.verdict === 'string' && dbCheckRow.verdict.length > 0);

// 20-21: DB results
const dbResultRows = db
  .prepare('SELECT module FROM check_results WHERE check_id = ? ORDER BY id')
  .all(checkId) as Array<{ module: string }>;
check('DB has 5 check_results rows', dbResultRows.length === 5);

const dbModules = new Set(dbResultRows.map((r) => r.module));
check('DB modules are dns, http, tls, websocket, headers',
  dbModules.size === 5 &&
  dbModules.has('dns') &&
  dbModules.has('http') &&
  dbModules.has('tls') &&
  dbModules.has('websocket') &&
  dbModules.has('headers'));

// Print verdict details for the user
console.log('\n--- Verdict details ---');
console.log('  verdict:   ', verdictValue);
if (verdictEvent?.type === 'verdict') {
  console.log('  confidence:', verdictEvent.confidence);
  console.log('  evidence:');
  for (const ev of verdictEvent.evidence) {
    console.log('    -', ev);
  }
  console.log('  hypotheses:', JSON.stringify(verdictEvent.hypotheses));
}

// Cleanup
console.log('\n--- Cleanup ---');
db.prepare('DELETE FROM check_results WHERE check_id = ?').run(checkId);
db.prepare('DELETE FROM checks WHERE id = ?').run(checkId);
console.log('  cleaned up rows for checkId:', checkId);

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed === 0 ? 0 : 1);
