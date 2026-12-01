// Type declarations for the security-headers probe.

export type HeaderSeverity = 'critical' | 'recommended' | 'informational';

export type HeaderFinding = {
  header: string;
  severity: HeaderSeverity;
  present: boolean;
  value: string | null;
  note: string;
};

export type HeadersPayload = {
  findings: HeaderFinding[];
  criticalPresent: number;
  criticalTotal: number;
  recommendedPresent: number;
  recommendedTotal: number;
  // Always empty — headers do not fire hypotheses. Field exists so the
  // classifier's uniform interface works without special-casing.
  hypotheses: [];
};

export type HeadersCheckResult = {
  status: 'pass' | 'warn';
  latencyMs: number;
  payload: HeadersPayload;
};
