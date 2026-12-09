// Frontend-only copy of per-module payload types. The wire contract
// (events.ts) has `payload: Record<string, unknown>` because events
// are uniform across modules. Visualizers narrow this generic type
// to the module-specific shape for type-safe rendering.
//
// Source of truth: server/src/checks/*-types.ts. If those files
// change, update this one to match.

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

export type DnsPayload = {
  hostname: string;
  resolvers: ResolverReport[];
  consensus: boolean;
  aCount: number;
  aaaaPresent: boolean;
  hypotheses: string[];
};

export type RedirectHop = {
  url: string;
  status: number;
  location?: string;
};

export type HttpPayload = {
  finalUrl: string;
  finalStatus: number;
  redirectChain: RedirectHop[];
  headers: Record<string, string>;
  bodySize: number;
  ttfbMs: number | null;
  fullMs: number;
  serverHeader: string | null;
  contentType: string | null;
  hypotheses: string[];
  error?: string;
};

export type TlsPayload = {
  hostname: string;
  port: number;
  handshakeSuccess: boolean;
  protocolVersion: string | null;
  cipherName: string | null;
  certSubjectCN: string | null;
  certIssuerCN: string | null;
  certValidFrom: string | null;
  certValidTo: string | null;
  certDaysRemaining: number | null;
  hostnameMatch: boolean | null;
  chainDepth: number | null;
  chainValid: boolean | null;
  selfSigned: boolean;
  ocspStapled: boolean;
  authorized: boolean;
  authorizationError: string | null;
  hypotheses: string[];
  error?: string;
};

export type HeaderSeverity = 'critical' | 'recommended' | 'informational';

export type HeaderFinding = {
  header: string;
  severity: HeaderSeverity;
  present: boolean;
  valid: boolean;
  value: string | null;
  note: string;
};

export type HeadersPayload = {
  findings: HeaderFinding[];
  criticalPresent: number;
  criticalTotal: number;
  recommendedPresent: number;
  recommendedTotal: number;
  hypotheses: [];
  note?: string;
};

export type WebSocketPayload = {
  url: string;
  isWebSocketUrl: boolean;
  handshakeSuccess: boolean;
  upgradeStatus: number | null;
  acceptedProtocol: string | null;
  openMs: number | null;
  closeCode: number | null;
  closeReason: string | null;
  hypotheses: string[];
  error?: string;
  note?: string;
};
