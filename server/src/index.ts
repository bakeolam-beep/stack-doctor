import express from 'express';
import { randomUUID } from 'node:crypto';
import { runChecks } from './orchestrator.js';
import { onCheckEvent } from './event-bus.js';
import { getProbeInfo } from './probe-info.js';
import { validateRequestHeaders } from './security/header-validation.js';
import { rateLimit } from './security/rate-limit.js';
import { getCheckForReplay, getResultsByCheckId } from './db.js';
import type { CheckEvent } from './types/events.js';

const app = express();
const PORT = Number(process.env.PORT ?? 3000);

app.use(express.json());

// --- Health check ---

app.get('/healthz', (_req, res) => {
  res.json({ ok: true });
});

app.get('/api/probe-info', async (_req, res) => {
  try {
    const info = await getProbeInfo();
    res.json(info);
  } catch (err) {
    res.status(500).json({
      error: 'probe-info unavailable',
      detail: err instanceof Error ? err.message : String(err),
    });
  }
});

// --- POST /api/check ---
// Validates the URL, generates a checkId, fires the orchestrator
// asynchronously, and returns 202 immediately. The client uses the
// returned checkId to open an SSE stream at /api/stream/:checkId.

app.post('/api/check', rateLimit, (req, res) => {
  const { url, headers: rawHeaders } = req.body ?? {};

  if (typeof url !== 'string' || url.trim() === '') {
    res.status(400).json({
      error: 'invalid url',
      detail: 'url must be a non-empty string',
    });
    return;
  }

  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    res.status(400).json({
      error: 'invalid url',
      detail: 'url could not be parsed',
    });
    return;
  }

  const allowed = ['http:', 'https:', 'ws:', 'wss:'];
  if (!allowed.includes(parsed.protocol)) {
    res.status(400).json({
      error: 'invalid url',
      detail: `protocol must be one of ${allowed.join(', ')}`,
    });
    return;
  }

  const headerValidation = validateRequestHeaders(rawHeaders);
  if (!headerValidation.ok) {
    res.status(400).json({
      error: 'invalid headers',
      detail: headerValidation.reason,
    });
    return;
  }

  const checkId = randomUUID();
  res.status(202).json({ checkId });

  // Fire-and-forget. The orchestrator's own try/catch/finally
  // guarantees check_complete is emitted even on unexpected failure.
  // Note: requestHeaders NEVER appear in any log or SSE event. They
  // are passed directly to the HTTP probe and discarded afterward.
  void runChecks(checkId, url, headerValidation.headers).catch((err) => {
    console.error(`[orchestrator] unhandled rejection for ${checkId}:`, err);
  });
});

// --- GET /api/stream/:checkId ---
// Server-Sent Events stream. Subscribes to the event bus filtered by
// checkId, writes each event as an SSE frame. Cleans up the listener
// on client disconnect to prevent bus listener leaks.

app.get('/api/stream/:checkId', (req, res) => {
  const checkId = req.params.checkId;

  if (typeof checkId !== 'string' || checkId.length === 0) {
    res.status(400).json({ error: 'invalid checkId' });
    return;
  }

  res.status(200);
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  res.flushHeaders();
  res.write(':ok\n\n');

  // Subscribe FIRST, before any DB query. Between subscription and the
  // DB query completing, live events may fire — they get buffered here
  // and are flushed after replay (with dedup). This closes the race
  // window that caused the original demo to miss check_started and
  // module_result(websocket).
  let replayComplete = false;
  const pendingLive: CheckEvent[] = [];

  const writeEvent = (event: CheckEvent): void => {
    res.write(`data: ${JSON.stringify(event)}\n\n`);
  };

  // Key used for deduplication between replayed events and buffered
  // live events. A module_result has one key per module; other event
  // types have a single key each (they fire at most once per check).
  const eventKey = (event: CheckEvent): string => {
    switch (event.type) {
      case 'check_started':
        return 'check_started';
      case 'module_result':
        return `module_result:${event.module}`;
      case 'module_error':
        return `module_error:${event.module}`;
      case 'verdict':
        return 'verdict';
      case 'check_complete':
        return 'check_complete';
    }
  };

  let closed = false;
  const unsubscribe = onCheckEvent(checkId, (event) => {
    if (closed) return;
    if (replayComplete) {
      writeEvent(event);
    } else {
      pendingLive.push(event);
    }
  });

  let alreadyComplete = false;

  try {
    const check = getCheckForReplay(checkId);

    if (!check) {
      // Check ID unknown — no such run. Emit a synthetic error so the
      // client gets a terminal signal instead of hanging.
      writeEvent({
        type: 'module_error',
        checkId,
        module: 'dns',
        error: 'check not found (unknown checkId)',
        at: Date.now(),
      });
      alreadyComplete = true;
    } else {
      const replayedKeys = new Set<string>();

      // 1. check_started
      writeEvent({
        type: 'check_started',
        checkId,
        url: check.target_url,
        at: check.created_at,
      });
      replayedKeys.add('check_started');

      // 2. All completed module_results, in insertion order
      const results = getResultsByCheckId(checkId);
      for (const r of results) {
        writeEvent({
          type: 'module_result',
          checkId,
          module: r.module as CheckEvent extends { module: infer M } ? M : never,
          status: r.status as 'pass' | 'fail' | 'warn',
          latencyMs: r.latencyMs,
          payload: r.payload,
          at: r.createdAt,
        });
        replayedKeys.add(`module_result:${r.module}`);
      }

      // 3. verdict, if present
      if (check.verdict !== null && check.verdict_confidence !== null) {
        writeEvent({
          type: 'verdict',
          checkId,
          verdict: check.verdict as
            | 'config_issue'
            | 'upstream_outage'
            | 'healthy'
            | 'unknown',
          confidence: check.verdict_confidence,
          evidence: check.verdict_evidence ?? [],
          hypotheses: check.verdict_hypotheses ?? [],
          at: check.completed_at ?? Date.now(),
        });
        replayedKeys.add('verdict');
      }

      // 4. check_complete, if present
      if (check.completed_at !== null) {
        writeEvent({
          type: 'check_complete',
          checkId,
          at: check.completed_at,
        });
        replayedKeys.add('check_complete');
        alreadyComplete = true;
      }

      // 5. Flush buffered live events, skipping any whose key was
      //    already emitted from the DB. This is the dedup step.
      for (const event of pendingLive) {
        if (!replayedKeys.has(eventKey(event))) {
          writeEvent(event);
        }
      }
    }
  } catch (err) {
    writeEvent({
      type: 'module_error',
      checkId,
      module: 'dns',
      error: `replay failed: ${err instanceof Error ? err.message : String(err)}`,
      at: Date.now(),
    });
    alreadyComplete = true;
  }

  pendingLive.length = 0;
  replayComplete = true;

  if (alreadyComplete) {
    closed = true;
    unsubscribe();
    res.end();
    return;
  }

  req.on('close', () => {
    closed = true;
    unsubscribe();
    res.end();
  });
});

app.listen(PORT, () => {
  console.log(`stack-doctor server listening on :${PORT}`);
});
