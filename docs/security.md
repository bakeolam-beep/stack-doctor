# Stack Doctor — Security Model

> How the tool handles user-supplied credentials, what it never logs, and
> what an attacker could and could not do with access to the code.

---

## Threat Model

The tool accepts user-supplied URLs and (in Sprint 2.75+) user-supplied
HTTP request headers. The security concern is **not** that URLs are
dangerous — a URL is a URL. The concern is that users will paste API
keys, OAuth tokens, session cookies, or basic-auth passwords into the
headers field to diagnose auth-protected endpoints. Those credentials
must not leak.

Threats considered:

1. **Credential leak via server logs.** If the backend logs request
   headers (which it does not, but might in a future debug mode), those
   logs must not contain secrets.
2. **Credential leak via SSE events.** The SSE stream is consumed by
   the browser and may be visible in DevTools. It must not contain
   request headers.
3. **Credential leak via database persistence.** The SQLite database
   stores check metadata and probe results. Request headers are never
   persisted there.
4. **Credential leak via error messages.** A 500 error or an unexpected
   exception might echo the request body. Redaction must apply before
   any error is emitted.
5. **SSRF via custom headers.** A user supplying `Host: internal.example`
   could redirect the probe to an internal host. Blocked (see below).
6. **Header injection via CRLF.** A user supplying a header value with
   embedded newlines could split the request into multiple requests.
   Blocked (see below).

---

## What Is Accepted

Users can supply any request header except the blocklist below. Typical
use cases:

- `Authorization: Bearer <token>` — for OAuth/JWT-protected endpoints
- `Authorization: Basic <base64>` — for basic-auth endpoints
- `X-API-Key: <key>` — for API-key-protected endpoints
- `Cookie: session=<value>` — for session-based endpoints
- `User-Agent: <custom>` — for testing WAF behavior

---

## What Is Blocked

The following headers are **rejected** at the API boundary with HTTP 400:

| Header | Reason |
|---|---|
| `Host` | Overrides the request target, breaks the probe's URL |
| `Content-Length` | Desyncs framing (we send no body) |
| `Transfer-Encoding` | Desyncs framing (we send no body) |
| `Connection` | Hop-by-hop (RFC 7230 § 6.1) |
| `Keep-Alive` | Hop-by-hop |
| `Proxy-Authenticate` / `Proxy-Authorization-Request` | Hop-by-hop |
| `TE` | Hop-by-hop |
| `Trailer` | Hop-by-hop |
| `Upgrade` | Hop-by-hop |

Additional constraints:

- Header name length ≤ 64 chars
- Header value length ≤ 4096 chars
- Header count ≤ 30 per request
- No CR or LF characters in any value (prevents header injection)

---

## What Is Redacted in Logs

If any code path logs, debug-prints, or emits request headers (currently
none do — but the redaction helper exists so this cannot regress), the
following patterns are automatically replaced with `<REDACTED>`:

- `Authorization`, `Proxy-Authorization`
- `Cookie`, `Set-Cookie`
- `WWW-Authenticate`
- Any header whose name matches `/(token|key|secret|password|passwd|auth|credential|session)/i`

See `server/src/security/redact.ts`. The `redactHeaders()` helper must be
called before any output that could leak a value.

---

## What Is Never Persisted

Request headers are **never** written to:

- The SQLite database (`checks` or `check_results` tables)
- The SSE event stream
- Console output
- Any file on disk

They exist only in memory, only for the duration of the HTTP probe call,
and are discarded after the fetch completes.

Response headers (what the server sent back) **are** persisted — these
are diagnostic data, and while they could theoretically contain secrets
in a misconfigured server's response, that is the server's data, not the
user's credentials. If we ever needed to redact response headers, we
would extend `redact.ts` and apply it in `http.ts` before persistence.

---

## What an Attacker Could Do With Code Access

If you run Stack Doctor on an untrusted deployment:

- They could point it at internal URLs (SSRF) — the tool does not
  distinguish public from private targets. Deploy it inside a network
  boundary if you care about internal reachability.
- They could use it as a port scanner — it probes arbitrary targets on
  arbitrary ports. Rate limiting (Sprint 2.75, Task 20.4) mitigates this
  for public deployments.
- They could exhaust server resources with many concurrent checks.
  Rate limiting mitigates this too.

They could **not**:
- Read your credentials from prior checks (never persisted)
- Recover them from logs (redaction + no header logging)
- Bypass the blocklist (enforced at API boundary)
- Inject CRLF (rejected at validation)

---

## What Deployment Operators Should Do

For a production deployment:

1. **Enable rate limiting** (Sprint 2.75, Task 20.4)
2. **Run behind a reverse proxy** (nginx, Caddy) with request size limits
3. **Do not enable verbose request-body logging** in the proxy — bodies
   may contain credentials in transit
4. **Monitor for SSRF patterns** — repeated checks against internal IP
   ranges or localhost may indicate abuse
5. **Consider SSRF hardening** for multi-tenant deployments — allowlist
   private IP ranges, or require authentication for private-target checks

---

## Future Work

Sprint 4 will add an encrypted credential vault for repeat auth-protected
checks (so users do not paste the same API key every time). That work
will extend this document with the vault's encryption model, key
management, and rotation policy.

*Last updated: Sprint 2.75, before auth headers shipped. This document
is the security contract. Any code path that logs, persists, or transmits
request headers must justify itself against this document.*
