import type { CheckEvent } from '@/types/events';
import type { HttpPayload } from '@/types/payloads';

// Horizontal timing breakdown. Renders directly below the VerdictBanner.
// Maps the parallel probe timings to a sequential conceptual waterfall.

type ModuleResultEvent = Extract<CheckEvent, { type: 'module_result' }>;

export function ConnectionWaterfall({ events }: { events: CheckEvent[] }) {
  const dnsEvent = events.find(
    (e): e is ModuleResultEvent => e.type === 'module_result' && e.module === 'dns'
  );
  const tlsEvent = events.find(
    (e): e is ModuleResultEvent => e.type === 'module_result' && e.module === 'tls'
  );
  const httpEvent = events.find(
    (e): e is ModuleResultEvent => e.type === 'module_result' && e.module === 'http'
  );

  if (!dnsEvent || !tlsEvent || !httpEvent) {
    return null;
  }

  const dnsMs = dnsEvent.latencyMs;
  const tlsMs = tlsEvent.latencyMs;
  const ttfbMs = (httpEvent.payload as unknown as HttpPayload).ttfbMs ?? 0;
  const transferMs = httpEvent.latencyMs - ttfbMs;

  const totalMs = dnsMs + tlsMs + ttfbMs + transferMs;

  const pct = (val: number) => `${(val / totalMs) * 100}%`;

  return (
    <div className="bg-bg-elevated border border-border-subtle rounded-xl p-4 flex flex-col gap-3">
      <div className="flex items-center justify-between font-mono text-[10px] text-text-tertiary uppercase tracking-wider">
        <span>Connection Lifecycle</span>
        <span>Total: {totalMs}ms</span>
      </div>

      <div className="flex h-6 w-full rounded overflow-hidden bg-bg-base border border-border-subtle">
        {/* DNS (Blue) */}
        <div 
          className="h-full bg-[#3B82F6] flex items-center justify-center text-[8px] text-white/50 overflow-hidden whitespace-nowrap"
          style={{ width: pct(dnsMs) }}
          title={`DNS: ${dnsMs}ms`}
        >
          {dnsMs > 50 && `DNS`}
        </div>
        {/* TLS (Purple) */}
        <div 
          className="h-full bg-[#8B5CF6] flex items-center justify-center text-[8px] text-white/50 overflow-hidden whitespace-nowrap"
          style={{ width: pct(tlsMs) }}
          title={`TLS: ${tlsMs}ms`}
        >
          {tlsMs > 50 && `TLS`}
        </div>
        {/* TTFB (Amber, dynamic highlight if > 300ms) */}
        <div 
          className={`h-full flex items-center justify-center text-[8px] overflow-hidden whitespace-nowrap ${ttfbMs > 300 ? 'bg-status-warn text-black/70' : 'bg-[#F59E0B] text-white/50'}`}
          style={{ width: pct(ttfbMs) }}
          title={`TTFB: ${ttfbMs}ms`}
        >
          {ttfbMs > 50 && `TTFB`}
        </div>
        {/* Transfer (Emerald) */}
        <div 
          className="h-full bg-[#10B981] flex items-center justify-center text-[8px] text-white/50 overflow-hidden whitespace-nowrap"
          style={{ width: pct(transferMs) }}
          title={`Transfer: ${transferMs}ms`}
        >
          {transferMs > 50 && `XFR`}
        </div>
      </div>
    </div>
  );
}
