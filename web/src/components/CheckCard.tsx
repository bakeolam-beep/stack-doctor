import type { CheckEvent, ModuleName, ModuleStatus } from '@/types/events';
import { ModuleIcon } from './ModuleIcon';
import { StatusDot } from './StatusDot';
import { LatencyDisplay } from './LatencyDisplay';
import { PayloadPanel } from './PayloadPanel';

// Bento grid item. Always visible. No expand/collapse.
// The visualizer renders immediately inside the card body.

const MODULE_DISPLAY_NAME: Record<ModuleName, string> = {
  dns: 'DNS',
  http: 'HTTP',
  tls: 'TLS',
  headers: 'HEADERS',
  websocket: 'WEBSOCKET',
};

type CardState =
  | { kind: 'pending' }
  | {
      kind: 'settled';
      status: ModuleStatus;
      latencyMs: number;
      payload: Record<string, unknown>;
    }
  | { kind: 'error'; error: string };

function deriveState(event: CheckEvent | null): CardState {
  if (!event) return { kind: 'pending' };
  if (event.type === 'module_result') {
    return {
      kind: 'settled',
      status: event.status,
      latencyMs: event.latencyMs,
      payload: event.payload,
    };
  }
  if (event.type === 'module_error') {
    return { kind: 'error', error: event.error };
  }
  return { kind: 'pending' };
}

export function CheckCard({
  module,
  event,
  onSelectHeader,
}: {
  module: ModuleName;
  event: CheckEvent | null;
  onSelectHeader?: (header: string) => void;
}) {
  const state = deriveState(event);

  const statusWord =
    state.kind === 'settled'
      ? state.status
      : state.kind === 'error'
        ? 'error'
        : 'pending';

  const statusColorClass =
    state.kind === 'settled'
      ? state.status === 'pass'
        ? 'text-status-pass'
        : state.status === 'warn'
          ? 'text-status-warn'
          : 'text-status-fail'
      : state.kind === 'error'
        ? 'text-status-fail'
        : 'text-text-tertiary';

  const latencyMs = state.kind === 'settled' ? state.latencyMs : null;

  return (
    <div className="bg-bg-elevated border border-border-subtle rounded-xl flex flex-col overflow-hidden transition-colors duration-[120ms] hover:border-border-strong">
      {/* Card Header */}
      <div className="px-4 py-3 flex items-center justify-between border-b border-border-subtle bg-bg-elevated/50">
        <div className="flex items-center gap-2">
          <span className="text-text-secondary shrink-0">
            <ModuleIcon module={module} />
          </span>
          <span className="font-mono text-xs font-medium text-text-primary">
            {MODULE_DISPLAY_NAME[module]}
          </span>
        </div>
        <div className="flex items-center gap-3">
          <span className={`font-mono text-[10px] uppercase tracking-wider ${statusColorClass}`}>
            {statusWord}
          </span>
          <StatusDot
            status={state.kind === 'settled' ? state.status : null}
            pending={state.kind === 'pending'}
          />
          <div className="w-[1px] h-3 bg-border-subtle" />
          <LatencyDisplay latencyMs={latencyMs} />
        </div>
      </div>

      {/* Card Body (Visualizer) */}
      <div className="flex-1 flex flex-col">
        {state.kind === 'pending' && (
          <div className="flex-1 flex items-center justify-center p-6 text-text-tertiary font-mono text-xs">
            Running probe...
          </div>
        )}
        {state.kind === 'settled' && (
          <PayloadPanel module={module} payload={state.payload} onSelectHeader={onSelectHeader} />
        )}
        {state.kind === 'error' && (
          <div className="p-4 flex-1">
            <p className="font-mono text-xs text-status-fail">{state.error}</p>
          </div>
        )}
      </div>
    </div>
  );
}
