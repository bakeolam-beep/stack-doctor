// Design doc § "Interaction Contracts":
//   check_started    → streaming (accent dot)
//   check_complete   → complete
//   stream disconnect → error
// Five states map 1:1 to CheckStatus from useCheckStream.

export type ConnectionState =
  | 'idle'
  | 'submitting'
  | 'streaming'
  | 'complete'
  | 'error';

const STATE_CONFIG: Record<
  ConnectionState,
  { dotClass: string; label: string; pulse: boolean }
> = {
  idle: { dotClass: 'bg-text-tertiary', label: 'idle', pulse: false },
  submitting: { dotClass: 'bg-status-warn', label: 'connecting', pulse: false },
  streaming: { dotClass: 'bg-accent', label: 'streaming', pulse: true },
  complete: { dotClass: 'bg-status-pass', label: 'complete', pulse: false },
  error: { dotClass: 'bg-status-fail', label: 'error', pulse: false },
};

export function StatusIndicator({ state }: { state: ConnectionState }) {
  const config = STATE_CONFIG[state];
  return (
    <div className="flex items-center gap-2">
      <span
        className={`w-2 h-2 rounded-full ${config.dotClass} ${config.pulse ? 'animate-pulse' : ''}`}
        aria-hidden="true"
      />
      <span className="font-mono text-xs text-text-secondary">
        {config.label}
      </span>
    </div>
  );
}