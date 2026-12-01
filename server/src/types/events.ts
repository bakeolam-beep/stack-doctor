// Wire contract for the SSE stream between server and browser.
//
// Every event shape here is consumed by the React frontend (Sprint 4)
// and produced by the orchestrator (Phase 7) and the individual probe
// modules (Phases 5, 6).
//
// The `payload` field of `module_result` is intentionally generic
// (Record<string, unknown>) because each probe emits a different shape.
// Each probe module defines its own typed payload shape and casts to
// Record<string, unknown> at the emission boundary. The signal names
// inside each payload are specified in docs/diagnostics-design.md.
//
// The `evidence` and `hypotheses` fields of `verdict` are the audit
// trail. `evidence` is human-readable (one string per triggered
// hypothesis). `hypotheses` is the machine-readable list of triggered
// hypothesis IDs, suitable for frontend grouping/filtering.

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
