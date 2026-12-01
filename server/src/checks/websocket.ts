import WebSocket from 'ws';
import type {
  WebSocketCheckResult,
  WebSocketPayload,
  WsHypothesis,
} from './websocket-types.js';

// Re-export types so downstream imports from './websocket.js' continue to work.
export type {
  WsHypothesis,
  WebSocketPayload,
  WebSocketCheckResult,
} from './websocket-types.js';

// Source: docs/diagnostics-design.md § "WebSocket Layer" — 5-second
// connection timeout. 10× the p95 handshake latency across cloud providers.
const TIMEOUT_MS = 5000;

// Safety margin beyond TIMEOUT_MS for the post-timeout cleanup grace period.
const CLEANUP_GRACE_MS = 500;

function isWebSocketUrl(url: string): boolean {
  return url.startsWith('ws://') || url.startsWith('wss://');
}

// DNS-layer failures do NOT fire a WS hypothesis — the DNS probe is the
// primary signal. Connection failures and timeouts DO fire H_WS_NO_RESPONSE
// because from the WS layer's perspective they are the same observable
// signal (no upgrade response).
function isDnsError(message: string): boolean {
  return (
    message.includes('ENOTFOUND') ||
    message.includes('EAI_AGAIN') ||
    message.includes('getaddrinfo')
  );
}

function classify4xx(status: number): WsHypothesis[] {
  if (status >= 400 && status < 500) {
    return ['H_WS_UPGRADE_4XX'];
  }
  if (status >= 500 && status < 600) {
    return ['H_WS_UPGRADE_5XX'];
  }
  return [];
}

export async function runWebSocketCheck(
  url: string
): Promise<WebSocketCheckResult> {
  // Non-WS URL — return a warn result with clear note, no network call.
  if (!isWebSocketUrl(url)) {
    return {
      status: 'warn',
      latencyMs: 0,
      payload: {
        url,
        isWebSocketUrl: false,
        handshakeSuccess: false,
        upgradeStatus: null,
        acceptedProtocol: null,
        openMs: null,
        closeCode: null,
        closeReason: null,
        hypotheses: [],
        note: 'not a WebSocket URL (ws:// or wss://) — probe skipped',
      },
    };
  }

  return new Promise<WebSocketCheckResult>((resolve) => {
    const started = Date.now();
    let settled = false;

    let upgradeStatus: number | null = null;
    let acceptedProtocol: string | null = null;
    let openMs: number | null = null;
    let closeCode: number | null = null;
    let closeReason: string | null = null;
    let errorMessage: string | null = null;

    const finalize = (): WebSocketCheckResult => {
      const latencyMs = Date.now() - started;

      let status: 'pass' | 'fail' | 'warn';
      let hypotheses: WsHypothesis[] = [];

      if (openMs !== null) {
        // Handshake succeeded (open event fired before any error/close).
        status = 'pass';
      } else if (errorMessage !== null) {
        // No handshake. If DNS, no WS hypothesis; otherwise H_WS_NO_RESPONSE.
        status = 'fail';
        if (!isDnsError(errorMessage)) {
          hypotheses = ['H_WS_NO_RESPONSE'];
        }
      } else if (upgradeStatus !== null) {
        // Server responded with non-101 status.
        status = 'fail';
        hypotheses = classify4xx(upgradeStatus);
      } else {
        // No event ever fired — timeout.
        status = 'fail';
        hypotheses = ['H_WS_NO_RESPONSE'];
      }

      const payload: WebSocketPayload = {
        url,
        isWebSocketUrl: true,
        handshakeSuccess: openMs !== null,
        upgradeStatus,
        acceptedProtocol,
        openMs,
        closeCode,
        closeReason,
        hypotheses,
      };
      if (errorMessage) payload.error = errorMessage;

      return { status, latencyMs, payload };
    };

    const finish = (): void => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      try {
        ws.terminate();
      } catch {
        // Already closed — ignore.
      }
      resolve(finalize());
    };

    const ws = new WebSocket(url, { handshakeTimeout: TIMEOUT_MS });

    const timer = setTimeout(() => {
      if (settled) return;
      if (errorMessage === null && upgradeStatus === null && openMs === null) {
        errorMessage = `no handshake response within ${TIMEOUT_MS + CLEANUP_GRACE_MS}ms`;
      }
      finish();
    }, TIMEOUT_MS + CLEANUP_GRACE_MS);

    ws.on('open', () => {
      openMs = Date.now() - started;
      acceptedProtocol = ws.protocol || null;
      upgradeStatus = 101; // implied by successful handshake
      // Close gracefully — we have what we need.
      ws.close(1000, 'diagnostic complete');
    });

    ws.on('close', (code, reasonBuf) => {
      closeCode = code;
      closeReason = reasonBuf.toString() || null;
      finish();
    });

    ws.on('unexpected-response', (_req, res) => {
      upgradeStatus = res.statusCode ?? null;
      // Must consume the response body to prevent socket hang.
      res.destroy();
      // After destroy, error or close will fire — finish() runs there.
      // Safety: also finish on next tick in case neither fires.
      setImmediate(finish);
    });

    ws.on('error', (err) => {
      if (errorMessage === null) {
        errorMessage = err.message;
      }
      finish();
    });
  });
}
