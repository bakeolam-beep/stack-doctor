import { useEffect, useState } from 'react';

export type ProbeInfo = {
  publicIp: string | null;
  localIp: string | null;
  region: string;
  uptimeSeconds: number;
  version: string;
};

// Fetches the probe origin once on mount. Result is cacheable for the
// session — probe IP and region do not change during a browser session.
// A single fetch is intentional; no polling, no retry loop.

export function useProbeInfo(): ProbeInfo | null {
  const [info, setInfo] = useState<ProbeInfo | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetch('/api/probe-info')
      .then((res) => (res.ok ? res.json() : null))
      .then((data: ProbeInfo | null) => {
        if (!cancelled) setInfo(data);
      })
      .catch(() => {
        // Silent — probe-info is ambient chrome, not a critical path.
      });
    return () => {
      cancelled = true;
    };
  }, []);

  return info;
}
