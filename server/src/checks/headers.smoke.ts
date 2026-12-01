import { runHeadersCheck } from './headers.js';
import type { HeadersPayload } from './headers.js';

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

function summarize(payload: HeadersPayload): void {
  console.log('    status counts:',
    `${payload.criticalPresent}/${payload.criticalTotal} critical,`,
    `${payload.recommendedPresent}/${payload.recommendedTotal} recommended`);
  console.log('    findings:');
  for (const f of payload.findings) {
    console.log(`      [${f.present ? '✓' : '✗'}] ${f.severity.padEnd(13)} ${f.header}`);
  }
  console.log('    hypotheses:', JSON.stringify(payload.hypotheses));
}

// ============================================================
// Case 1 — Fully hardened HTTPS response — expect pass.
// ============================================================

console.log('\n--- Case 1: fully hardened HTTPS ---');
const case1 = runHeadersCheck({
  url: 'https://example.com/',
  headers: {
    'strict-transport-security': 'max-age=31536000; includeSubDomains',
    'content-security-policy': "default-src 'self'",
    'x-content-type-options': 'nosniff',
    'x-frame-options': 'DENY',
    'access-control-allow-origin': 'https://example.com',
  },
});
summarize(case1.payload);
check('status is pass', case1.status === 'pass');
check('all critical present', case1.payload.criticalPresent === case1.payload.criticalTotal);
check('no hypotheses (headers never fire)', case1.payload.hypotheses.length === 0);

// ============================================================
// Case 2 — Missing HSTS + CSP on HTTPS — expect warn.
// ============================================================

console.log('\n--- Case 2: missing HSTS + CSP on HTTPS ---');
const case2 = runHeadersCheck({
  url: 'https://example.com/',
  headers: {
    'x-content-type-options': 'nosniff',
    'x-frame-options': 'SAMEORIGIN',
  },
});
summarize(case2.payload);
check('status is warn', case2.status === 'warn');
check('not all critical present', case2.payload.criticalPresent < case2.payload.criticalTotal);
check('no hypotheses', case2.payload.hypotheses.length === 0);

// ============================================================
// Case 3 — Empty headers on HTTP — HSTS N/A, only CSP counts.
// CSP missing on HTTP is still warn-worthy (no XSS mitigation).
// ============================================================

console.log('\n--- Case 3: empty headers on HTTP ---');
const case3 = runHeadersCheck({
  url: 'http://example.com/',
  headers: {},
});
summarize(case3.payload);
check('status is warn', case3.status === 'warn');
check('no hypotheses', case3.payload.hypotheses.length === 0);

// ============================================================
// Case 4 — HSTS present but max-age too low — expect warn.
// ============================================================

console.log('\n--- Case 4: HSTS max-age too short ---');
const case4 = runHeadersCheck({
  url: 'https://example.com/',
  headers: {
    'strict-transport-security': 'max-age=300',
    'content-security-policy': "default-src 'self'",
    'x-content-type-options': 'nosniff',
    'x-frame-options': 'DENY',
  },
});
summarize(case4.payload);
check('status is warn', case4.status === 'warn');
check('criticalPresent includes HSTS as present-but-short',
  case4.payload.criticalPresent === 2);

// ============================================================
// Case 5 — CORS wildcard with credentials — security bug finding.
// ============================================================

console.log('\n--- Case 5: CORS wildcard + credentials ---');
const case5 = runHeadersCheck({
  url: 'https://example.com/',
  headers: {
    'strict-transport-security': 'max-age=31536000; includeSubDomains',
    'content-security-policy': "default-src 'self'",
    'x-content-type-options': 'nosniff',
    'x-frame-options': 'DENY',
    'access-control-allow-origin': '*',
    'access-control-allow-credentials': 'true',
  },
});
summarize(case5.payload);
const corsFinding = case5.payload.findings.find((f) => f.header === 'access-control-allow-origin');
check('CORS wildcard+credentials detected',
  corsFinding !== undefined && corsFinding.note.includes('security bug'));

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed === 0 ? 0 : 1);