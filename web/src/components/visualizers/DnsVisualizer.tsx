import { Fragment } from 'react';
import type { DnsPayload } from '@/types/payloads';

const RESOLVER_DISPLAY: Record<string, string> = {
  google: 'Google',
  cloudflare: 'Cloudflare',
  'adguard-unfiltered': 'AdGuard',
};

const RESOLVER_IP: Record<string, string> = {
  google: '8.8.8.8',
  cloudflare: '1.1.1.1',
  'adguard-unfiltered': 'unfiltered',
};

export function DnsVisualizer({ payload }: { payload: DnsPayload }) {
  const okCount = payload.resolvers.filter((r) => r.status === 'ok').length;
  const totalCount = payload.resolvers.length;
  
  // Check if any A records diverge from the first successful resolver
  const referenceA = payload.resolvers.find(r => r.status === 'ok')?.a.join(',') || '';

  return (
    <div className="p-4 space-y-4">
      <div className="flex items-center justify-between gap-4">
        <span
          className={`font-mono text-xs ${
            payload.consensus ? 'text-status-pass' : 'text-status-fail'
          }`}
        >
          {payload.consensus
            ? `✓ Consensus · ${okCount}/${totalCount} converged`
            : `⚠ Divergence Detected`}
        </span>
        {payload.aaaaPresent && (
          <span className="font-mono text-[10px] text-text-tertiary">IPv6 enabled</span>
        )}
      </div>

      <div className="grid grid-cols-[1fr_60px_1fr_60px] gap-x-2 gap-y-2 font-mono text-[10px]">
        <div className="text-text-tertiary uppercase tracking-wider border-b border-border-subtle pb-1">
          Resolver
        </div>
        <div className="text-text-tertiary uppercase tracking-wider border-b border-border-subtle pb-1 text-right">
          RTT
        </div>
        <div className="text-text-tertiary uppercase tracking-wider border-b border-border-subtle pb-1">
          Result IP
        </div>
        <div className="text-text-tertiary uppercase tracking-wider border-b border-border-subtle pb-1 text-right">
          Status
        </div>

        {payload.resolvers.map((r, i) => {
          const isMatch = r.status !== 'ok' || r.a.join(',') === referenceA;
          return (
            <Fragment key={i}>
              <div className="text-text-primary truncate pt-1">
                {RESOLVER_DISPLAY[r.server] ?? r.server}{' '}
                <span className="text-text-tertiary text-[9px]">
                  {RESOLVER_IP[r.server] ?? ''}
                </span>
              </div>
              <div className="text-text-secondary text-right tabular-nums pt-1">
                {r.latencyMs}ms
              </div>
              <div className="text-text-secondary truncate pt-1">
                {r.a.length > 0 ? r.a.join(', ') : '—'}
              </div>
              <div className="text-right pt-1">
                {r.status === 'ok' ? (
                  isMatch ? (
                    <span className="text-status-pass text-[9px] uppercase">Match</span>
                  ) : (
                    <span className="text-status-fail text-[9px] uppercase bg-status-fail/20 px-1 py-0.5 rounded">Diff</span>
                  )
                ) : (
                  <span className="text-status-fail text-[9px] uppercase">Fail</span>
                )}
              </div>
            </Fragment>
          );
        })}
      </div>
    </div>
  );
}
