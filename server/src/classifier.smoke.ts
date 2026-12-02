import { classify } from './classifier.js';
import type { ClassifierInput } from './classifier.js';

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

// ============================================================
// Case 1 — Healthy: all modules pass, no hypotheses.
// ============================================================

console.log('\n--- Case 1: all healthy ---');
const case1: ClassifierInput[] = [
  { module: 'dns', status: 'pass', hypotheses: [] },
  { module: 'http', status: 'pass', hypotheses: [] },
  { module: 'tls', status: 'pass', hypotheses: [] },
  { module: 'headers', status: 'warn', hypotheses: [] },
  { module: 'websocket', status: 'pass', hypotheses: [] },
];
const r1 = classify(case1);
console.log('    verdict:', r1.verdict, '| confidence:', r1.confidence);
console.log('    evidence:', r1.evidence);
check('verdict is healthy', r1.verdict === 'healthy');
check('confidence is 1.0', r1.confidence === 1.0);
check('no hypotheses', r1.hypotheses.length === 0);

// ============================================================
// Case 2 — Expired cert alone: strong config signal.
// ============================================================

console.log('\n--- Case 2: expired cert ---');
const case2: ClassifierInput[] = [
  { module: 'dns', status: 'pass', hypotheses: [] },
  { module: 'http', status: 'pass', hypotheses: [] },
  { module: 'tls', status: 'fail', hypotheses: ['H_TLS_EXPIRED'] },
  { module: 'headers', status: 'pass', hypotheses: [] },
  { module: 'websocket', status: 'pass', hypotheses: [] },
];
const r2 = classify(case2);
console.log('    verdict:', r2.verdict, '| confidence:', r2.confidence);
check('verdict is config_issue', r2.verdict === 'config_issue');
check('confidence is 1.0 (only config signal)', r2.confidence === 1.0);
check('hypotheses includes H_TLS_EXPIRED', r2.hypotheses.includes('H_TLS_EXPIRED'));

// ============================================================
// Case 3 — HTTP 500 alone: strong upstream signal.
// ============================================================

console.log('\n--- Case 3: HTTP 500 ---');
const case3: ClassifierInput[] = [
  { module: 'dns', status: 'pass', hypotheses: [] },
  { module: 'http', status: 'fail', hypotheses: ['H_HTTP_5XX'] },
  { module: 'tls', status: 'pass', hypotheses: [] },
  { module: 'headers', status: 'warn', hypotheses: [] },
];
const r3 = classify(case3);
console.log('    verdict:', r3.verdict, '| confidence:', r3.confidence);
check('verdict is upstream_outage', r3.verdict === 'upstream_outage');
check('confidence is 1.0 (only upstream signal)', r3.confidence === 1.0);
check('hypotheses includes H_HTTP_5XX', r3.hypotheses.includes('H_HTTP_5XX'));

// ============================================================
// Case 4 — Expired cert + HTTP 500: contradictory.
// config_weight = 1.0, upstream_weight = 1.0 → unknown.
// ============================================================

console.log('\n--- Case 4: expired cert + HTTP 500 (contradictory) ---');
const case4: ClassifierInput[] = [
  { module: 'dns', status: 'pass', hypotheses: [] },
  { module: 'http', status: 'fail', hypotheses: ['H_HTTP_5XX'] },
  { module: 'tls', status: 'fail', hypotheses: ['H_TLS_EXPIRED'] },
];
const r4 = classify(case4);
console.log('    verdict:', r4.verdict, '| confidence:', r4.confidence);
check('verdict is unknown (equal weights)', r4.verdict === 'unknown');
check('confidence is 0.0', r4.confidence === 0.0);
check('both hypotheses listed', r4.hypotheses.includes('H_TLS_EXPIRED') && r4.hypotheses.includes('H_HTTP_5XX'));

// ============================================================
// Case 5 — DNS NXDOMAIN + WebSocket 4xx: strong config signal.
// config = 0.9 + 0.9 = 1.8, upstream = 0.
// ============================================================

console.log('\n--- Case 5: DNS NXDOMAIN + WS 4xx ---');
const case5: ClassifierInput[] = [
  { module: 'dns', status: 'fail', hypotheses: ['H_DNS_NXDOMAIN'] },
  { module: 'http', status: 'fail', hypotheses: [] },
  { module: 'websocket', status: 'fail', hypotheses: ['H_WS_UPGRADE_4XX'] },
];
const r5 = classify(case5);
console.log('    verdict:', r5.verdict, '| confidence:', r5.confidence);
check('verdict is config_issue', r5.verdict === 'config_issue');
check('confidence is 1.0', r5.confidence === 1.0);
check('both hypotheses listed', r5.hypotheses.length === 2);

// ============================================================
// Case 6 — Zero modules completed: unknown.
// ============================================================

console.log('\n--- Case 6: no modules completed ---');
const case6: ClassifierInput[] = [];
const r6 = classify(case6);
console.log('    verdict:', r6.verdict, '| confidence:', r6.confidence);
check('verdict is unknown', r6.verdict === 'unknown');
check('confidence is 0.0', r6.confidence === 0.0);

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed === 0 ? 0 : 1);