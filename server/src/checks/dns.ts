import type { DnsCheckResult, DnsHypothesis, ResolverReport, ResolverStatus } from './dns-types.js';

// Re-export types so existing imports from './dns.js' continue to work.
export type {
  ResolverStatus,
  ResolverReport,
  DnsHypothesis,
  DnsPayload,
  DnsCheckResult,
} from './dns-types.js';

// Source: docs/diagnostics-design.md § "DNS Layer" — three independent
// provider resolvers, triangulated. Transport is JSON DoH over HTTPS
// instead of raw UDP 53 (see transport note in the doc).
const DOH_PROVIDERS = [
  { name: 'google', baseUrl: 'https://dns.google/resolve' },
  { name: 'cloudflare', baseUrl: 'https://cloudflare-dns.com/dns-query' },
  { name: 'adguard-unfiltered', baseUrl: 'https://unfiltered.adguard-dns.com/resolve' },
] as const;

// Source: docs/diagnostics-design.md § "DNS Layer" — 5000ms per resolver.
const TIMEOUT_MS = 5000;

const DNS_TYPE_A = 1;
const DNS_TYPE_AAAA = 28;
const DNS_TYPE_CNAME = 5;

type DohAnswer = {
  name: string;
  type: number;
  TTL: number;
  data: string;
};

type FetchOutcome =
  | { kind: 'success'; status: number; answers: DohAnswer[] }
  | { kind: 'timeout' }
  | { kind: 'error'; message: string };

async function queryDoh(
  provider: { name: string; baseUrl: string },
  hostname: string,
  typeCode: number
): Promise<FetchOutcome> {
  const url = `${provider.baseUrl}?name=${encodeURIComponent(hostname)}&type=${typeCode}`;

  try {
    const response = await fetch(url, {
      headers: { Accept: 'application/dns-json' },
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });

    if (!response.ok) {
      return { kind: 'error', message: `HTTP ${response.status}` };
    }

    const json = (await response.json()) as {
      Status: number;
      Answer?: DohAnswer[];
    };

    return {
      kind: 'success',
      status: json.Status,
      answers: json.Answer ?? [],
    };
  } catch (err) {
    if (
      err instanceof Error &&
      (err.name === 'TimeoutError' || err.name === 'AbortError')
    ) {
      return { kind: 'timeout' };
    }
    return {
      kind: 'error',
      message: err instanceof Error ? err.message : String(err),
    };
  }
}

async function queryOneResolver(
  provider: { name: string; baseUrl: string },
  hostname: string
): Promise<ResolverReport> {
  const started = Date.now();

  const [aOutcome, aaaaOutcome, cnameOutcome] = await Promise.all([
    queryDoh(provider, hostname, DNS_TYPE_A),
    queryDoh(provider, hostname, DNS_TYPE_AAAA),
    queryDoh(provider, hostname, DNS_TYPE_CNAME),
  ]);

  const latencyMs = Date.now() - started;

  // Classify resolver status. Precedence: NXDOMAIN > SERVFAIL > NOERROR >
  // network failure. Any NXDOMAIN means the domain does not exist (NXDOMAIN
  // is domain-level, not record-level). Any SERVFAIL means the resolver had
  // an internal issue. Any NOERROR means the resolver responded, even if the
  // answer was NODATA for that record type.
  const successfulStatuses = [aOutcome, aaaaOutcome, cnameOutcome]
    .filter((o): o is Extract<FetchOutcome, { kind: 'success' }> => o.kind === 'success')
    .map((o) => o.status);

  let status: ResolverStatus;
  let errorMessage: string | undefined;

  if (successfulStatuses.includes(3)) {
    status = 'nxdomain';
  } else if (successfulStatuses.includes(2)) {
    status = 'servfail';
  } else if (successfulStatuses.includes(0)) {
    status = 'ok';
  } else {
    const outcomes = [aOutcome, aaaaOutcome, cnameOutcome];
    const hasTimeout = outcomes.some((o) => o.kind === 'timeout');
    const firstError = outcomes.find(
      (o): o is Extract<FetchOutcome, { kind: 'error' }> => o.kind === 'error'
    );
    if (hasTimeout) {
      status = 'timeout';
      errorMessage = `timeout after ${TIMEOUT_MS}ms`;
    } else if (firstError) {
      status = 'error';
      errorMessage = firstError.message;
    } else {
      status = 'error';
      errorMessage = 'no successful response';
    }
  }

  // Extract record sets from successful queries, filtered by record type.
  const aRecords =
    aOutcome.kind === 'success'
      ? aOutcome.answers.filter((r) => r.type === DNS_TYPE_A)
      : [];
  const aaaaRecords =
    aaaaOutcome.kind === 'success'
      ? aaaaOutcome.answers.filter((r) => r.type === DNS_TYPE_AAAA)
      : [];
  const cnameRecords =
    cnameOutcome.kind === 'success'
      ? cnameOutcome.answers.filter((r) => r.type === DNS_TYPE_CNAME)
      : [];

  const report: ResolverReport = {
    server: provider.name,
    status,
    a: aRecords.map((r) => r.data).sort(),
    aaaa: aaaaRecords.map((r) => r.data).sort(),
    ttlSeconds:
      aRecords.length > 0
        ? Math.min(...aRecords.map((r) => r.TTL))
        : null,
    cnameChain: cnameRecords.map((r) => r.data.replace(/\.$/, '')),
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
    DOH_PROVIDERS.map((provider) => queryOneResolver(provider, hostname))
  );

  const successful = resolvers.filter((r) => r.status === 'ok');
  const nxdomainCount = resolvers.filter((r) => r.status === 'nxdomain').length;

  // Consensus: all successful resolvers returned identical A-record sets.
  // Fewer than 2 successes means consensus is not meaningful — report false.
  const consensus =
    successful.length >= 2 &&
    successful.every(
      (r) => JSON.stringify(r.a) === JSON.stringify(successful[0]!.a)
    );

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
    status = 'warn';
  } else {
    status = 'pass';
  }

  const aCount = successful[0]?.a.length ?? 0;
  const aaaaPresent = resolvers.some((r) => r.aaaa.length > 0);

  const payload = {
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
    payload,
  };
}
