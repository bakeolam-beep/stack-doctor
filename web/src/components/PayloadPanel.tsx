import type { ModuleName } from '@/types/events';
import type { DnsPayload } from '@/types/payloads';
import { DnsVisualizer } from './visualizers/DnsVisualizer';

// Module-aware payload router. Each module gets a purpose-built
// visualizer that synthesizes the payload into a scannable summary.
// Modules without a visualizer yet (TLS, Headers, HTTP, WebSocket —
// coming in Tasks 19.2 and 19.3) fall back to raw JSON, which is
// Phase-19-scoped technical debt.

export function PayloadPanel({
  module,
  payload,
}: {
  module: ModuleName;
  payload: Record<string, unknown>;
}) {
  switch (module) {
    case 'dns':
      return <DnsVisualizer payload={payload as unknown as DnsPayload} />;
    default:
      return (
        <div className="border-t border-border-subtle bg-bg-base">
          <pre className="p-3 font-mono text-xs text-text-secondary overflow-x-auto whitespace-pre">
            {JSON.stringify(payload, null, 2)}
          </pre>
        </div>
      );
  }
}
