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
      <span className="font-sans text-sm text-text-secondary tracking-tight">
        Stack Doctor
      </span>
      <div className="flex items-center gap-4">
        <StatusIndicator state={connectionState} />
        {connectionState === 'complete' && onNewCheck && (
          <button
            type="button"
            onClick={onNewCheck}
            className="font-sans text-sm text-text-secondary hover:text-text-primary transition-colors duration-120ms"
          >
            New check
          </button>
        )}
      </div>
    </header>
  );
}