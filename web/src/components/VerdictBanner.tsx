import { useState } from 'react';
import type { Verdict } from '@/types/events';

// Choreographs the "hero moment" reveal per docs/frontend-design.md.
// The banner reveals when the verdict event arrives. Metadata line
// (Phase 19.4) turns this from a status pill into a diagnostic seal:
// shows modules completed, total duration, and the probe timestamp.

const VERDICT_CONFIG: Record<
  Verdict,
  { label: string; colorVar: string; glowVar: string }
> = {
  healthy: {
    label: 'HEALTHY',
    colorVar: 'var(--color-verdict-healthy)',
    glowVar: 'rgba(74, 222, 128, 0.15)',
  },
  config_issue: {
    label: 'CONFIG ISSUE',
    colorVar: 'var(--color-verdict-config)',
    glowVar: 'rgba(251, 191, 36, 0.15)',
  },
  upstream_outage: {
    label: 'UPSTREAM OUTAGE',
    colorVar: 'var(--color-verdict-upstream)',
    glowVar: 'rgba(248, 113, 113, 0.15)',
  },
  unknown: {
    label: 'UNKNOWN',
    colorVar: 'var(--color-verdict-unknown)',
    glowVar: 'rgba(139, 147, 167, 0.15)',
  },
};

function formatDuration(ms: number | null | undefined): string | null {
  if (ms === null || ms === undefined) return null;
  if (ms < 1000) return `${ms}ms`;
  return `${(ms / 1000).toFixed(1)}s`;
}

function formatTime(timestamp: number | null | undefined): string | null {
  if (timestamp === null || timestamp === undefined) return null;
  try {
    return `${new Date(timestamp).toISOString().slice(11, 19)} UTC`;
  } catch {
    return null;
  }
}

export function VerdictBanner({
  verdict,
  confidence,
  evidence,
  hypotheses,
  moduleCount,
  durationMs,
  runAt,
}: {
  verdict: Verdict;
  confidence: number;
  evidence: string[];
  hypotheses: string[];
  moduleCount?: number;
  durationMs?: number | null;
  runAt?: number | null;
}) {
  const [expanded, setExpanded] = useState(false);
  const config = VERDICT_CONFIG[verdict];

  const filledSegments = Math.round(confidence * 5);

  const durationText = formatDuration(durationMs);
  const timeText = formatTime(runAt);

  return (
    <div
      className="relative overflow-hidden rounded-xl border border-border-subtle bg-bg-elevated px-6 py-5 flex flex-col gap-4"
      style={{
        animation: 'verdict-reveal 480ms var(--ease-arrival) 200ms both',
      }}
    >
      <div
        className="absolute inset-0 pointer-events-none opacity-50"
        style={{
          background: `linear-gradient(90deg, transparent 0%, ${config.glowVar} 50%, transparent 100%)`,
          backgroundSize: '200% 100%',
          animation: 'gradient-sweep 800ms ease-out 400ms both',
        }}
      />

      <div className="relative z-10 flex items-center justify-between gap-4">
        <div className="flex items-baseline gap-3">
          <h2
            className="font-sans text-2xl tracking-wide font-medium"
            style={{ color: config.colorVar }}
          >
            {config.label}
          </h2>
          <span className="font-mono text-xs text-text-secondary">
            confidence {(confidence * 100).toFixed(0)}%
          </span>
        </div>

        <div className="flex items-center gap-1">
          {[0, 1, 2, 3, 4].map((i) => (
            <div
              key={i}
              className="w-6 h-2 rounded-sm"
              style={{
                backgroundColor:
                  i < filledSegments ? config.colorVar : 'var(--color-bg-hover)',
                transition: `background-color 800ms var(--ease-arrival) ${500 + i * 100}ms`,
              }}
            />
          ))}
        </div>
      </div>

      {(moduleCount !== undefined || durationText || timeText) && (
        <div className="relative z-10 flex flex-wrap items-center gap-x-3 gap-y-1 font-mono text-[10px] text-text-tertiary">
          {moduleCount !== undefined && (
            <span>{moduleCount} modules</span>
          )}
          {moduleCount !== undefined && (durationText || timeText) && (
            <span aria-hidden="true">·</span>
          )}
          {durationText && <span>{durationText} total</span>}
          {durationText && timeText && <span aria-hidden="true">·</span>}
          {timeText && <span>ran at {timeText}</span>}
        </div>
      )}

      {evidence.length > 0 && (
        <div
          className="relative z-10 flex flex-col gap-2"
          style={{ animation: 'fade-in 240ms ease-out 1000ms both' }}
        >
          <button
            type="button"
            onClick={() => setExpanded((v) => !v)}
            className="text-sm font-sans text-text-secondary hover:text-text-primary transition-colors text-left w-fit flex items-center gap-1"
          >
            <span>{expanded ? 'Hide evidence' : 'Show evidence'}</span>
            <svg
              width="12"
              height="12"
              viewBox="0 0 12 12"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.5"
              strokeLinecap="round"
              strokeLinejoin="round"
              style={{
                transitionProperty: 'transform',
                transitionDuration: 'var(--duration-hover)',
                transform: expanded ? 'rotate(180deg)' : 'rotate(0deg)',
              }}
            >
              <path d="M3 4.5L6 7.5L9 4.5" />
            </svg>
          </button>

          {expanded && (
            <ul className="mt-1 flex flex-col gap-2">
              {evidence.map((item, i) => (
                <li key={i} className="flex gap-2 items-start">
                  <span className="shrink-0 mt-0.5">
                    {hypotheses[i] && (
                      <span className="inline-block bg-bg-hover text-text-secondary font-mono text-[10px] px-1.5 py-0.5 rounded">
                        {hypotheses[i]}
                      </span>
                    )}
                  </span>
                  <span className="font-sans text-sm text-text-primary">
                    {item}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
