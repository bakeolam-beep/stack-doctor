import type { HttpPayload } from '@/types/payloads';

// Purpose-built HTTP visualizer. Synthesizes the response into a
// scannable summary: final status as headline, redirect chain as a
// breadcrumb, timing breakdown, and server/content metadata.

function statusColorClasses(status: number): {
  text: string;
  bar: string;
} {
  if (status === 0) return { text: 'text-status-fail', bar: 'bg-status-fail' };
  if (status >= 200 && status < 300)
    return { text: 'text-status-pass', bar: 'bg-status-pass' };
  if (status >= 300 && status < 400)
    return { text: 'text-status-warn', bar: 'bg-status-warn' };
  return { text: 'text-status-fail', bar: 'bg-status-fail' };
}

function formatBytes(bytes: number): string {
  if (bytes === 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function HttpVisualizer({ payload }: { payload: HttpPayload }) {
  if (payload.finalStatus === 0) {
    return (
      <div className="border-t border-border-subtle bg-bg-base px-4 py-3 space-y-2">
        <div className="font-mono text-xs text-status-fail">
          ✗ No response
        </div>
        {payload.error && (
          <div className="font-mono text-xs text-text-secondary">
            {payload.error}
          </div>
        )}
      </div>
    );
  }

  const colors = statusColorClasses(payload.finalStatus);
  const chainDisplay =
    payload.redirectChain.length > 1
      ? payload.redirectChain.map((h) => h.status).join(' → ')
      : `${payload.finalStatus}`;

  return (
    <div className="border-t border-border-subtle bg-bg-base px-4 py-3 space-y-3">
      <div className="flex items-center justify-between gap-4">
        <div className="flex items-baseline gap-3 min-w-0">
          <span className={`font-mono text-sm ${colors.text} shrink-0`}>
            {payload.finalStatus}
          </span>
          <span className="font-mono text-xs text-text-secondary truncate">
            {payload.finalUrl}
          </span>
        </div>
        {payload.serverHeader && (
          <span className="font-mono text-[10px] text-text-tertiary bg-bg-hover px-2 py-0.5 rounded shrink-0">
            {payload.serverHeader}
          </span>
        )}
      </div>

      {payload.redirectChain.length > 1 && (
        <div className="font-mono text-xs text-text-tertiary">
          Chain: <span className="text-text-secondary">{chainDisplay}</span>
        </div>
      )}

      <div className="grid grid-cols-[80px_1fr] gap-x-3 gap-y-1">
        <span className="font-mono text-[10px] text-text-tertiary uppercase tracking-wider">
          TTFB
        </span>
        <span className="font-mono text-xs text-text-secondary tabular-nums">
          {payload.ttfbMs !== null ? `${payload.ttfbMs}ms` : '—'}
        </span>
        <span className="font-mono text-[10px] text-text-tertiary uppercase tracking-wider">
          Full
        </span>
        <span className="font-mono text-xs text-text-secondary tabular-nums">
          {payload.fullMs}ms
        </span>
        <span className="font-mono text-[10px] text-text-tertiary uppercase tracking-wider">
          Content
        </span>
        <span className="font-mono text-xs text-text-secondary truncate">
          {payload.contentType ?? '—'} · {formatBytes(payload.bodySize)}
        </span>
      </div>

      {payload.error && (
        <div className="pt-2 border-t border-border-subtle font-mono text-xs text-status-fail">
          {payload.error}
        </div>
      )}
    </div>
  );
}
