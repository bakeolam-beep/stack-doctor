import { Resolver } from 'node:dns/promises';

// Source: docs/diagnostics-design.md § "DNS Layer" — "Resolver set
// (8.8.8.8, 1.1.1.1, 9.9.9.9) — globally distributed, no single
// provider bias. Source: APNIC/Cloudflare/Quad9 public resolvers."
const PUBLIC_RESOLVERS = ['8.8.8.8', '1.1.1.1', '9.9.9.9'] as const;

// Source: docs/diagnostics-design.md § "DNS Layer" — "Timeout 5000ms
// per resolver — 10× p95 Cloudflare 1.1.1.1 latency."
const TIMEOUT_MS = 5000;

export type ResolverStatus = 'ok' | 'nxdomain' | 'servfail' | 'timeout' | 'error';

export type ResolverReport = {
  server: string;
  status: ResolverStatus;
  a: string[];
  aaaa: string[];
  ttlSeconds: number | null;
  cnameChain: string[];
  latencyMs: number;
  error?: string;
};

export type DnsHypothesis =
  | 'H_DNS_NXDOMAIN'
  | 'H_DNS_ALL_FAIL'
  | 'H_DNS_DISAGREE';

export type DnsPayload = {
  hostname: string;
  resolvers: ResolverReport[];
  consensus: boolean;
  aCount: number;
  aaaaPresent: boolean;
  hypotheses: DnsHypothesis[];
};

export type DnsCheckResult = {
  status: 'pass' | 'fail' | 'warn';
  latencyMs: number;
  payload: Record<string, unknown>;
};

// Race a promise against a timeout. Timer is cleared when the promise
// settles, so no dangling timers leak when the resolver responds fast.
function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(
      () => reject(new Error(`timeout after ${ms}ms`)),
      ms
    );
    promise.then(
      (v) => {
        clearTimeout(timer);
        resolve(v);
      },
      (e) => {
        clearTimeout(timer);
        reject(e);
      }
    );
  });
}

// Map a dns.promises error to a resolver status per the diagnostics
// design. dns.promises errors have a `.code` property (e.g. 'ENOTFOUND'
// for NXDOMAIN, 'ENODATA' for NODATA, 'ESERVFAIL' for SERVFAIL).
function classifyDnsError(err: unknown): {
  status: ResolverStatus;
  message: string;
} {
  const e = err as { code?: string; message?: string } | undefined;
  const code = e?.code ?? '';
  const message = e?.message ?? String(err);

  if (message.startsWith('timeout after')) {
    return { status: 'timeout', message };
  }
  if (code === 'ENOTFOUND' || code === 'NXDOMAIN') {
    return { status: 'nxdomain', message };
  }
  if (code === 'ENODATA') {
    // ENODATA means "no records of this type" — for A lookup this is a
    // valid domain with no A record. The doc says this is a rare
    // intentional NODATA case and is not one of the three hypotheses;
    // surface it as 'error' so the resolver's record set is empty but
    // the resolver itself answered.
    return { status: 'error', message };
  }
  if (code === 'ESERVFAIL' || code === 'SERVFAIL') {
    return { status: 'servfail', message };
  }
  return { status: 'error', message };
}

async function queryOneResolver(
  server: string,
  hostname: string
): Promise<ResolverReport> {
  const resolver = new Resolver();
  resolver.setServers([server]);

  const started = Date.now();

  // Run resolve4, resolve6, and resolveCname in parallel. Each is
  // individually wrapped so a failure of one does not cancel the others.
  const [aOutcome, aaaaOutcome, cnameOutcome] = await Promise.allSettled([
    withTimeout(
      resolver.resolve4(hostname, { ttl: true }) as Promise<
        Array<{ address: string; ttl: number }>
      >,
      TIMEOUT_MS
    ),
    withTimeout(resolver.resolve6(hostname), TIMEOUT_MS),
    withTimeout(resolver.resolveCname(hostname), TIMEOUT_MS),
  ]);

  const latencyMs = Date.now() - started;

  // A-record interpretation drives the resolver-level status. If
  // resolve4 succeeded, resolver is 'ok' regardless of AAAA or CNAME
  // errors. If resolve4 failed but resolve6 succeeded, the domain is
  // IPv6-only — still 'ok' for resolver purposes. Only when both A and
  // AAAA fail is the resolver considered failed.
  let a: string[] = [];
  let ttlSeconds: number | null = null;
  let aaaa: string[] = [];
  let cnameChain: string[] = [];
  let status: ResolverStatus = 'ok';
  let errorMessage: string | undefined;

  if (aOutcome.status === 'fulfilled') {
    const records = aOutcome.value;
    a = records.map((r) => r.address);
    if (records.length > 0) {
      ttlSeconds = Math.min(...records.map((r) => r.ttl));
    }
  }

  if (aaaaOutcome.status === 'fulfilled') {
    aaaa = aaaaOutcome.value;
  }

  if (cnameOutcome.status === 'fulfilled') {
    cnameChain = cnameOutcome.value;
  }

  if (aOutcome.status === 'rejected' && aaaaOutcome.status === 'rejected') {
    const aErr = classifyDnsError(aOutcome.reason);
    const aaaaErr = classifyDnsError(aaaaOutcome.reason);
    // Prefer the more specific classification: nxdomain > servfail >
    // timeout > error. If A and AAAA disagreed, prefer A's error (the
    // A-record path is the primary signal for IPv4 client diagnosis).
    status = aErr.status !== 'error' ? aErr.status : aaaaErr.status;
    errorMessage = aErr.message;
  } else if (aOutcome.status === 'rejected') {
    // AAAA succeeded but A failed — IPv6-only host. Classify as 'ok'
    // if AAAA has records, else fall through to the A error.
    if (aaaa.length === 0) {
      const aErr = classifyDnsError(aOutcome.reason);
      status = aErr.status;
      errorMessage = aErr.message;
    }
  } else if (aaaaOutcome.status === 'rejected' && a.length === 0) {
    // A succeeded (possibly empty) and AAAA failed — assume IPv4-only
    // (very common), not a resolver failure.
    // No status change.
  }

  const report: ResolverReport = {
    server,
    status,
    a: a.slice().sort(),
    aaaa: aaaa.slice().sort(),
    ttlSeconds,
    cnameChain,
    latencyMs,
  };
  if (errorMessage) {
    report.error = errorMessage;
  }
  return report;
}

export async function runDnsCheck(hostname: string): Promise<DnsCheckResult> {
  const started = Date.now();

  const resolvers = await Promise.all(
    PUBLIC_RESOLVERS.map((server) => queryOneResolver(server, hostname))
  );

  const successful = resolvers.filter((r) => r.status === 'ok');
  const nxdomainCount = resolvers.filter((r) => r.status === 'nxdomain').length;

  // Consensus: all successful resolvers returned identical A-record
  // sets. If fewer than 2 succeeded, consensus is not meaningful and is
  // reported as false (cannot agree on one opinion).
  const consensus =
    successful.length >= 2 &&
    successful.every(
      (r) => JSON.stringify(r.a) === JSON.stringify(successful[0]!.a)
    );

  // Determine status and hypotheses per the diagnostics design.
  const hypotheses: DnsHypothesis[] = [];
  let status: 'pass' | 'fail' | 'warn';

  if (successful.length === 0) {
    status = 'fail';
    if (nxdomainCount === resolvers.length) {
      hypotheses.push('H_DNS_NXDOMAIN');
    } else {
      hypotheses.push('H_DNS_ALL_FAIL');
    }
  } else if (!consensus && successful.length >= 2) {
    status = 'warn';
    hypotheses.push('H_DNS_DISAGREE');
  } else if (successful.length < resolvers.length) {
    // Some resolvers failed but consensus among survivors holds.
    // Not a documented hypothesis, but a warn signal is appropriate.
    status = 'warn';
  } else {
    status = 'pass';
  }

  const aCount = successful[0]?.a.length ?? 0;
  const aaaaPresent = resolvers.some((r) => r.aaaa.length > 0);

  const payload: DnsPayload = {
    hostname,
    resolvers,
    consensus,
    aCount,
    aaaaPresent,
    hypotheses,
  };

  return {
    status,
    latencyMs: Date.now() - started,
    payload: payload as unknown as Record<string, unknown>,
  };
}
