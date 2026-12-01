import type {
  HeaderFinding,
  HeadersCheckResult,
  HeadersPayload,
} from './headers-types.js';

// Re-export types so existing imports from './headers.js' continue to work.
export type {
  HeaderFinding,
  HeaderSeverity,
  HeadersPayload,
  HeadersCheckResult,
} from './headers-types.js';

// Source: docs/diagnostics-design.md § "Security Headers Layer" — HSTS
// threshold from hstspreload.org (6-month max-age minimum).
const HSTS_MIN_MAX_AGE_SECONDS = 15_552_000; // 180 days

// HSTS is only meaningful on HTTPS. On HTTP we do not flag it.
function isHttps(url: string): boolean {
  return url.toLowerCase().startsWith('https://');
}

// Parse HSTS max-age directive. Returns null if malformed.
function parseHstsMaxAge(value: string): number | null {
  const match = /max-age\s*=\s*(\d+)/i.exec(value);
  if (!match || !match[1]) return null;
  const n = Number.parseInt(match[1], 10);
  return Number.isFinite(n) ? n : null;
}

export function runHeadersCheck(input: {
  headers: Record<string, string>;
  url: string;
}): HeadersCheckResult {
  const started = Date.now();
  const { headers, url } = input;
  const secure = isHttps(url);

  const findings: HeaderFinding[] = [];

  // --- HSTS (critical on HTTPS, N/A on HTTP) ---

  if (secure) {
    const hsts = headers['strict-transport-security'] ?? null;
    if (hsts) {
      const maxAge = parseHstsMaxAge(hsts);
      if (maxAge !== null && maxAge >= HSTS_MIN_MAX_AGE_SECONDS) {
        findings.push({
          header: 'strict-transport-security',
          severity: 'critical',
          present: true,
          valid: true,
          value: hsts,
          note: `present with max-age ≥ ${HSTS_MIN_MAX_AGE_SECONDS}s (6 months)`,
        });
      } else if (maxAge !== null) {
        findings.push({
          header: 'strict-transport-security',
          severity: 'critical',
          present: true,
          valid: false,
          value: hsts,
          note: `present but max-age < ${HSTS_MIN_MAX_AGE_SECONDS}s — increase for preload eligibility`,
        });
      } else {
        findings.push({
          header: 'strict-transport-security',
          severity: 'critical',
          present: true,
          valid: false,
          value: hsts,
          note: 'present but max-age directive missing or malformed',
        });
      }
    } else {
      findings.push({
        header: 'strict-transport-security',
        severity: 'critical',
        present: false,
        valid: false,
        value: null,
        note: 'missing — site can be downgraded to HTTP by MITM attackers',
      });
    }
  }

  // --- CSP (critical) ---

  const csp = headers['content-security-policy'] ?? null;
  if (csp) {
    findings.push({
      header: 'content-security-policy',
      severity: 'critical',
      present: true,
      valid: true,
      value: csp,
      note: 'present',
    });
  } else {
    findings.push({
      header: 'content-security-policy',
      severity: 'critical',
      present: false,
      valid: false,
      value: null,
      note: 'missing — no XSS mitigation',
    });
  }

  // --- X-Content-Type-Options (recommended) ---

  const xcto = headers['x-content-type-options'] ?? null;
  if (xcto && xcto.toLowerCase().includes('nosniff')) {
    findings.push({
      header: 'x-content-type-options',
      severity: 'recommended',
      present: true,
      valid: true,
      value: xcto,
      note: 'present with nosniff',
    });
  } else if (xcto) {
    findings.push({
      header: 'x-content-type-options',
      severity: 'recommended',
      present: true,
      valid: false,
      value: xcto,
      note: 'present but does not include nosniff',
    });
  } else {
    findings.push({
      header: 'x-content-type-options',
      severity: 'recommended',
      present: false,
      valid: false,
      value: null,
      note: 'missing — browsers may MIME-sniff responses',
    });
  }

  // --- X-Frame-Options (recommended, OR CSP frame-ancestors) ---

  const xfo = headers['x-frame-options'] ?? null;
  const cspHasFrameAncestors = csp !== null && /frame-ancestors/i.test(csp);
  if (xfo && (xfo.toUpperCase().includes('DENY') || xfo.toUpperCase().includes('SAMEORIGIN'))) {
    findings.push({
      header: 'x-frame-options',
      severity: 'recommended',
      present: true,
      valid: true,
      value: xfo,
      note: 'present',
    });
  } else if (cspHasFrameAncestors) {
    findings.push({
      header: 'x-frame-options',
      severity: 'recommended',
      present: false,
      valid: true,
      value: null,
      note: 'absent but CSP frame-ancestors directive provides equivalent protection',
    });
  } else {
    findings.push({
      header: 'x-frame-options',
      severity: 'recommended',
      present: false,
      valid: false,
      value: null,
      note: 'missing — site can be embedded in third-party frames (clickjacking)',
    });
  }

  // --- Access-Control-Allow-Origin (informational) ---

  const cors = headers['access-control-allow-origin'] ?? null;
  const corsCredentials = headers['access-control-allow-credentials'] ?? null;
  if (cors === '*' && corsCredentials && corsCredentials.toLowerCase() === 'true') {
    findings.push({
      header: 'access-control-allow-origin',
      severity: 'recommended',
      present: true,
      valid: false,
      value: cors,
      note: 'wildcard with credentials enabled — security bug',
    });
  } else if (cors) {
    findings.push({
      header: 'access-control-allow-origin',
      severity: 'informational',
      present: true,
      valid: true,
      value: cors,
      note: 'present',
    });
  } else {
    findings.push({
      header: 'access-control-allow-origin',
      severity: 'informational',
      present: false,
      valid: true,
      value: null,
      note: 'absent — same-origin policy applies',
    });
  }

  // --- Aggregate counts ---

  const critical = findings.filter((f) => f.severity === 'critical');
  const recommended = findings.filter((f) => f.severity === 'recommended');

  const criticalPresent = critical.filter((f) => f.present).length;
  const criticalTotal = critical.length;
  const recommendedPresent = recommended.filter((f) => f.present).length;
  const recommendedTotal = recommended.length;

  // Status: 'pass' if all critical headers fully present, 'warn' otherwise.
  // Headers never 'fail' — per design doc, missing headers are hardening
  // suggestions, not service failures.
  const allCriticalValid = critical.every((f) => f.valid);
  const status: 'pass' | 'warn' = allCriticalValid ? 'pass' : 'warn';

  const payload: HeadersPayload = {
    findings,
    criticalPresent,
    criticalTotal,
    recommendedPresent,
    recommendedTotal,
    hypotheses: [],
  };

  return {
    status,
    latencyMs: Date.now() - started,
    payload,
  };
}
