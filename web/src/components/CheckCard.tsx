import { useState } from 'react';
import type { CheckEvent, ModuleName, ModuleStatus } from '@/types/events';
import { ModuleIcon } from './ModuleIcon';
import { StatusDot } from './StatusDot';
import { LatencyDisplay } from './LatencyDisplay';
import { PayloadPanel } from './PayloadPanel';

// Row layout. Replaces the earlier grid card design (which rendered
// cramped at 200px width in a 5-across grid — see docs/frontend-design.md
// § "Design History" for the change reason). Rows are full width,
// column-aligned, with a chevron affordance and a full-width payload
// expansion. Reads like a terminal table, not a card grid.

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

function ChevronIcon({ expanded }: { expanded: boolean }) {
  return (
    <svg
      width="12"
      height="12"
      viewBox="0 0 12 12"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      style={{
        transitionProperty: 'transform',
        transitionDuration: 'var(--duration-hover)',
        transform: expanded ? 'rotate(180deg)' : 'rotate(0deg)',
      }}
      aria-hidden="true"
    >
      <path d="M3 4.5L6 7.5L9 4.5" />
    </svg>
  );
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
    <div>
      <button
        type="button"
        onClick={() => canExpand && setExpanded((v) => !v)}
        disabled={!canExpand}
        className="w-full px-4 py-3 flex items-center gap-4 text-left transition-colors duration-120ms hover:bg-bg-hover disabled:cursor-default disabled:hover:bg-transparent"
        aria-expanded={expanded}
        aria-label={`${module} ${statusWord}`}
      >
        <span className="text-text-secondary shrink-0">
          <ModuleIcon module={module} />
        </span>
        <span className="font-mono text-xs text-text-primary w-24 shrink-0">
          {MODULE_DISPLAY_NAME[module]}
        </span>
        <span className="flex items-center gap-2 w-24 shrink-0">
          <StatusDot
            status={state.kind === 'settled' ? state.status : null}
            pending={state.kind === 'pending'}
          />
          <span className={`font-mono text-xs ${statusColorClass}`}>
            {statusWord}
          </span>
        </span>
        <span className="flex-1" />
        <LatencyDisplay latencyMs={latencyMs} />
        <span className="w-4 shrink-0 text-text-tertiary">
          {canExpand && <ChevronIcon expanded={expanded} />}
        </span>
      </button>

      {expanded && state.kind === 'settled' && (
        <PayloadPanel module={module} payload={state.payload} />
      )}
      {expanded && state.kind === 'error' && (
        <div className="border-t border-border-subtle bg-bg-base px-4 py-3">
          <p className="font-mono text-xs text-status-fail">{state.error}</p>
        </div>
      )}
    </div>
  );
}