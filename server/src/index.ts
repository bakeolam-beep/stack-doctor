import express from 'express';
import { randomUUID } from 'node:crypto';
import { runChecks } from './orchestrator.js';
import { onCheckEvent } from './event-bus.js';

const app = express();
const PORT = Number(process.env.PORT ?? 3000);

app.use(express.json());

// --- Health check ---

app.get('/healthz', (_req, res) => {
  res.json({ ok: true });
});

// --- POST /api/check ---
// Validates the URL, generates a checkId, fires the orchestrator
// asynchronously, and returns 202 immediately. The client uses the
// returned checkId to open an SSE stream at /api/stream/:checkId.

app.post('/api/check', (req, res) => {
  const { url } = req.body ?? {};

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

  const checkId = randomUUID();
  res.status(202).json({ checkId });

  // Fire-and-forget. The orchestrator's own try/catch/finally
  // guarantees check_complete is emitted even on unexpected failure.
  void runChecks(checkId, url).catch((err) => {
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

  // SSE comment opens the stream in browsers immediately, before
  // any data event arrives. Some proxies only consider a connection
  // "live" after the first byte is sent.
  res.write(':ok\n\n');

  const unsubscribe = onCheckEvent(checkId, (event) => {
    res.write(`data: ${JSON.stringify(event)}\n\n`);
  });

  req.on('close', () => {
    unsubscribe();
    res.end();
  });
});

app.listen(PORT, () => {
  console.log(`stack-doctor server listening on :${PORT}`);
});
