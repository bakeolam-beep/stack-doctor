import { useEffect, useState } from 'react';

// Displays latency in mono with tabular-nums for column alignment.
// On first mount (i.e., when a result arrives), counts up from 0 to
// the target value over 400ms using --duration-latency-tick. This is
// the doc's specified micro-interaction (§ "Motion" § "Durations").
//
// For pending state (latencyMs is null), renders a neutral placeholder
// so the card does not jump when the value lands.

export function LatencyDisplay({ latencyMs }: { latencyMs: number | null }) {
  const [displayed, setDisplayed] = useState(latencyMs ?? 0);

  useEffect(() => {
    if (latencyMs === null) {
      setDisplayed(0);
      return;
    }
    if (latencyMs === 0) {
      setDisplayed(0);
      return;
    }
    const start = performance.now();
    const duration = 400;
    let raf = 0;
    const tick = (now: number) => {
      const elapsed = now - start;
      const progress = Math.min(elapsed / duration, 1);
      setDisplayed(Math.round(latencyMs * progress));
      if (progress < 1) {
        raf = requestAnimationFrame(tick);
      }
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [latencyMs]);

  if (latencyMs === null) {
    return (
      <span className="font-mono text-xs text-text-tertiary tabular-nums">
        —
      </span>
    );
  }
  return (
    <span className="font-mono text-xs text-text-secondary tabular-nums">
      {displayed}ms
    </span>
  );
}