import { runHttpCheck } from './http.js';
import type { HttpPayload } from './http.js';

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

function summarize(payload: HttpPayload): void {
  console.log('    finalStatus:', payload.finalStatus);
  console.log('    finalUrl:', payload.finalUrl);
  console.log('    redirects:', payload.redirectChain.length);
  console.log('    bodySize:', payload.bodySize);
  console.log('    ttfbMs:', payload.ttfbMs);
  console.log('    hypotheses:', JSON.stringify(payload.hypotheses));
  if (payload.error) {
    console.log('    error:', payload.error);
  }
}

// ============================================================
// Case 1 — https://example.com — should pass cleanly.
// ============================================================

console.log('\n--- Case 1: https://example.com ---');
const case1 = await runHttpCheck('https://example.com');
summarize(case1.payload);
check('status is pass', case1.status === 'pass');
check('finalStatus is 200', case1.payload.finalStatus === 200);
check('no hypotheses fired', case1.payload.hypotheses.length === 0);
check('redirectChain has at least 1 hop', case1.payload.redirectChain.length >= 1);
check('headers captured', Object.keys(case1.payload.headers).length > 0);
check('bodySize > 0', case1.payload.bodySize > 0);
check('ttfbMs recorded', case1.payload.ttfbMs !== null);

// ============================================================
// Case 2 — https://httpbin.org/status/500 — should fail with H_HTTP_5XX.
// ============================================================

console.log('\n--- Case 2: https://httpbin.org/status/500 ---');
const case2 = await runHttpCheck('https://httpbin.org/status/500');
summarize(case2.payload);
check('status is fail', case2.status === 'fail');
check('finalStatus is 500', case2.payload.finalStatus === 500);
check('H_HTTP_5XX fired', case2.payload.hypotheses.includes('H_HTTP_5XX'));

// ============================================================
// Case 3 — https://httpbin.org/status/401 — should fail with H_HTTP_4XX_AUTH.
// ============================================================

console.log('\n--- Case 3: https://httpbin.org/status/401 ---');
const case3 = await runHttpCheck('https://httpbin.org/status/401');
summarize(case3.payload);
check('status is fail', case3.status === 'fail');
check('finalStatus is 401', case3.payload.finalStatus === 401);
check('H_HTTP_4XX_AUTH fired', case3.payload.hypotheses.includes('H_HTTP_4XX_AUTH'));

// ============================================================
// Case 4 — https://httpbin.org/status/404 — should fail with H_HTTP_4XX_NOTFOUND.
// ============================================================

console.log('\n--- Case 4: https://httpbin.org/status/404 ---');
const case4 = await runHttpCheck('https://httpbin.org/status/404');
summarize(case4.payload);
check('status is fail', case4.status === 'fail');
check('finalStatus is 404', case4.payload.finalStatus === 404);
check('H_HTTP_4XX_NOTFOUND fired', case4.payload.hypotheses.includes('H_HTTP_4XX_NOTFOUND'));

// ============================================================
// Case 5 — https://this-host-does-not-exist-zzz999.invalid — network failure.
// RFC 2606 reserves .invalid as guaranteed-unresolvable.
// ============================================================

console.log('\n--- Case 5: https://this-host-does-not-exist-zzz999.invalid ---');
const case5 = await runHttpCheck('https://this-host-does-not-exist-zzz999.invalid');
summarize(case5.payload);
check('status is fail', case5.status === 'fail');
check('finalStatus is 0 (no response)', case5.payload.finalStatus === 0);
check('error is present', typeof case5.payload.error === 'string' && case5.payload.error.length > 0);

// ============================================================
// Case 6 — https://httpbin.org/redirect/3 — should pass after 3 redirects.
// The redirectChain captures every URL requested: /redirect/3 → /redirect/2
// → /redirect/1 → /get. That is 4 entries total (initial + 3 redirects).
// ============================================================

console.log('\n--- Case 6: https://httpbin.org/redirect/3 ---');
const case6 = await runHttpCheck('https://httpbin.org/redirect/3');
summarize(case6.payload);
console.log('    chain:');
for (const hop of case6.payload.redirectChain) {
  console.log(`      ${hop.status} ${hop.url}${hop.location ? ' -> ' + hop.location : ''}`);
}
check('status is pass', case6.status === 'pass');
check('finalStatus is 200', case6.payload.finalStatus === 200);
check('redirectChain has exactly 4 hops', case6.payload.redirectChain.length === 4);
check('no hypotheses fired', case6.payload.hypotheses.length === 0);

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed === 0 ? 0 : 1);