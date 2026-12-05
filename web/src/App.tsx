import { useState } from 'react';
import type { FormEvent } from 'react';
import { useCheckStream } from '@/hooks/useCheckStream';
import type { CheckEvent, Verdict } from '@/types/events';

// Temporary test harness for Phase 15.2. Proves the useCheckStream
// hook works end-to-end from a real browser (POST + SSE + dedup +
// clean disconnect). Phase 16 replaces this file with the real app
// shell (EmptyHero, UrlInput, CheckCard grid, VerdictBanner).

function eventLabel(event: CheckEvent): string {
  switch (event.type) {
    case 'check_started':
      return `check_started · ${event.url}`;
    case 'module_result':
      return `module_result · ${event.module} · ${event.status} · ${event.latencyMs}ms`;
    case 'module_error':
      return `module_error · ${event.module} · ${event.error}`;
    case 'verdict':
      return `verdict · ${event.verdict} · confidence ${event.confidence}`;
    case 'check_complete':
      return 'check_complete';
  }
}

function verdictColorClass(verdict: Verdict): string {
  switch (verdict) {
    case 'healthy':
      return 'text-verdict-healthy';
    case 'config_issue':
      return 'text-verdict-config';
    case 'upstream_outage':
      return 'text-verdict-upstream';
    case 'unknown':
      return 'text-verdict-unknown';
  }
}

export default function App() {
  const [url, setUrl] = useState('https://example.com');
  const {
    status,
    events,
    checkId,
    verdict,
    confidence,
    evidence,
    hypotheses,
    error,
    start,
    cancel,
  } = useCheckStream();

  const isActive = status === 'submitting' || status === 'streaming';

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!url.trim() || isActive) return;
    void start(url.trim());
  };

  return (
    <div className="min-h-screen bg-bg-base text-text-primary p-8">
      <div className="max-w-3xl mx-auto flex flex-col gap-6">
        <header className="flex flex-col gap-1">
          <h1 className="text-2xl font-sans tracking-tight">
            Stack Doctor — Hook Test
          </h1>
          <p className="text-sm text-text-secondary">
            Phase 15.2 proof-of-life. Temporary harness; Phase 16 replaces it.
          </p>
        </header>

        <form onSubmit={handleSubmit} className="flex gap-2">
          <input
            type="text"
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            disabled={isActive}
            className="flex-1 bg-bg-elevated border border-border-subtle rounded-md px-3 py-2 font-mono text-sm text-text-primary placeholder:text-text-tertiary focus:outline-2 focus:outline-accent focus:outline-offset-2 disabled:opacity-60"
            placeholder="https://api.example.com"
          />
          <button
            type="submit"
            disabled={isActive || !url.trim()}
            className="bg-bg-elevated border border-border-subtle hover:border-border-strong text-accent px-4 py-2 rounded-md font-sans text-sm disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {status === 'submitting' ? 'Submitting…' : 'Start'}
          </button>
          {isActive && (
            <button
              type="button"
              onClick={cancel}
              className="bg-bg-elevated border border-border-subtle hover:border-border-strong text-text-secondary px-4 py-2 rounded-md font-sans text-sm"
            >
              Cancel
            </button>
          )}
        </form>

        <div className="flex items-center gap-3 text-sm">
          <span className="text-text-secondary">Status:</span>
          <span className="font-mono text-text-primary">{status}</span>
          {checkId && (
            <span className="font-mono text-xs text-text-tertiary ml-auto">
              {checkId}
            </span>
          )}
        </div>

        {error && (
          <div className="bg-bg-elevated border border-status-fail rounded-md px-4 py-3 text-sm font-mono text-status-fail">
            {error}
          </div>
        )}

        {verdict && (
          <div className="bg-bg-elevated border border-border-subtle rounded-md px-4 py-3 flex flex-col gap-2">
            <div className="flex items-baseline gap-2">
              <span className="font-mono text-xs text-text-secondary">
                Verdict:
              </span>
              <span
                className={`font-mono text-sm ${verdictColorClass(verdict)}`}
              >
                {verdict}
              </span>
              {confidence !== null && (
                <span className="font-mono text-xs text-text-tertiary">
                  confidence {(confidence * 100).toFixed(0)}%
                </span>
              )}
            </div>
            {evidence.length > 0 && (
              <ul className="list-disc list-inside text-xs font-mono text-text-secondary">
                {evidence.map((e, i) => (
                  <li key={i}>{e}</li>
                ))}
              </ul>
            )}
            {hypotheses.length > 0 && (
              <div className="text-xs font-mono text-text-tertiary">
                hypotheses: {hypotheses.join(', ')}
              </div>
            )}
          </div>
        )}

        {events.length > 0 && (
          <div className="flex flex-col gap-1">
            <span className="text-xs text-text-secondary uppercase tracking-wider">
              Events ({events.length})
            </span>
            <div className="bg-bg-elevated border border-border-subtle rounded-md divide-y divide-border-subtle overflow-hidden">
              {events.map((event, i) => (
                <div
                  key={i}
                  className="px-3 py-2 font-mono text-xs text-text-primary"
                >
                  {eventLabel(event)}
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}