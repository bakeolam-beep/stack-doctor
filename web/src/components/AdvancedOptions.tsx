import { useState } from 'react';
import type { FormEvent } from 'react';

// Optional custom request headers input. Collapsed by default.
// Values are password-masked with per-row reveal toggles. The security
// notice is not decorative — it is the honest statement of what happens
// to the credentials users paste here.

export type HeaderRow = {
  id: string;
  name: string;
  value: string;
};

function newRow(): HeaderRow {
  return {
    id: `row-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    name: '',
    value: '',
  };
}

// Convert rows to Record<string, string>, dropping empty names/values.
export function rowsToHeaders(rows: HeaderRow[]): Record<string, string> {
  const result: Record<string, string> = {};
  for (const row of rows) {
    const name = row.name.trim();
    if (name.length === 0) continue;
    result[name] = row.value;
  }
  return result;
}

export function AdvancedOptions({
  rows,
  onChange,
  expanded,
  onToggleExpanded,
  disabled,
}: {
  rows: HeaderRow[];
  onChange: (rows: HeaderRow[]) => void;
  expanded: boolean;
  onToggleExpanded: () => void;
  disabled: boolean;
}) {
  const [revealed, setRevealed] = useState<Set<string>>(new Set());

  const nonEmptyCount = rows.filter((r) => r.name.trim().length > 0).length;

  const updateRow = (id: string, patch: Partial<HeaderRow>) => {
    onChange(rows.map((r) => (r.id === id ? { ...r, ...patch } : r)));
  };

  const removeRow = (id: string) => {
    onChange(rows.filter((r) => r.id !== id));
    setRevealed((prev) => {
      const next = new Set(prev);
      next.delete(id);
      return next;
    });
  };

  const addRow = () => {
    onChange([...rows, newRow()]);
  };

  const toggleReveal = (id: string) => {
    setRevealed((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
  };

  return (
    <div className="max-w-2xl mx-auto mt-4">
      <button
        type="button"
        onClick={onToggleExpanded}
        disabled={disabled}
        className="flex items-center gap-2 font-mono text-xs text-text-tertiary hover:text-text-secondary transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
        aria-expanded={expanded}
      >
        <span>Advanced options</span>
        {nonEmptyCount > 0 && (
          <span className="text-[10px] bg-bg-hover text-text-secondary px-1.5 py-0.5 rounded">
            {nonEmptyCount} custom header{nonEmptyCount > 1 ? 's' : ''}
          </span>
        )}
        <svg
          width="10"
          height="10"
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
        <form
          onSubmit={handleSubmit}
          className="mt-3 bg-bg-elevated border border-border-subtle rounded-md p-4 space-y-3"
        >
          <div className="space-y-2">
            {rows.length === 0 && (
              <p className="font-mono text-xs text-text-tertiary">
                No custom headers. Click Add header below.
              </p>
            )}
            {rows.map((row) => {
              const isRevealed = revealed.has(row.id);
              return (
                <div key={row.id} className="flex gap-2 items-center">
                  <input
                    type="text"
                    value={row.name}
                    onChange={(e) => updateRow(row.id, { name: e.target.value })}
                    disabled={disabled}
                    placeholder="Header-Name"
                    className="w-48 bg-bg-base border border-border-subtle rounded px-2 py-1 font-mono text-xs text-text-primary placeholder:text-text-tertiary focus:outline-1 focus:outline-accent focus:outline-offset-1 disabled:opacity-60"
                  />
                  <div className="flex-1 relative">
                    <input
                      type={isRevealed ? 'text' : 'password'}
                      value={row.value}
                      onChange={(e) =>
                        updateRow(row.id, { value: e.target.value })
                      }
                      disabled={disabled}
                      placeholder="value"
                      className="w-full bg-bg-base border border-border-subtle rounded px-2 py-1 pr-8 font-mono text-xs text-text-primary placeholder:text-text-tertiary focus:outline-1 focus:outline-accent focus:outline-offset-1 disabled:opacity-60"
                    />
                    <button
                      type="button"
                      onClick={() => toggleReveal(row.id)}
                      disabled={disabled}
                      className="absolute right-1 top-1/2 -translate-y-1/2 text-text-tertiary hover:text-text-secondary text-[10px] px-1.5 py-0.5 disabled:opacity-40"
                      aria-label={isRevealed ? 'Hide value' : 'Show value'}
                    >
                      {isRevealed ? 'hide' : 'show'}
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={() => removeRow(row.id)}
                    disabled={disabled}
                    className="font-mono text-xs text-text-tertiary hover:text-status-fail px-2 disabled:opacity-40"
                    aria-label="Remove header"
                  >
                    ×
                  </button>
                </div>
              );
            })}
          </div>

          <button
            type="button"
            onClick={addRow}
            disabled={disabled}
            className="font-mono text-xs text-accent hover:text-text-primary disabled:opacity-40"
          >
            + Add header
          </button>

          <p className="pt-2 border-t border-border-subtle font-mono text-[10px] text-text-tertiary leading-relaxed">
            Credentials are sent to the target for the probe run only. Not
            stored on Stack Doctor's servers, not logged, not included in
            results or the stream.
          </p>
        </form>
      )}
    </div>
  );
}
