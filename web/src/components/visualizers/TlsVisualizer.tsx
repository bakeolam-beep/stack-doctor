import type { TlsPayload } from '@/types/payloads';

// Purpose-built TLS visualizer. Synthesizes certificate state into a
// scannable summary: handshake result, cert identity, expiry as a
// visual gauge, and chain facts as checkmarks.

function expiryColorClasses(daysRemaining: number | null): {
  bar: string;
  text: string;
} {
  if (daysRemaining === null) {
    return { bar: 'bg-text-tertiary', text: 'text-text-tertiary' };
  }
  if (daysRemaining < 7) {
    return { bar: 'bg-status-fail', text: 'text-status-fail' };
  }
  if (daysRemaining < 30) {
    return { bar: 'bg-status-warn', text: 'text-status-warn' };
  }
  return { bar: 'bg-status-pass', text: 'text-status-pass' };
}

// Bar fill: 90-day baseline. Certs with 90+ days fill the bar; less
// than that scales proportionally. Below 0 clamps to empty.
function expiryFillPercent(daysRemaining: number | null): number {
  if (daysRemaining === null || daysRemaining < 0) return 0;
  const baseline = 90;
  return Math.min(100, (daysRemaining / baseline) * 100);
}

function expiryLabel(daysRemaining: number | null): string {
  if (daysRemaining === null) return 'unknown';
  if (daysRemaining < 0) return `expired ${Math.abs(daysRemaining)} days ago`;
  if (daysRemaining === 1) return '1 day remaining';
  return `${daysRemaining} days remaining`;
}

function ChainFact({
  label,
  value,
  ok,
}: {
  label: string;
  value: string;
  ok: boolean;
}) {
  return (
    <div className="flex items-center justify-between gap-4">
      <span className="font-mono text-[10px] text-text-tertiary uppercase tracking-wider">
        {label}
      </span>
      <span
        className={`font-mono text-xs ${ok ? 'text-status-pass' : 'text-status-warn'}`}
      >
        {ok ? '✓' : '⚠'} {value}
      </span>
    </div>
  );
}

export function TlsVisualizer({ payload }: { payload: TlsPayload }) {
  if (!payload.handshakeSuccess) {
    return (
      <div className="border-t border-border-subtle bg-bg-base px-4 py-3 space-y-2">
        <div className="font-mono text-xs text-status-fail">
          ✗ Handshake failed
        </div>
        {payload.error && (
          <div className="font-mono text-xs text-text-secondary">
            {payload.error}
          </div>
        )}
      </div>
    );
  }

  const colors = expiryColorClasses(payload.certDaysRemaining);
  const fill = expiryFillPercent(payload.certDaysRemaining);

  return (
    <div className="border-t border-border-subtle bg-bg-base px-4 py-3 space-y-4">
      <div className="flex items-center justify-between gap-4">
        <span className="font-mono text-xs text-status-pass">
          ✓ Handshake · {payload.protocolVersion ?? 'unknown protocol'}
        </span>
        {payload.cipherName && (
          <span className="font-mono text-[10px] text-text-tertiary">
            {payload.cipherName}
          </span>
        )}
      </div>

      <div className="space-y-3">
        <div className="grid grid-cols-[72px_1fr] gap-x-3 gap-y-1">
          <span className="font-mono text-[10px] text-text-tertiary uppercase tracking-wider">
            Subject
          </span>
          <span className="font-mono text-xs text-text-primary truncate">
            {payload.certSubjectCN ?? '—'}
          </span>
          <span className="font-mono text-[10px] text-text-tertiary uppercase tracking-wider">
            Issuer
          </span>
          <span className="font-mono text-xs text-text-secondary truncate">
            {payload.certIssuerCN ?? '—'}
          </span>
          <span className="font-mono text-[10px] text-text-tertiary uppercase tracking-wider">
            Valid
          </span>
          <span className="font-mono text-xs text-text-secondary">
            {payload.certValidFrom ?? '—'} → {payload.certValidTo ?? '—'}
          </span>
        </div>

        <div className="space-y-1">
          <div className="flex items-baseline justify-between">
            <span className="font-mono text-[10px] text-text-tertiary uppercase tracking-wider">
              Expires
            </span>
            <span className={`font-mono text-xs ${colors.text}`}>
              {expiryLabel(payload.certDaysRemaining)}
            </span>
          </div>
          <div className="w-full h-1.5 rounded-full bg-bg-hover overflow-hidden">
            <div
              className={`h-full rounded-full ${colors.bar}`}
              style={{ width: `${fill}%` }}
            />
          </div>
        </div>
      </div>

      <div className="pt-3 border-t border-border-subtle space-y-1">
        <ChainFact
          label="Chain depth"
          value={
            payload.chainDepth !== null
              ? `${payload.chainDepth}${payload.chainValid ? ' · valid' : ' · broken'}`
              : '—'
          }
          ok={payload.chainValid === true}
        />
        <ChainFact
          label="OCSP stapling"
          value={payload.ocspStapled ? 'stapled' : 'not stapled'}
          ok={payload.ocspStapled}
        />
        <ChainFact
          label="SAN match"
          value={payload.hostnameMatch === true ? 'matches hostname' : 'mismatch'}
          ok={payload.hostnameMatch === true}
        />
        <ChainFact
          label="Self-signed"
          value={payload.selfSigned ? 'yes' : 'no'}
          ok={!payload.selfSigned}
        />
      </div>
    </div>
  );
}