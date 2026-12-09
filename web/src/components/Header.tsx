import { StatusIndicator, type ConnectionState } from './StatusIndicator';

export function Header({
  connectionState,
  onNewCheck,
}: {
  connectionState: ConnectionState;
  onNewCheck?: () => void;
}) {
  return (
    <header className="h-14 flex items-center justify-between px-8 border-b border-border-subtle">
      <div className="flex items-baseline gap-3">
        <span className="font-sans text-sm font-medium tracking-[0.15em] uppercase text-text-primary">
          Stack // Doctor
        </span>
        <span className="font-mono text-[10px] text-text-tertiary">v0.1.0</span>
      </div>
      <div className="flex items-center gap-4">
        <StatusIndicator state={connectionState} />
        {connectionState === 'complete' && onNewCheck && (
          <button
            type="button"
            onClick={onNewCheck}
            className="font-sans text-sm text-text-secondary hover:text-text-primary transition-colors duration-[120ms]"
          >
            New check
          </button>
        )}
      </div>
    </header>
  );
}
