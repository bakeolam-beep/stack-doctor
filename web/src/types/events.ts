// Wire contract for the SSE stream. This is a LITERAL COPY of
// server/src/types/events.ts. Sprint 2 has no shared package (see
// docs/frontend-design.md § "What This Design Is NOT"); the two files
// must stay in sync manually.
//
// If a field is added/removed/renamed server-side, this file MUST be
// updated in the same commit. Otherwise the frontend will silently
// mis-handle events.

export type ModuleName = 'dns' | 'http' | 'tls' | 'headers' | 'websocket';

export type ModuleStatus = 'pass' | 'fail' | 'warn';

export type Verdict =
  | 'config_issue'
  | 'upstream_outage'
  | 'healthy'
  | 'unknown';

export type CheckEvent =
  | {
      type: 'check_started';
      checkId: string;
      url: string;
      at: number;
    }
  | {
      type: 'module_result';
      checkId: string;
      module: ModuleName;
      status: ModuleStatus;
      latencyMs: number;
      payload: Record<string, unknown>;
      at: number;
    }
  | {
      type: 'module_error';
      checkId: string;
      module: ModuleName;
      error: string;
      at: number;
    }
  | {
      type: 'verdict';
      checkId: string;
      verdict: Verdict;
      confidence: number;
      evidence: string[];
      hypotheses: string[];
      at: number;
    }
  | {
      type: 'check_complete';
      checkId: string;
      at: number;
    };