import type { WebSocketPayload } from '@/types/payloads';

// Purpose-built WebSocket visualizer. Handles four states:
// 1. Skipped (non-WS URL)      → neutral informative message
// 2. Handshake success (101)    → protocol, openMs, close code
// 3. Non-101 HTTP response      → upgrade status with color
// 4. No response (network fail) → error message

export function WebSocketVisualizer({ payload }: { payload: WebSocketPayload }) {
  if (!payload.isWebSocketUrl) {
    return (
      <div className="border-t border-border-subtle bg-bg-base px-4 py-3">
        <p className="font-mono text-xs text-text-tertiary">
          Skipped — not a WebSocket URL (ws:// or wss://)
        </p>
      </div>
    );
  }

  if (payload.handshakeSuccess) {
    return (
      <div className="border-t border-border-subtle bg-bg-base px-4 py-3 space-y-2">
        <div className="flex items-center justify-between gap-4">
          <span className="font-mono text-xs text-status-pass">
            ✓ Handshake · 101 Switching Protocols
          </span>
          {payload.openMs !== null && (
            <span className="font-mono text-xs text-text-secondary tabular-nums">
              {payload.openMs}ms
            </span>
          )}
        </div>
        <div className="grid grid-cols-[100px_1fr] gap-x-3 gap-y-1">
          <span className="font-mono text-[10px] text-text-tertiary uppercase tracking-wider">
            Protocol
          </span>
          <span className="font-mono text-xs text-text-secondary">
            {payload.acceptedProtocol ?? '—'}
          </span>
          <span className="font-mono text-[10px] text-text-tertiary uppercase tracking-wider">
            Close code
          </span>
          <span className="font-mono text-xs text-text-secondary">
            {payload.closeCode !== null ? payload.closeCode : '—'}
            {payload.closeReason ? ` · ${payload.closeReason}` : ''}
          </span>
        </div>
      </div>
    );
  }

  if (payload.upgradeStatus !== null) {
    const ok = payload.upgradeStatus === 101;
    return (
      <div className="border-t border-border-subtle bg-bg-base px-4 py-3 space-y-2">
        <div className="flex items-center justify-between gap-4">
          <span
            className={`font-mono text-xs ${ok ? 'text-status-pass' : 'text-status-fail'}`}
          >
            ✗ Upgrade rejected · HTTP {payload.upgradeStatus}
          </span>
        </div>
        {payload.error && (
          <div className="font-mono text-xs text-text-secondary">
            {payload.error}
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="border-t border-border-subtle bg-bg-base px-4 py-3 space-y-2">
      <div className="font-mono text-xs text-status-fail">
        ✗ No upgrade response
      </div>
      {payload.error && (
        <div className="font-mono text-xs text-text-secondary">
          {payload.error}
        </div>
      )}
    </div>
  );
}
