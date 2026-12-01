// Type declarations for the TLS certificate probe.

export type TlsHypothesis =
  | 'H_TLS_EXPIRED'
  | 'H_TLS_HOSTNAME_MISMATCH'
  | 'H_TLS_CHAIN_BROKEN'
  | 'H_TLS_DEPRECATED'
  | 'H_TLS_SELF_SIGNED'
  | 'H_TLS_HANDSHAKE_FAIL_TLS_VERSION';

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
  // Node's TLS-layer verification result. authorized=false with
  // authorizationError set is supplementary evidence for the classifier.
  authorized: boolean;
  authorizationError: string | null;
  hypotheses: TlsHypothesis[];
  error?: string;
};

export type TlsCheckResult = {
  status: 'pass' | 'fail' | 'warn';
  latencyMs: number;
  payload: TlsPayload;
};
