import * as tls from 'node:tls';
import type {
  TlsCheckResult,
  TlsHypothesis,
  TlsPayload,
} from './tls-types.js';

// Re-export types so existing imports from './tls.js' continue to work.
export type {
  TlsHypothesis,
  TlsPayload,
  TlsCheckResult,
} from './tls-types.js';

// Source: docs/diagnostics-design.md § "TLS Layer" — timeout matches the
// DNS/HTTP probes' 5s budget. TLS handshakes normally complete in <500ms;
// 5s is 10× the p95.
const TIMEOUT_MS = 5000;

// Source: docs/diagnostics-design.md § "TLS Layer" — 30 days is the
// "mild warning" threshold for manual-renewal issuers; 14 days is the
// Let's Encrypt auto-renewal failure window; 7 days is urgent. We warn
// at 30 days and let the classifier grade severity.
const WARN_DAYS = 30;

// Source: docs/diagnostics-design.md § "TLS Layer" — RFC 8996 (2021)
// deprecates TLS 1.0 and 1.1 for public web. TLS 1.2+ required.
const DEPRECATED_PROTOCOLS = new Set(['TLSv1', 'TLSv1.1']);

// Extract a common-name string from the CertificateSubject field, which
// Node types as string | string[] | undefined (all fields optional).
function extractCN(cn: string | string[] | undefined): string | null {
  if (typeof cn === 'string') return cn;
  if (Array.isArray(cn) && cn.length > 0) return cn[0] ?? null;
  return null;
}

// Walk the certificate chain from leaf through issuers. Node's
// getPeerCertificate(true) returns a DetailedPeerCertificate whose
// issuerCertificate points to the next cert in the chain, terminating
// in a self-reference for the root (or for a self-signed leaf, where
// leaf.issuerCertificate.fingerprint256 === leaf.fingerprint256).
function analyzeChain(leaf: tls.DetailedPeerCertificate): {
  depth: number;
  selfSigned: boolean;
} {
  const visited = new Set<string>([leaf.fingerprint256]);
  let current: tls.DetailedPeerCertificate = leaf;
  let depth = 1;
  let selfSigned = false;

  while (current.issuerCertificate && depth < 10) {
    const issuerFp = current.issuerCertificate.fingerprint256;
    if (issuerFp === current.fingerprint256) {
      // Self-reference. If this is the leaf, the leaf is self-signed.
      if (depth === 1) selfSigned = true;
      break;
    }
    if (visited.has(issuerFp)) break;
    visited.add(issuerFp);
    depth++;
    current = current.issuerCertificate;
  }

  return { depth, selfSigned };
}

export async function runTlsCheck(
  hostname: string,
  port = 443
): Promise<TlsCheckResult> {
  return new Promise((resolve) => {
    const started = Date.now();
    let ocspReceived = false;
    let finished = false;

    const socket = tls.connect({
      host: hostname,
      port,
      servername: hostname,
      requestOCSP: true,
      rejectUnauthorized: false,
      timeout: TIMEOUT_MS,
    });

    socket.on('OCSPResponse', () => {
      ocspReceived = true;
    });

    const finish = (result: TlsCheckResult): void => {
      if (finished) return;
      finished = true;
      socket.destroy();
      resolve(result);
    };

    socket.on('secureConnect', () => {
      // OCSP response typically arrives during handshake, before this
      // event. Give it a brief grace period for slow servers.
      setTimeout(() => {
        try {
          const cert = socket.getPeerCertificate(true);
          if (!cert || !cert.fingerprint256) {
            finish(
              buildFailure(
                started,
                hostname,
                port,
                new Error('no peer certificate presented')
              )
            );
            return;
          }

          const protocol = socket.getProtocol();
          const cipher = socket.getCipher();
          const cipherName = cipher?.name ?? null;

          finish(
            analyzeCertificate({
              cert,
              protocol,
              cipherName,
              ocspReceived,
              authorized: socket.authorized,
              authorizationError: socket.authorizationError
                ? String(socket.authorizationError)
                : null,
              hostname,
              port,
              latencyMs: Date.now() - started,
            })
          );
        } catch (err) {
          finish(buildFailure(started, hostname, port, err));
        }
      }, ocspReceived ? 10 : 100);
    });

    socket.on('error', (err) => {
      finish(buildFailure(started, hostname, port, err));
    });

    socket.on('timeout', () => {
      finish(
        buildFailure(started, hostname, port, new Error('handshake timeout'))
      );
    });
  });
}

function analyzeCertificate(input: {
  cert: tls.DetailedPeerCertificate;
  protocol: string | null;
  cipherName: string | null;
  ocspReceived: boolean;
  authorized: boolean;
  authorizationError: string | null;
  hostname: string;
  port: number;
  latencyMs: number;
}): TlsCheckResult {
  const { cert } = input;

  const validFrom = cert.valid_from ?? null;
  const validTo = cert.valid_to ?? null;
  const expiresAt = validTo ? new Date(validTo) : null;
  const daysRemaining =
    expiresAt && !Number.isNaN(expiresAt.getTime())
      ? Math.floor((expiresAt.getTime() - Date.now()) / (24 * 60 * 60 * 1000))
      : null;

  const chain = analyzeChain(cert);

  // Hostname match — Node's checkServerIdentity returns undefined on
  // success, an Error on failure.
  let hostnameMatch: boolean;
  try {
    hostnameMatch = tls.checkServerIdentity(input.hostname, cert) === undefined;
  } catch {
    hostnameMatch = false;
  }

  const isDeprecatedProtocol =
    input.protocol !== null && DEPRECATED_PROTOCOLS.has(input.protocol);

  const hypotheses: TlsHypothesis[] = [];

  if (daysRemaining !== null && daysRemaining < 0) {
    hypotheses.push('H_TLS_EXPIRED');
  }
  if (!hostnameMatch) {
    hypotheses.push('H_TLS_HOSTNAME_MISMATCH');
  }
  if (!chain.selfSigned && chain.depth < 2) {
    hypotheses.push('H_TLS_CHAIN_BROKEN');
  }
  if (isDeprecatedProtocol) {
    hypotheses.push('H_TLS_DEPRECATED');
  }
  if (chain.selfSigned) {
    hypotheses.push('H_TLS_SELF_SIGNED');
  }

  let status: 'pass' | 'fail' | 'warn';
  if (hypotheses.length > 0) {
    status = 'fail';
  } else if (daysRemaining !== null && daysRemaining < WARN_DAYS) {
    status = 'warn';
  } else {
    status = 'pass';
  }

  const payload: TlsPayload = {
    hostname: input.hostname,
    port: input.port,
    handshakeSuccess: true,
    protocolVersion: input.protocol,
    cipherName: input.cipherName,
    certSubjectCN: extractCN(cert.subject?.CN),
    certIssuerCN: extractCN(cert.issuer?.CN),
    certValidFrom: validFrom,
    certValidTo: validTo,
    certDaysRemaining: daysRemaining,
    hostnameMatch,
    chainDepth: chain.depth,
    chainValid: !chain.selfSigned && chain.depth >= 2,
    selfSigned: chain.selfSigned,
    ocspStapled: input.ocspReceived,
    authorized: input.authorized,
    authorizationError: input.authorizationError,
    hypotheses,
  };

  return {
    status,
    latencyMs: input.latencyMs,
    payload,
  };
}

function buildFailure(
  started: number,
  hostname: string,
  port: number,
  err: unknown
): TlsCheckResult {
  const latencyMs = Date.now() - started;
  const message = err instanceof Error ? err.message : String(err);

  // DNS-level failures are captured but do NOT fire a TLS hypothesis —
  // the DNS probe's H_DNS_ALL_FAIL is the primary signal. Firing a TLS
  // hypothesis here would misattribute DNS problems to TLS config.
  const isDnsFailure =
    message.includes('ENOTFOUND') ||
    message.includes('EAI_AGAIN') ||
    message.includes('getaddrinfo');

  const payload: TlsPayload = {
    hostname,
    port,
    handshakeSuccess: false,
    protocolVersion: null,
    cipherName: null,
    certSubjectCN: null,
    certIssuerCN: null,
    certValidFrom: null,
    certValidTo: null,
    certDaysRemaining: null,
    hostnameMatch: null,
    chainDepth: null,
    chainValid: null,
    selfSigned: false,
    ocspStapled: false,
    authorized: false,
    authorizationError: null,
    hypotheses: isDnsFailure ? [] : ['H_TLS_HANDSHAKE_FAIL_TLS_VERSION'],
    error: message,
  };

  return {
    status: 'fail',
    latencyMs,
    payload,
  };
}
