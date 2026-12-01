// Type declarations for the DNS probe, separated from implementation to
// avoid circular re-export issues and to give downstream consumers a
// stable import path independent of the probe's implementation details.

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
  payload: DnsPayload;
};
