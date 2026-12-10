import type { ModuleName } from '@/types/events';
import type {
  DnsPayload,
  HeadersPayload,
  HttpPayload,
  TlsPayload,
  WebSocketPayload,
} from '@/types/payloads';
import { DnsVisualizer } from './visualizers/DnsVisualizer';
import { TlsVisualizer } from './visualizers/TlsVisualizer';
import { HeadersVisualizer } from './visualizers/HeadersVisualizer';
import { HttpVisualizer } from './visualizers/HttpVisualizer';
import { WebSocketVisualizer } from './visualizers/WebSocketVisualizer';

// Module-aware payload router. Every module now dispatches to a
// purpose-built visualizer. No fallback to raw JSON in normal flow.

export function PayloadPanel({
  module,
  payload,
  onSelectHeader,
}: {
  module: ModuleName;
  payload: Record<string, unknown>;
  onSelectHeader?: (header: string) => void;
}) {
  switch (module) {
    case 'dns':
      return <DnsVisualizer payload={payload as unknown as DnsPayload} />;
    case 'http':
      return <HttpVisualizer payload={payload as unknown as HttpPayload} />;
    case 'tls':
      return <TlsVisualizer payload={payload as unknown as TlsPayload} />;
    case 'headers':
      return (
        <HeadersVisualizer payload={payload as unknown as HeadersPayload} onSelectHeader={onSelectHeader} />
      );
    case 'websocket':
      return (
        <WebSocketVisualizer payload={payload as unknown as WebSocketPayload} />
      );
  }
}
