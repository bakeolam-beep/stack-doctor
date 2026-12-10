import os from 'node:os';

// Provides information about the probe's vantage point. The public IP
// is what matters most (it is the egress address the target sees).
// Fetched once from ipify.org and cached forever — subsequent requests
// return instantly. If the external fetch fails, we fall back to the
// local network interface IP, which is honest but less useful for
// deployed contexts.

const PUBLIC_IP_TIMEOUT_MS = 2000;

let cachedPublicIp: string | null = null;
let publicIpFetchState: 'idle' | 'in-flight' | 'done' | 'failed' = 'idle';

async function fetchPublicIp(): Promise<string | null> {
  if (publicIpFetchState === 'done') return cachedPublicIp;
  if (publicIpFetchState === 'in-flight') return null;
  publicIpFetchState = 'in-flight';

  try {
    const res = await fetch('https://api.ipify.org?format=json', {
      signal: AbortSignal.timeout(PUBLIC_IP_TIMEOUT_MS),
    });
    if (!res.ok) {
      publicIpFetchState = 'failed';
      return null;
    }
    const json = (await res.json()) as { ip: string };
    cachedPublicIp = json.ip;
    publicIpFetchState = 'done';
    return cachedPublicIp;
  } catch {
    publicIpFetchState = 'failed';
    return null;
  }
}

function getLocalIp(): string | null {
  const ifaces = os.networkInterfaces();
  for (const name of Object.keys(ifaces)) {
    for (const addr of ifaces[name] ?? []) {
      if (addr.family === 'IPv4' && !addr.internal) {
        return addr.address;
      }
    }
  }
  return null;
}

function getRegion(): string {
  return (
    process.env.AWS_REGION ||
    process.env.FLY_REGION ||
    process.env.RAILWAY_REGION ||
    process.env.VERCEL_REGION ||
    'local'
  );
}

export type ProbeInfo = {
  publicIp: string | null;
  localIp: string | null;
  region: string;
  uptimeSeconds: number;
  version: string;
};

export async function getProbeInfo(): Promise<ProbeInfo> {
  const publicIp = await fetchPublicIp();
  return {
    publicIp,
    localIp: getLocalIp(),
    region: getRegion(),
    uptimeSeconds: Math.round(process.uptime()),
    version: '0.1.0',
  };
}
