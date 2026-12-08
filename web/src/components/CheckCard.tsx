import { useState } from 'react';
import type { CheckEvent, ModuleName, ModuleStatus } from '@/types/events';
import { ModuleIcon } from './ModuleIcon';
import { StatusDot } from './StatusDot';
import { LatencyDisplay } from './LatencyDisplay';
import { PayloadPanel } from './PayloadPanel';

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
}: {
  module: ModuleName;
  event: CheckEvent | null;
}) {
  const [expanded, setExpanded] = useState(false);
  const state = deriveState(event);

  const isSettledOrError = state.kind === 'settled' || state.kind === 'error';
  const canExpand = isSettledOrError;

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
    <div className="bg-bg-elevated border border-border-subtle rounded-lg overflow-hidden transition-colors duration-120 hover:border-border-strong">
      <button
        type="button"
        onClick={() => canExpand && setExpanded((v) => !v)}
        disabled={!canExpand}
        className="w-full p-4 flex flex-col gap-2 text-left disabled:cursor-default"
        aria-expanded={expanded}
        aria-label={`${module} ${statusWord}`}
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <span className="text-text-secondary shrink-0">
              <ModuleIcon module={module} />
            </span>
            <span className="font-mono text-xs text-text-primary truncate">
              {MODULE_DISPLAY_NAME[module]}
            </span>
          </div>
          <StatusDot
            status={state.kind === 'settled' ? state.status : null}
            pending={state.kind === 'pending'}
          />
        </div>
        <div className="flex items-baseline justify-between gap-2">
          <span className={`font-mono text-xs ${statusColorClass}`}>
            {statusWord}
          </span>
          <LatencyDisplay latencyMs={latencyMs} />
        </div>
      </button>

      {expanded && state.kind === 'settled' && (
        <PayloadPanel payload={state.payload} />
      )}
      {expanded && state.kind === 'error' && (
        <div className="border-t border-border-subtle bg-bg-base px-3 py-2">
          <p className="font-mono text-xs text-status-fail">{state.error}</p>
        </div>
      )}
    </div>
  );
}