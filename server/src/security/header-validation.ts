// Validation for user-supplied request headers. Two rules:
// 1. Block hop-by-hop and framing headers — forwarding them breaks the
//    request (Host overrides the target, Content-Length desyncs framing)
// 2. Enforce sane size limits — no header name longer than 64 chars,
//    no value longer than 4096 chars, no more than 30 headers total
//
// The blocklist is derived from RFC 7230 § 6.1 (hop-by-hop headers) plus
// the framing headers that must match the actual request body.

const BLOCKED_HEADERS = new Set([
  'host',
  'content-length',
  'transfer-encoding',
  'connection',
  'keep-alive',
  'proxy-authenticate',
  'proxy-authorization-request',
  'te',
  'trailer',
  'upgrade',
]);

const MAX_HEADER_NAME_LENGTH = 64;
const MAX_HEADER_VALUE_LENGTH = 4096;
const MAX_HEADER_COUNT = 30;

export type HeaderValidationResult =
  | { ok: true; headers: Record<string, string> }
  | { ok: false; reason: string };

export function validateRequestHeaders(
  input: unknown
): HeaderValidationResult {
  if (input === undefined || input === null) {
    return { ok: true, headers: {} };
  }
  if (typeof input !== 'object' || Array.isArray(input)) {
    return { ok: false, reason: 'headers must be an object' };
  }

  const entries = Object.entries(input as Record<string, unknown>);
  if (entries.length > MAX_HEADER_COUNT) {
    return {
      ok: false,
      reason: `at most ${MAX_HEADER_COUNT} headers allowed, got ${entries.length}`,
    };
  }

  const out: Record<string, string> = {};
  for (const [name, rawValue] of entries) {
    if (typeof name !== 'string' || name.length === 0) {
      return { ok: false, reason: 'header names must be non-empty strings' };
    }
    if (name.length > MAX_HEADER_NAME_LENGTH) {
      return {
        ok: false,
        reason: `header name too long: ${name.length} > ${MAX_HEADER_NAME_LENGTH}`,
      };
    }
    if (typeof rawValue !== 'string') {
      return { ok: false, reason: `header "${name}" value must be a string` };
    }
    if (rawValue.length > MAX_HEADER_VALUE_LENGTH) {
      return {
        ok: false,
        reason: `header "${name}" value too long`,
      };
    }
    const lowerName = name.toLowerCase();
    if (BLOCKED_HEADERS.has(lowerName)) {
      return {
        ok: false,
        reason: `header "${name}" is blocked (hop-by-hop or framing header)`,
      };
    }
    // Reject CR/LF in header values — prevents header injection
    if (/[\r\n]/.test(rawValue)) {
      return {
        ok: false,
        reason: `header "${name}" value contains forbidden newline`,
      };
    }
    out[lowerName] = rawValue;
  }
  return { ok: true, headers: out };
}
