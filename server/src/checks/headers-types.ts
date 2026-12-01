// Type declarations for the security-headers probe.

export type HeaderSeverity = 'critical' | 'recommended' | 'informational';

export type HeaderFinding = {
  header: string;
  severity: HeaderSeverity;
  present: boolean;
  // valid = the header is present AND its value meets the quality bar.
  // present-but-weak (e.g. HSTS max-age=300) has present=true, valid=false.
  // Status is computed from 'valid', not 'present'.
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
  // Always empty — headers do not fire hypotheses. Field exists so the
  // classifier's uniform interface works without special-casing.
  hypotheses: [];
};

export type HeadersCheckResult = {
  status: 'pass' | 'warn';
  latencyMs: number;
  payload: HeadersPayload;
};
