import { Fragment } from 'react';
import type { DnsPayload } from '@/types/payloads';

// Purpose-built DNS visualizer. Replaces the raw JSON dump from the
// Sprint 2 MVP. Synthesizes the resolver comparison into a scannable
// table with a consensus badge — the design principle is "extract the
// important signal, do not make the user read curly braces."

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

const STATUS_DOT: Record<string, string> = {
  ok: 'bg-status-pass',
  nxdomain: 'bg-status-fail',
  servfail: 'bg-status-fail',
  timeout: 'bg-status-warn',
  error: 'bg-status-fail',
};

export function DnsVisualizer({ payload }: { payload: DnsPayload }) {
  const okCount = payload.resolvers.filter((r) => r.status === 'ok').length;
  const totalCount = payload.resolvers.length;

  const ttls = payload.resolvers
    .map((r) => r.ttlSeconds)
    .filter((t): t is number => t !== null);
  const ttlMin = ttls.length > 0 ? Math.min(...ttls) : null;
  const ttlMax = ttls.length > 0 ? Math.max(...ttls) : null;
  const ttlRange =
    ttlMin !== null && ttlMax !== null
      ? ttlMin === ttlMax
        ? `${ttlMin}s`
        : `${ttlMin}–${ttlMax}s`
      : '—';

  const cnameCount = payload.resolvers.filter((r) => r.cnameChain.length > 0).length;

  return (
    <div className="border-t border-border-subtle bg-bg-base px-4 py-3 space-y-3">
      <div className="flex items-center justify-between gap-4">
        <span
          className={`font-mono text-xs ${
            payload.consensus ? 'text-status-pass' : 'text-status-warn'
          }`}
        >
          {payload.consensus
            ? `✓ Consensus · ${okCount}/${totalCount} resolvers agree`
            : `⚠ Consensus · resolvers disagree`}
        </span>
        {payload.aaaaPresent && (
          <span className="font-mono text-xs text-text-tertiary">IPv6 enabled</span>
        )}
      </div>

      <div className="grid grid-cols-[minmax(0,1.2fr)_80px_minmax(0,2fr)_50px] gap-x-4 gap-y-2 font-mono text-xs">
        <div className="text-text-tertiary text-[10px] uppercase tracking-wider">
          Resolver
        </div>
        <div className="text-text-tertiary text-[10px] uppercase tracking-wider text-right">
          Latency
        </div>
        <div className="text-text-tertiary text-[10px] uppercase tracking-wider">
          A Records
        </div>
        <div className="text-text-tertiary text-[10px] uppercase tracking-wider text-right">
          Status
        </div>

        {payload.resolvers.map((r, i) => (
          <Fragment key={i}>
            <div className="text-text-primary truncate">
              {RESOLVER_DISPLAY[r.server] ?? r.server}{' '}
              <span className="text-text-tertiary text-[10px]">
                {RESOLVER_IP[r.server] ?? ''}
              </span>
            </div>
            <div className="text-text-secondary text-right tabular-nums">
              {r.latencyMs}ms
            </div>
            <div className="text-text-secondary truncate">
              {r.a.length > 0 ? r.a.join(', ') : '—'}
            </div>
            <div className="text-right">
              <span
                className={`inline-block w-1.5 h-1.5 rounded-full ${
                  STATUS_DOT[r.status] ?? 'bg-status-fail'
                }`}
                aria-label={r.status}
              />
            </div>
          </Fragment>
        ))}
      </div>

      <div className="pt-2 border-t border-border-subtle flex flex-wrap gap-x-4 gap-y-1 font-mono text-xs text-text-tertiary">
        <span>TTL: {ttlRange}</span>
        <span>AAAA: {payload.aaaaPresent ? 'present' : 'none'}</span>
        <span>
          CNAME:{' '}
          {cnameCount > 0
            ? `${cnameCount} resolver${cnameCount > 1 ? 's' : ''}`
            : 'none'}
        </span>
      </div>
    </div>
  );
}
