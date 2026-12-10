// Header redaction utilities. The rule: NEVER emit a value for a header
// that might contain credentials, regardless of where it is being emitted
// (logs, error messages, debug dumps, future telemetry). If a header is
// sensitive, we replace its value with '<REDACTED>' — the header name is
// preserved because the fact that Authorization was sent is diagnostic
// (it tells you the request was authenticated), but the value is not.

const SENSITIVE_HEADER_PATTERNS = [
  /^authorization$/i,
  /^proxy-authorization$/i,
  /^cookie$/i,
  /^set-cookie$/i,
  /^www-authenticate$/i,  // present on response, but redact if somehow passed through
  /(token|key|secret|password|passwd|auth|credential|session)/i,
];

export function isSensitiveHeader(name: string): boolean {
  return SENSITIVE_HEADER_PATTERNS.some((pattern) => pattern.test(name));
}

/**
 * Returns a copy of the header map with values of sensitive headers
 * replaced by '<REDACTED>'. Non-sensitive headers pass through unchanged.
 * Use this before any logging, error emission, or debug output that
 * might include header values.
 */
export function redactHeaders(
  headers: Record<string, string>
): Record<string, string> {
  const result: Record<string, string> = {};
  for (const [name, value] of Object.entries(headers)) {
    result[name] = isSensitiveHeader(name) ? '<REDACTED>' : value;
  }
  return result;
}
