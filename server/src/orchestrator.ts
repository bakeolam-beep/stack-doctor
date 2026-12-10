import {
  insertCheck,
  insertResult,
  updateVerdict,
  markCheckComplete,
} from './db.js';
import { emitCheckEvent } from './event-bus.js';
import { runDnsCheck } from './checks/dns.js';
import { runHttpCheck } from './checks/http.js';
import { runTlsCheck } from './checks/tls.js';
import { runWebSocketCheck } from './checks/websocket.js';
import { runHeadersCheck } from './checks/headers.js';
import { classify, type ClassifierInput } from './classifier.js';
import type { HttpPayload } from './checks/http.js';
import type { ModuleName, ModuleStatus } from './types/events.js';

// Unified result shape after a probe completes (or fails). The payload
// is Record<string, unknown> at this boundary — each probe's typed
// payload gets cast here so the orchestrator can persist and emit
// uniformly.
type ModuleResult = {
  module: ModuleName;
  status: ModuleStatus;
  latencyMs: number;
  payload: Record<string, unknown>;
  hypotheses: string[];
};

// Wrap a probe promise: on success, persist the result and emit the
// module_result event; on failure, emit a module_error. Returns the
// wrapped ModuleResult on success, null on failure. Never throws.
//
// The probe is passed as a promise (not a thunk) because all four
// parallel probes are started BEFORE executeProbe is called — they
// run concurrently. executeProbe only awaits the promise, it does
// not control when the probe starts.
async function executeProbe(
  checkId: string,
  module: ModuleName,
  probePromise: Promise<{
    status: ModuleStatus;
    latencyMs: number;
    payload: { hypotheses: string[] };
  }>
): Promise<ModuleResult | null> {
  try {
    const result = await probePromise;
    const payloadRecord = result.payload as unknown as Record<string, unknown>;
    insertResult({
      checkId,
      module,
      status: result.status,
      latencyMs: result.latencyMs,
      payload: payloadRecord,
    });
    emitCheckEvent({
      type: 'module_result',
      checkId,
      module,
      status: result.status,
      latencyMs: result.latencyMs,
      payload: payloadRecord,
      at: Date.now(),
    });
    return {
      module,
      status: result.status,
      latencyMs: result.latencyMs,
      payload: payloadRecord,
      hypotheses: result.payload.hypotheses,
    };
  } catch (err) {
    emitCheckEvent({
      type: 'module_error',
      checkId,
      module,
      error: err instanceof Error ? err.message : String(err),
      at: Date.now(),
    });
    return null;
  }
}

export async function runChecks(
  checkId: string,
  url: string,
  requestHeaders: Record<string, string> = {}
): Promise<void> {
  try {
    const parsed = new URL(url);
    const hostname = parsed.hostname;

    insertCheck(checkId, url);
    emitCheckEvent({ type: 'check_started', checkId, url, at: Date.now() });

    // --- Phase 1: four probes in parallel ---
    // Start all four promises FIRST so they run concurrently. Then
    // pass the already-started promises into executeProbe (which
    // awaits and handles emission/persistence uniformly).
    const [dnsRes, httpRes, tlsRes, wsRes] = await Promise.all([
      executeProbe(checkId, 'dns', runDnsCheck(hostname)),
      executeProbe(checkId, 'http', runHttpCheck(url, requestHeaders)),
      executeProbe(checkId, 'tls', runTlsCheck(hostname)),
      executeProbe(checkId, 'websocket', runWebSocketCheck(url)),
    ]);

    // --- Phase 2: headers consumes the http response ---
    let headersRes: ModuleResult | null = null;
    if (httpRes) {
      const httpPayload = httpRes.payload as unknown as HttpPayload;
      headersRes = await executeProbe(
        checkId,
        'headers',
        Promise.resolve(runHeadersCheck({ headers: httpPayload.headers, url }))
      );
    } else {
      // HTTP crashed — we cannot audit headers. Emit a warn result
      // so the client sees the skip, and count it as completed-but-
      // inconclusive for the classifier.
      const skipPayload: Record<string, unknown> = {
        findings: [],
        criticalPresent: 0,
        criticalTotal: 0,
        recommendedPresent: 0,
        recommendedTotal: 0,
        hypotheses: [],
        note: 'headers skipped: http probe did not complete',
      };
      insertResult({
        checkId,
        module: 'headers',
        status: 'warn',
        latencyMs: 0,
        payload: skipPayload,
      });
      emitCheckEvent({
        type: 'module_result',
        checkId,
        module: 'headers',
        status: 'warn',
        latencyMs: 0,
        payload: skipPayload,
        at: Date.now(),
      });
      headersRes = {
        module: 'headers',
        status: 'warn',
        latencyMs: 0,
        payload: skipPayload,
        hypotheses: [],
      };
    }

    // --- Phase 3: classifier ---
    const classifierInput: ClassifierInput[] = [];
    for (const res of [dnsRes, httpRes, tlsRes, wsRes, headersRes]) {
      if (res) {
        classifierInput.push({
          module: res.module,
          status: res.status,
          hypotheses: res.hypotheses,
        });
      }
    }
    const verdict = classify(classifierInput);

    updateVerdict(
      checkId,
      verdict.verdict,
      verdict.confidence,
      verdict.evidence,
      verdict.hypotheses
    );
    emitCheckEvent({
      type: 'verdict',
      checkId,
      verdict: verdict.verdict,
      confidence: verdict.confidence,
      evidence: verdict.evidence,
      hypotheses: verdict.hypotheses,
      at: Date.now(),
    });
  } catch (err) {
    // Last-resort safety net. Even if the orchestrator's own logic
    // crashes (bad URL, DB unavailable, classifier bug), the client
    // must receive a terminal signal.
    emitCheckEvent({
      type: 'module_error',
      checkId,
      module: 'dns',
      error: `orchestrator failure: ${err instanceof Error ? err.message : String(err)}`,
      at: Date.now(),
    });
  } finally {
    // Mark complete in DB BEFORE emitting check_complete. The SSE route's
    // replay reads completed_at to know whether to close the stream. If
    // the bus fires check_complete before the DB write lands, a client
    // reconnecting during that tiny window could hang.
    markCheckComplete(checkId);
    emitCheckEvent({ type: 'check_complete', checkId, at: Date.now() });
  }
}
