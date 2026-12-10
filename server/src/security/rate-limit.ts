import type { Request, Response, NextFunction } from 'express';

// Lightweight in-memory rate limiter. We use a simple Map to track
// timestamps per IP. This is sufficient for a single-instance deployment
// (Sprint 2.75). For multi-instance deployments (Sprint 3+), this must
// be replaced with a distributed cache (e.g., Redis).
//
// Policy: Window of 60 seconds, max 10 requests per IP.

type RateLimitEntry = {
  timestamps: number[];
};

const store = new Map<string, RateLimitEntry>();
const WINDOW_MS = 60 * 1000; // 1 minute
const MAX_REQUESTS = 10;

// Cleanup interval to prevent memory leaks from abandoned IPs.
// Runs every 5 minutes, deletes IPs with no activity in the last 2 windows.
setInterval(() => {
  const now = Date.now();
  for (const [ip, entry] of store.entries()) {
    if (entry.timestamps.length === 0 || now - entry.timestamps[entry.timestamps.length - 1]! > WINDOW_MS * 2) {
      store.delete(ip);
    }
  }
}, 5 * 60 * 1000).unref(); // .unref() allows Node to exit if this is the only active timer

export function rateLimit(req: Request, res: Response, next: NextFunction): void {
  const ip = req.ip ?? 'unknown';
  const now = Date.now();

  let entry = store.get(ip);
  if (!entry) {
    entry = { timestamps: [] };
    store.set(ip, entry);
  }

  // Filter out timestamps older than the window
  entry.timestamps = entry.timestamps.filter((ts) => now - ts < WINDOW_MS);

  if (entry.timestamps.length >= MAX_REQUESTS) {
    // Calculate how long until the oldest request falls out of the window
    const oldestTs = entry.timestamps[0]!;
    const retryAfterSeconds = Math.ceil((WINDOW_MS - (now - oldestTs)) / 1000);

    res.setHeader('Retry-After', retryAfterSeconds.toString());
    res.status(429).json({
      error: 'Too Many Requests',
      detail: `Limit of ${MAX_REQUESTS} checks per minute exceeded. Try again in ${retryAfterSeconds} seconds.`,
    });
    return;
  }

  // Record this request
  entry.timestamps.push(now);
  next();
}
