import { StatusIndicator, type ConnectionState } from './StatusIndicator';
import { useProbeInfo } from '@/hooks/useProbeInfo';
import { Logo } from './Logo';

function formatUptime(seconds: number): string {
  if (seconds < 60) return `${seconds}s`;
  if (seconds < 3600) return `${Math.floor(seconds / 60)}m`;
  if (seconds < 86400) return `${Math.floor(seconds / 3600)}h`;
  return `${Math.floor(seconds / 86400)}d`;
}

export function Header({
  connectionState,
  onNewCheck,
}: {
  connectionState: ConnectionState;
  onNewCheck?: () => void;
}) {
  const probeInfo = useProbeInfo();

  const ip = probeInfo?.publicIp ?? probeInfo?.localIp ?? null;
  const region = probeInfo?.region ?? null;
  const uptime =
    probeInfo !== null ? formatUptime(probeInfo.uptimeSeconds) : null;

  return (
    <header className="h-14 flex items-center justify-between px-8 border-b border-border-subtle">
      <div className="flex flex-col gap-0.5">
        <div className="flex items-center gap-3">
          <Logo className="text-text-primary" />
          <span className="font-sans text-sm font-medium tracking-[0.15em] uppercase text-text-primary mt-0.5">
            Stack Doctor
          </span>
          <span className="font-mono text-[10px] text-text-tertiary mt-0.5">
            v0.1.0
          </span>
        </div>
        {ip && region && uptime && (
          <span className="font-mono text-[10px] text-text-tertiary">
            probe: {ip} · {region} · {uptime}
          </span>
        )}
      </div>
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
