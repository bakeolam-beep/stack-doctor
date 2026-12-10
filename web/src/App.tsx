import { useState } from 'react';
import type { CheckEvent, ModuleName } from '@/types/events';
import { useCheckStream } from '@/hooks/useCheckStream';
import { AppShell } from '@/components/AppShell';
import { Header } from '@/components/Header';
import { MainContent } from '@/components/MainContent';
import { EmptyHero } from '@/components/EmptyHero';
import { UrlInput } from '@/components/UrlInput';
import { CheckCard } from '@/components/CheckCard';
import { Footer } from '@/components/Footer';
import { RemediationDrawer } from '@/components/RemediationDrawer';
import { TerminalDrawer } from '@/components/TerminalDrawer';
import { AdvancedOptions, rowsToHeaders, type HeaderRow } from '@/components/AdvancedOptions';
import { VerdictBanner } from '@/components/VerdictBanner';
import { ConnectionWaterfall } from '@/components/ConnectionWaterfall';

const MODULES: ModuleName[] = ['dns', 'http', 'tls', 'headers', 'websocket'];

function findModuleEvent(
  events: CheckEvent[],
  module: ModuleName
): CheckEvent | null {
  for (const e of events) {
    if (
      (e.type === 'module_result' || e.type === 'module_error') &&
      e.module === module
    ) {
      return e;
    }
  }
  return null;
}

export default function App() {
  const [url, setUrl] = useState('');
  const [selectedHeader, setSelectedHeader] = useState<string | null>(null);
  const [advancedOpen, setAdvancedOpen] = useState(false);
  const [headerRows, setHeaderRows] = useState<HeaderRow[]>([]);
  const {
    status,
    events,
    error,
    verdict,
    confidence,
    evidence,
    hypotheses,
    start,
    cancel,
  } = useCheckStream();

  // Derived metadata for VerdictBanner. Computed from the events array
  // rather than adding new state to useCheckStream — these are pure
  // derivations, not new sources of truth.
  const startedEvent = events.find((e) => e.type === 'check_started');
  const completedEvent = events.find((e) => e.type === 'check_complete');
  const runAtMs = startedEvent?.type === 'check_started' ? startedEvent.at : null;
  const completedAtMs =
    completedEvent?.type === 'check_complete' ? completedEvent.at : null;
  const durationMs =
    runAtMs !== null && completedAtMs !== null
      ? completedAtMs - runAtMs
      : null;
  const moduleCount = events.filter(
    (e) => e.type === 'module_result' || e.type === 'module_error'
  ).length;

  const isIdle = status === 'idle';
  const isSubmitting = status === 'submitting';
  const isStreaming = status === 'streaming';
  const isComplete = status === 'complete';
  const isError = status === 'error';

  const handleSubmit = () => {
    const trimmed = url.trim();
    if (!trimmed) return;
    const headers = rowsToHeaders(headerRows);
    void start(trimmed, Object.keys(headers).length > 0 ? headers : undefined);
  };

  const handleNewCheck = () => {
    cancel();
    setUrl('');
  };

  return (
    <AppShell>
      <Header connectionState={status} onNewCheck={handleNewCheck} />
      <MainContent>
        {isIdle && <EmptyHero />}

        <div className={isIdle ? 'mt-12' : 'mt-8'}>
          <UrlInput
            value={url}
            onChange={setUrl}
            onSubmit={handleSubmit}
            disabled={isSubmitting || isStreaming}
            isStreaming={isStreaming}
            isSubmitting={isSubmitting}
          />
        </div>

        {isIdle && (
          <AdvancedOptions
            rows={headerRows}
            onChange={setHeaderRows}
            expanded={advancedOpen}
            onToggleExpanded={() => setAdvancedOpen((v) => !v)}
            disabled={false}
          />
        )}

        {isError && error && (
          <div className="mt-8 text-center">
            <p className="font-mono text-sm text-status-warn">{error}</p>
          </div>
        )}

        {(isStreaming || isComplete) &&
          Object.keys(rowsToHeaders(headerRows)).length > 0 && (
            <div className="mt-4 text-center">
              <p className="font-mono text-[10px] text-text-tertiary">
                Sending {Object.keys(rowsToHeaders(headerRows)).length} custom header
                {Object.keys(rowsToHeaders(headerRows)).length > 1 ? 's' : ''}
              </p>
            </div>
          )}

        {(isStreaming || isComplete) && (
          <>
            {/* Reserved space for the verdict banner. When verdict is null
                (i.e., still streaming), we render an invisible placeholder
                with a minimum height so the cards below do not jump when
                the verdict arrives. */}
            <div className="mt-8 min-h-120px">
              {verdict && confidence !== null ? (
                <VerdictBanner
                  verdict={verdict}
                  confidence={confidence}
                  evidence={evidence}
                  hypotheses={hypotheses}
                  moduleCount={moduleCount}
                  durationMs={durationMs}
                  runAt={runAtMs}
                />
              ) : (
                <div className="w-full h-120px border border-transparent rounded-xl" />
              )}
            </div>

            {verdict && (
              <div className="mt-4">
                <ConnectionWaterfall events={events} />
              </div>
            )}

            <div className="mt-6 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {MODULES.map((module) => (
                <CheckCard
                  key={module}
                  module={module}
                  event={findModuleEvent(events, module)}
                  onSelectHeader={setSelectedHeader}
                />
              ))}
            </div>
          </>
        )}

        {isStreaming && (
          <div className="mt-8 text-center">
            <p className="font-mono text-sm text-text-secondary">
              Running 5 probes… · {events.length}{' '}
              {events.length === 1 ? 'event' : 'events'} received
            </p>
          </div>
        )}

        {isComplete && (
          <div className="mt-8 text-center">
            <p className="font-mono text-sm text-text-secondary">
              Check complete · {events.length} events received.
            </p>
          </div>
        )}
      </MainContent>
      <Footer />
      <TerminalDrawer events={events} />
      <RemediationDrawer headerName={selectedHeader} onClose={() => setSelectedHeader(null)} />
    </AppShell>
  );
}