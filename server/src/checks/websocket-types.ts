// Type declarations for the WebSocket handshake probe.

export type WsHypothesis =
  | 'H_WS_UPGRADE_4XX'
  | 'H_WS_UPGRADE_5XX'
  | 'H_WS_NO_RESPONSE'
  | 'H_WS_HANDSHAKE_MALFORMED';

export type WebSocketPayload = {
  url: string;
  // Whether the input URL had ws:// or wss:// scheme. If false, the
  // probe skipped and returned status 'warn' — the orchestrator is
  // expected to URL-gate, but the probe is defensive.
  isWebSocketUrl: boolean;
  handshakeSuccess: boolean;
  // 101 = successful upgrade. 4xx/5xx = server responded with error.
  // null = no HTTP response at all (DNS failure, connection refused, timeout).
  upgradeStatus: number | null;
  acceptedProtocol: string | null;
  // Time from probe start to the 'open' event. null if handshake never completed.
  openMs: number | null;
  closeCode: number | null;
  closeReason: string | null;
  hypotheses: WsHypothesis[];
  error?: string;
  note?: string;
};

export type WebSocketCheckResult = {
  status: 'pass' | 'fail' | 'warn';
  latencyMs: number;
  payload: WebSocketPayload;
};
