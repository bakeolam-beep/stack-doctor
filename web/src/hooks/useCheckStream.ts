import { useCallback, useEffect, useRef, useState } from 'react';
import type { CheckEvent, Verdict } from '@/types/events';

// Implements the "Page & Flow Inventory" state machine from
// docs/frontend-design.md. Two important behaviors:
//
// 1. Deduplication: the backend replays events from the DB when a
//    client connects (Phase 11.5). If EventSource auto-reconnects
//    mid-check, we may see a duplicate of events already received.
//    We dedupe by (type, module) key — same pattern as the backend.
//
// 2. StrictMode safety: React 19 StrictMode double-invokes effects in
//    dev. The hook uses refs (not effect cleanup alone) to track the
//    live EventSource, so unmount/remount does not leak connections
//    or double-fire events.

export type CheckStatus =
  | 'idle'
  | 'submitting'
  | 'streaming'
  | 'complete'
  | 'error';

export type UseCheckStreamResult = {
  status: CheckStatus;
  events: CheckEvent[];
  checkId: string | null;
  // Derived from events — recomputed on every render
  verdict: Verdict | null;
  confidence: number | null;
  evidence: string[];
  hypotheses: string[];
  error: string | null;
  // Actions
  start: (url: string, headers?: Record<string, string>) => Promise<void>;
  cancel: () => void;
};

function eventKey(event: CheckEvent): string {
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
}

export function useCheckStream(): UseCheckStreamResult {
  const [status, setStatus] = useState<CheckStatus>('idle');
  const [events, setEvents] = useState<CheckEvent[]>([]);
  const [checkId, setCheckId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const eventSourceRef = useRef<EventSource | null>(null);
  const seenKeysRef = useRef<Set<string>>(new Set());
  const abortedRef = useRef(false);
  const mountedRef = useRef(true);

  // Cleanup on unmount (and StrictMode dev remount). Closes any live
  // EventSource so we do not leak connections when a parent unmounts.
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      if (eventSourceRef.current) {
        eventSourceRef.current.close();
        eventSourceRef.current = null;
      }
    };
  }, []);

  const cancel = useCallback(() => {
    abortedRef.current = true;
    if (eventSourceRef.current) {
      eventSourceRef.current.close();
      eventSourceRef.current = null;
    }
    seenKeysRef.current.clear();
    setStatus('idle');
    setEvents([]);
    setCheckId(null);
    setError(null);
  }, []);

  const start = useCallback(async (
    url: string,
    headers?: Record<string, string>
  ) => {
    // Reset state from any previous run
    abortedRef.current = false;
    if (eventSourceRef.current) {
      eventSourceRef.current.close();
      eventSourceRef.current = null;
    }
    seenKeysRef.current.clear();
    setEvents([]);
    setCheckId(null);
    setError(null);
    setStatus('submitting');

    // Client-side URL validation — matches the backend's rules exactly
    let parsed: URL;
    try {
      parsed = new URL(url);
    } catch {
      setStatus('error');
      setError('Invalid URL. Must start with http://, https://, ws://, or wss://.');
      return;
    }
    const allowed = ['http:', 'https:', 'ws:', 'wss:'];
    if (!allowed.includes(parsed.protocol)) {
      setStatus('error');
      setError('Invalid URL scheme. Must be http, https, ws, or wss.');
      return;
    }

    // POST /api/check (proxied to backend by Vite — see vite.config.ts)
    let response: Response;
    try {
      const body: { url: string; headers?: Record<string, string> } = { url };
      if (headers && Object.keys(headers).length > 0) {
        body.headers = headers;
      }
      response = await fetch('/api/check', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
    } catch {
      if (abortedRef.current || !mountedRef.current) return;
      setStatus('error');
      setError('Cannot reach backend. Is the server running?');
      return;
    }

    if (abortedRef.current || !mountedRef.current) return;

    if (!response.ok) {
      setStatus('error');
      // Vite's dev proxy returns 502 when the backend is unreachable.
      // From the browser's perspective this is an HTTP response, not a
      // network error — so the fetch() catch block above does not fire.
      // Special-case proxy-level failures so the message matches the
      // design doc's intent: "Cannot reach backend."
      if (response.status === 502 || response.status === 503) {
        setError('Cannot reach backend. Is the server running?');
      } else {
        setError(`Backend rejected request (HTTP ${response.status}).`);
      }
      return;
    }

    let body: { checkId: string };
    try {
      body = (await response.json()) as { checkId: string };
    } catch {
      if (abortedRef.current || !mountedRef.current) return;
      setStatus('error');
      setError('Backend returned invalid JSON.');
      return;
    }

    if (abortedRef.current || !mountedRef.current) return;

    setCheckId(body.checkId);
    setStatus('streaming');

    // Open SSE stream
    const es = new EventSource(`/api/stream/${body.checkId}`);
    eventSourceRef.current = es;

    es.onmessage = (msg) => {
      if (!mountedRef.current) return;

      let event: CheckEvent;
      try {
        event = JSON.parse(msg.data) as CheckEvent;
      } catch {
        return;
      }

      // Dedupe: on reconnect the backend replays from DB. If we already
      // saw this (type, module), skip it.
      const key = eventKey(event);
      if (seenKeysRef.current.has(key)) return;
      seenKeysRef.current.add(key);

      setEvents((prev) => [...prev, event]);

      if (event.type === 'check_complete') {
        es.close();
        eventSourceRef.current = null;
        setStatus('complete');
      }
    };

    es.onerror = () => {
      if (!mountedRef.current) return;
      setStatus((current) => (current === 'complete' ? current : 'error'));
      setError((prev) => prev ?? 'Stream connection failed.');
      es.close();
      eventSourceRef.current = null;
    };
  }, []);

  // Derived values — recomputed on every render from events
  const verdictEvent = events.find((e) => e.type === 'verdict');
  const verdict: Verdict | null =
    verdictEvent?.type === 'verdict' ? verdictEvent.verdict : null;
  const confidence: number | null =
    verdictEvent?.type === 'verdict' ? verdictEvent.confidence : null;
  const evidence: string[] =
    verdictEvent?.type === 'verdict' ? verdictEvent.evidence : [];
  const hypotheses: string[] =
    verdictEvent?.type === 'verdict' ? verdictEvent.hypotheses : [];

  return {
    status,
    events,
    checkId,
    verdict,
    confidence,
    evidence,
    hypotheses,
    error,
    start,
    cancel,
  };
}