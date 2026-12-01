// Type declarations for the HTTP probe.

export type HttpHypothesis =
  | 'H_HTTP_5XX'
  | 'H_HTTP_4XX_AUTH'
  | 'H_HTTP_4XX_NOTFOUND'
  | 'H_HTTP_REDIRECT_LOOP'
  | 'H_HTTP_TTFB_HIGH';

export type RedirectHop = {
  url: string;
  status: number;
  location?: string;
};

export type HttpPayload = {
  finalUrl: string;
  finalStatus: number;
  redirectChain: RedirectHop[];
  // Lowercase-keyed flat map of all response headers. Captured here so
  // the headers module (Phase 7) can consume them without a second fetch.
  headers: Record<string, string>;
  bodySize: number;
  ttfbMs: number | null;
  fullMs: number;
  serverHeader: string | null;
  contentType: string | null;
  hypotheses: HttpHypothesis[];
  error?: string;
};

export type HttpCheckResult = {
  status: 'pass' | 'fail' | 'warn';
  latencyMs: number;
  payload: HttpPayload;
};
