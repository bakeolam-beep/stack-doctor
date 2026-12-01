import { runDnsCheck, type DnsPayload } from './dns.js';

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
// Case 1 — example.com — should pass cleanly.
// ============================================================

console.log('\n--- Case 1: example.com ---');
const good = await runDnsCheck('example.com');
const goodPayload = good.payload as DnsPayload;

console.log('  status:', good.status);
console.log('  latencyMs:', good.latencyMs);
console.log('  consensus:', goodPayload.consensus);
console.log('  hypotheses:', JSON.stringify(goodPayload.hypotheses));
console.log('  resolvers:',
  goodPayload.resolvers.map((r) => `${r.server}=${r.status}(${r.a.length}A/${r.aaaa.length}AAAA)`).join(' '));

check('status is pass', good.status === 'pass');
check('consensus is true', goodPayload.consensus === true);
check('no hypotheses fired', goodPayload.hypotheses.length === 0);
check('3 resolvers reported', goodPayload.resolvers.length === 3);
check('all 3 resolvers returned ok',
  goodPayload.resolvers.every((r) => r.status === 'ok'));
check('every resolver has at least 1 A record',
  goodPayload.resolvers.every((r) => r.a.length >= 1));

// ============================================================
// Case 2 — .invalid TLD — should fail with NXDOMAIN.
// RFC 2606 reserves .invalid for guaranteed-unresolvable tests.
// ============================================================

console.log('\n--- Case 2: bad-domain.invalid ---');
const bad = await runDnsCheck('this-domain-should-not-exist-xyz-999.invalid');
const badPayload = bad.payload as DnsPayload;

console.log('  status:', bad.status);
console.log('  latencyMs:', bad.latencyMs);
console.log('  consensus:', badPayload.consensus);
console.log('  hypotheses:', JSON.stringify(badPayload.hypotheses));
console.log('  resolvers:',
  badPayload.resolvers.map((r) => `${r.server}=${r.status}`).join(' '));

check('status is fail', bad.status === 'fail');
check('consensus is false', badPayload.consensus === false);
check('exactly 1 hypothesis fired', badPayload.hypotheses.length === 1);
check('hypothesis is H_DNS_NXDOMAIN',
  badPayload.hypotheses[0] === 'H_DNS_NXDOMAIN');
check('all 3 resolvers returned nxdomain',
  badPayload.resolvers.every((r) => r.status === 'nxdomain'));

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed === 0 ? 0 : 1);
