import type {
  HttpCheckResult,
  HttpHypothesis,
  HttpPayload,
  RedirectHop,
} from './http-types.js';

// Re-export types so existing imports from './http.js' continue to work.
export type {
  HttpHypothesis,
  RedirectHop,
  HttpPayload,
  HttpCheckResult,
} from './http-types.js';

// Source: docs/diagnostics-design.md § "HTTP Layer" — "5 redirects max —
// curl and browsers cap at 5 by default (RFC 7231 §6.4)."
const MAX_REDIRECTS = 5;

// Source: docs/diagnostics-design.md § "HTTP Layer" — "8s total timeout —
// 4× TTFB poor threshold, allows full TLS + body."
const TIMEOUT_MS = 8000;

// Source: docs/diagnostics-design.md § "HTTP Layer" — "TTFB <500ms — good
// per Web Vitals 2024. Above 3000ms is poor." We warn at the poor threshold.
const TTFB_WARN_MS = 3000;

const USER_AGENT = 'stack-doctor/0.1';

export async function runHttpCheck(
  url: string,
  requestHeaders: Record<string, string> = {}
): Promise<HttpCheckResult> {
  const started = Date.now();
  const redirectChain: RedirectHop[] = [];

  let currentUrl = url;
  let firstResponseAt: number | null = null;

  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    let response: Response;
    try {
      response = await fetch(currentUrl, {
        redirect: 'manual',
        signal: AbortSignal.timeout(TIMEOUT_MS),
        headers: { 'user-agent': USER_AGENT, ...requestHeaders },
      });
    } catch (err) {
      return buildFailure({
        started,
        finalUrl: currentUrl,
        redirectChain,
        error: err instanceof Error ? err.message : String(err),
      });
    }

    // Record TTFB on the first response received — that is the meaningful
    // "time to first byte" from the client's perspective (before any
    // redirects).
    if (firstResponseAt === null) {
      firstResponseAt = Date.now();
    }

    const location = response.headers.get('location') ?? undefined;
    redirectChain.push({
      url: currentUrl,
      status: response.status,
      ...(location ? { location } : {}),
    });

    // Redirect? Follow.
    if (response.status >= 300 && response.status < 400 && location) {
      if (hop === MAX_REDIRECTS) {
        return buildFailure({
          started,
          finalUrl: currentUrl,
          redirectChain,
          error: 'too_many_redirects',
          hypothesis: 'H_HTTP_REDIRECT_LOOP',
        });
      }
      try {
        currentUrl = new URL(location, currentUrl).toString();
      } catch {
        return buildFailure({
          started,
          finalUrl: currentUrl,
          redirectChain,
          error: `invalid redirect location: ${location}`,
        });
      }
      continue;
    }

    // Non-redirect: final response.
    const headers: Record<string, string> = {};
    response.headers.forEach((value, key) => {
      headers[key.toLowerCase()] = value;
    });

    let bodySize = 0;
    try {
      const buf = await response.arrayBuffer();
      bodySize = buf.byteLength;
    } catch {
      bodySize = 0;
    }

    const fullMs = Date.now() - started;
    const ttfbMs = firstResponseAt !== null ? firstResponseAt - started : null;

    const hypotheses: HttpHypothesis[] = [];
    let status: 'pass' | 'fail' | 'warn';

    if (response.status >= 500 && response.status < 600) {
      status = 'fail';
      hypotheses.push('H_HTTP_5XX');
    } else if (response.status === 401 || response.status === 403) {
      status = 'fail';
      hypotheses.push('H_HTTP_4XX_AUTH');
    } else if (response.status === 404) {
      status = 'fail';
      hypotheses.push('H_HTTP_4XX_NOTFOUND');
    } else if (response.status >= 400) {
      // Other 4xx — treat as fail but no specific hypothesis fired.
      status = 'fail';
    } else if (response.status >= 200 && response.status < 300) {
      if (ttfbMs !== null && ttfbMs > TTFB_WARN_MS) {
        status = 'warn';
        hypotheses.push('H_HTTP_TTFB_HIGH');
      } else {
        status = 'pass';
      }
    } else if (response.status >= 300 && response.status < 400) {
      // 3xx without a Location header — server is broken but not a loop.
      status = 'fail';
    } else {
      status = 'fail';
    }

    const payload: HttpPayload = {
      finalUrl: currentUrl,
      finalStatus: response.status,
      redirectChain,
      headers,
      bodySize,
      ttfbMs,
      fullMs,
      serverHeader: headers['server'] ?? null,
      contentType: headers['content-type'] ?? null,
      hypotheses,
    };

    return {
      status,
      latencyMs: fullMs,
      payload,
    };
  }

  // Unreachable — the loop always returns above. Safety net for TypeScript.
  return buildFailure({
    started,
    finalUrl: currentUrl,
    redirectChain,
    error: 'unreachable',
  });
}

function buildFailure(input: {
  started: number;
  finalUrl: string;
  redirectChain: RedirectHop[];
  error: string;
  hypothesis?: HttpHypothesis;
}): HttpCheckResult {
  const hypotheses: HttpHypothesis[] = input.hypothesis ? [input.hypothesis] : [];
  const latencyMs = Date.now() - input.started;
  const payload: HttpPayload = {
    finalUrl: input.finalUrl,
    finalStatus: 0,
    redirectChain: input.redirectChain,
    headers: {},
    bodySize: 0,
    ttfbMs: null,
    fullMs: latencyMs,
    serverHeader: null,
    contentType: null,
    hypotheses,
    error: input.error,
  };
  return {
    status: 'fail',
    latencyMs,
    payload,
  };
}
