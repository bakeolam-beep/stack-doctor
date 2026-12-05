/**
 * Proof-of-life for the design system. This file is temporary —
 * Phase 16 replaces it with the actual app shell and flow.
 *
 * Purpose here is to visually confirm that Tailwind v4 is wired,
 * the design tokens resolve, and both fonts loaded correctly. If
 * this renders with the correct dark background, primary text
 * color, both fonts, and the three status colors, Phase 14 is done.
 */

export default function App() {
  return (
    <div className="min-h-screen bg-bg-base text-text-primary flex flex-col items-center justify-center gap-8 p-8">
      <div className="flex flex-col items-center gap-2">
        <h1 className="text-5xl font-sans tracking-tight">Stack Doctor</h1>
        <p className="text-text-secondary text-base">
          Design system proof-of-life — Phase 14
        </p>
      </div>

      <div className="flex items-center gap-3">
        <span className="w-2 h-2 rounded-full bg-status-pass" />
        <span className="font-mono text-sm text-text-secondary">pass</span>
        <span className="w-2 h-2 rounded-full bg-status-warn ml-4" />
        <span className="font-mono text-sm text-text-secondary">warn</span>
        <span className="w-2 h-2 rounded-full bg-status-fail ml-4" />
        <span className="font-mono text-sm text-text-secondary">fail</span>
      </div>

      <div className="flex flex-col items-center gap-1">
        <span className="font-mono text-xs text-text-tertiary">
          Geist Mono Variable · #5c6577
        </span>
        <span className="font-mono text-sm text-accent">
          https://api.example.com
        </span>
      </div>

      <div className="bg-bg-elevated border border-border-subtle rounded-lg px-6 py-4 flex items-center gap-3">
        <div className="flex flex-col gap-0.5">
          <span className="font-mono text-xs text-text-secondary">DNS</span>
          <span className="font-mono text-sm text-text-primary">consensus · 1219ms</span>
        </div>
        <span className="w-2 h-2 rounded-full bg-status-pass" />
      </div>

      <div className="text-xs text-text-tertiary font-mono">
        If this page looks correct — dark bg, muted text, colored dots, mono data —
        Tailwind v4 + design tokens are wired. Delete this file in Phase 16.
      </div>
    </div>
  );
}