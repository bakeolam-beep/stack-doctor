import { runTlsCheck } from './tls.js';
import type { TlsPayload } from './tls.js';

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

function summarize(payload: TlsPayload): void {
  console.log('    handshakeSuccess:', payload.handshakeSuccess);
  console.log('    protocolVersion:', payload.protocolVersion);
  console.log('    cipherName:', payload.cipherName);
  console.log('    certSubjectCN:', payload.certSubjectCN);
  console.log('    certIssuerCN:', payload.certIssuerCN);
  console.log('    certValidTo:', payload.certValidTo);
  console.log('    certDaysRemaining:', payload.certDaysRemaining);
  console.log('    hostnameMatch:', payload.hostnameMatch);
  console.log('    chainDepth:', payload.chainDepth);
  console.log('    selfSigned:', payload.selfSigned);
  console.log('    authorized:', payload.authorized);
  console.log('    authorizationError:', payload.authorizationError);
  console.log('    hypotheses:', JSON.stringify(payload.hypotheses));
  if (payload.error) {
    console.log('    error:', payload.error);
  }
}

// ============================================================
// Case 1 — example.com — healthy certificate.
// ============================================================

console.log('\n--- Case 1: example.com ---');
const case1 = await runTlsCheck('example.com');
summarize(case1.payload);
check('status is pass', case1.status === 'pass');
check('handshakeSuccess is true', case1.payload.handshakeSuccess === true);
check('hostnameMatch is true', case1.payload.hostnameMatch === true);
check('selfSigned is false', case1.payload.selfSigned === false);
check('chainDepth >= 2', (case1.payload.chainDepth ?? 0) >= 2);
check('protocol is TLSv1.2 or TLSv1.3',
  case1.payload.protocolVersion === 'TLSv1.2' ||
  case1.payload.protocolVersion === 'TLSv1.3');
check('certDaysRemaining >= 30',
  (case1.payload.certDaysRemaining ?? -1) >= 30);
check('no hypotheses fired', case1.payload.hypotheses.length === 0);

// ============================================================
// Case 2 — expired.badssl.com — expired certificate.
// ============================================================

console.log('\n--- Case 2: expired.badssl.com ---');
const case2 = await runTlsCheck('expired.badssl.com');
summarize(case2.payload);
check('status is fail', case2.status === 'fail');
check('handshakeSuccess is true (we inspect, not reject)',
  case2.payload.handshakeSuccess === true);
check('certDaysRemaining is negative',
  case2.payload.certDaysRemaining !== null && case2.payload.certDaysRemaining < 0);
check('H_TLS_EXPIRED fired',
  case2.payload.hypotheses.includes('H_TLS_EXPIRED'));

// ============================================================
// Case 3 — self-signed.badssl.com — self-signed certificate.
// ============================================================

console.log('\n--- Case 3: self-signed.badssl.com ---');
const case3 = await runTlsCheck('self-signed.badssl.com');
summarize(case3.payload);
check('status is fail', case3.status === 'fail');
check('handshakeSuccess is true', case3.payload.handshakeSuccess === true);
check('selfSigned is true', case3.payload.selfSigned === true);
check('chainDepth is 1', case3.payload.chainDepth === 1);
check('H_TLS_SELF_SIGNED fired',
  case3.payload.hypotheses.includes('H_TLS_SELF_SIGNED'));

// ============================================================
// Case 4 — .invalid host — DNS failure, NOT a TLS hypothesis.
// ============================================================

console.log('\n--- Case 4: this-host-does-not-exist-zzz999.invalid ---');
const case4 = await runTlsCheck('this-host-does-not-exist-zzz999.invalid');
summarize(case4.payload);
check('status is fail', case4.status === 'fail');
check('handshakeSuccess is false', case4.payload.handshakeSuccess === false);
check('no hypotheses fired (DNS failure)',
  case4.payload.hypotheses.length === 0);
check('error is present',
  typeof case4.payload.error === 'string' && case4.payload.error.length > 0);

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed === 0 ? 0 : 1);