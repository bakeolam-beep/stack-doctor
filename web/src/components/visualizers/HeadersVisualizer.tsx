import type { HeadersPayload, HeaderFinding, HeaderSeverity } from '@/types/payloads';

// Purpose-built headers visualizer. Severity-grouped triage list.
// Replaces the raw JSON dump from Sprint 2 MVP.

const SEVERITY_ORDER: Record<HeaderSeverity, number> = {
  critical: 0,
  recommended: 1,
  informational: 2,
};

// Icon + color for a finding. Distinguishes "missing" (worst),
// "present-but-issues" (present but !valid), and "valid".
function findingIcon(finding: HeaderFinding): {
  icon: string;
  color: string;
} {
  if (!finding.present) {
    if (finding.severity === 'critical') {
      return { icon: '✗', color: 'text-status-fail' };
    }
    if (finding.severity === 'recommended') {
      return { icon: '⚠', color: 'text-status-warn' };
    }
    return { icon: 'ℹ', color: 'text-text-tertiary' };
  }
  if (!finding.valid) {
    return { icon: '⚠', color: 'text-status-warn' };
  }
  return { icon: '✓', color: 'text-status-pass' };
}

export function HeadersVisualizer({ payload, onSelectHeader }: { payload: HeadersPayload; onSelectHeader?: (header: string) => void }) {
  if (payload.findings.length === 0) {
    return (
      <div className="p-4 space-y-3">
        <p className="font-mono text-xs text-status-warn">
          ⚠ {payload.note ?? 'no header findings recorded'}
        </p>
      </div>
    );
  }

  const sorted = [...payload.findings].sort((a, b) => {
    const sev = SEVERITY_ORDER[a.severity] - SEVERITY_ORDER[b.severity];
    if (sev !== 0) return sev;
    const score = (f: HeaderFinding) =>
      !f.present ? 0 : !f.valid ? 1 : 2;
    return score(a) - score(b);
  });

  const criticalOk =
    payload.criticalPresent === payload.criticalTotal &&
    payload.criticalTotal > 0;
  const recommendedOk =
    payload.recommendedPresent === payload.recommendedTotal &&
    payload.recommendedTotal > 0;

  return (
    <div className="p-4 space-y-3">
      <div className="flex items-center gap-4 font-mono text-xs">
        <span
          className={
            criticalOk ? 'text-status-pass' : 'text-status-fail'
          }
        >
          {payload.criticalPresent}/{payload.criticalTotal} critical
        </span>
        <span className="text-text-tertiary">·</span>
        <span
          className={
            recommendedOk ? 'text-status-pass' : 'text-status-warn'
          }
        >
          {payload.recommendedPresent}/{payload.recommendedTotal} recommended
        </span>
      </div>

      <div className="space-y-1.5">
        {sorted.map((finding, i) => {
          const { icon, color } = findingIcon(finding);
          const isClickable = !finding.present; // Only missing headers have fixes
          return (
            <div
              key={i}
              onClick={() => isClickable && onSelectHeader && onSelectHeader(finding.header)}
              className={`flex items-start gap-3 font-mono text-xs ${isClickable ? 'cursor-pointer hover:bg-bg-hover p-1 -m-1 rounded' : ''}`}
            >
              <span className={`shrink-0 ${color} w-3 text-center`}>
                {icon}
              </span>
              <span className="text-text-primary w-64 shrink-0 truncate text-[11px] uppercase tracking-wide">
                {finding.header}
              </span>
              <span className="text-text-secondary flex-1">
                {finding.note}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}