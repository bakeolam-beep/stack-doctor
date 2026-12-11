# Stack Doctor — Diagnostics Design

> Every signal captured, why it matters, and how it feeds the verdict engine.
> If a probe captures a field that does not appear in this document, either the
> probe is wrong or this document is incomplete. One of the two must change.

---

## Diagnostic Philosophy

Stack Doctor answers one question: **"Is this failure on my side (config) or
on theirs (upstream)?"** Every signal we capture must inform that question.
Signals that are diagnostically neutral (e.g., the response body content of a
200 OK) are not captured.

Three principles govern the design:

1. **Each signal has a hypothesis.** No metric is captured unless we can write
   down (a) what it measures, (b) what its value tells us, (c) what the normal
   range is, (d) what deviations mean diagnostically.
2. **Every threshold is cited.** Numeric thresholds trace to an RFC, an
   industry standard, a provider's published SLA, or are explicitly labeled
   "heuristic, unvalidated" with a note on how to validate.
3. **The verdict is auditable.** Every `verdict` event carries a `evidence:
   string[]` array. Each evidence string cites a signal from this document.

---

## Verdict Classes

| Verdict | Meaning | Confidence meaning |
| --- | --- | --- |
| `config_issue` | Failure is attributable to the target's own configuration, certificate, DNS records, or application logic | Fraction of independent signals pointing to config |
| `upstream_outage` | Failure is attributable to a third-party provider (CDN, DNS host, upstream API, origin server) | Fraction of independent signals pointing to upstream |
| `healthy` | All probes passed; no diagnostic flags | Fraction of probes that passed |
| `unknown` | Signals are contradictory, insufficient, or the tool cannot disambiguate | 0 by definition — we do not claim confidence in uncertainty |

**Confidence is never inflated.** If two signals disagree, confidence drops
rather than being averaged into a false middle. A `0.5 config_issue` verdict
means "50% of the independent signals point to config, 50% point to upstream" —
which is a signal to the developer that the tool cannot help them, not a signal
to look at the config.

---

## DNS Layer

### Signals captured

| Signal | Normal | Diagnostic meaning | Verdict class |
| --- | --- | --- | --- |
| **Per-resolver success/failure** | All 3 public resolvers (Google 8.8.8.8, Cloudflare 1.1.1.1, Quad9 9.9.9.9) succeed | Any resolver fails → propagation or resolver-specific issue | depends on failure type |
| **Per-resolver response code** | `NOERROR` (0) on all | `NXDOMAIN` (3) → domain doesn't exist or typo; `SERVFAIL` (2) → resolver failure or malformed record; `TIMEOUT` → resolver unreachable | `NXDOMAIN` → config (typo) or domain-unregistered; `SERVFAIL` → upstream (resolver) or config (malformed); `TIMEOUT` → upstream (resolver) or network |
| **Cross-resolver consensus** | All 3 resolvers return identical A-record sets | Disagreement → propagation in progress (recent DNS change) or partial resolver failure | config (recent change) or upstream (resolver failure) |
| **A record set size** | ≥1 record, typically 1–4 | 1 record → single point of failure (informational); 0 records with NOERROR → intentional NODATA (rare) | config concern (single point) |
| **TTL (minimum across records)** | 300–3600s typical | <60s → active failover/blue-green deploy (change in progress); >86400s → stale, slow rollout | informational, not verdict-driving |
| **CNAME chain depth** | 0–2 hops | ≥3 hops → configuration smell (unnecessary indirection) | mild config concern |
| **Per-resolver latency** | p50 <100ms, p95 <500ms | >2000ms → resolver slow (upstream) or network path degraded | upstream (resolver) |
| **IPv6 (AAAA) presence** | present OR intentionally absent | absent with A present → IPv4-only (fine) OR IPv6 misconfig (if domain claims IPv6 support) | config concern if domain claims IPv6 |

### Thresholds and sources

- **3 resolvers** — industry standard for triangulation. Source: RIPE Atlas
  methodology, DNS-OARC recommendations.
- **Resolver set (Google, Cloudflare, AdGuard Unfiltered)** — globally
  distributed, no single provider bias. Source: APNIC/Cloudflare/AdGuard
  public resolvers. **Transport update (Sprint 1, post-implementation):**
  queries use JSON DoH over HTTPS (`dns.google/resolve`,
  `cloudflare-dns.com/dns-query`, `unfiltered.adguard-dns.com/resolve`)
  instead of raw UDP 53. Rationale: many networks — mobile hotspots,
  corporate firewalls, certain ISPs — silently filter UDP 53 to public
  resolvers while permitting HTTPS. DoH preserves the three-provider
  triangulation intent while making the tool usable on restrictive
  networks, and matches the default DNS behavior of modern browsers
  (Chrome, Firefox, Safari, Edge). Quad9 was evaluated as a third
  provider but only serves RFC 8484 binary format over HTTP/2, which
  would add ~150 lines of transport code for no diagnostic gain.
  AdGuard Unfiltered is used instead because it serves JSON DoH like
  the others and performs no ad/tracker filtering — critical for
  diagnostic accuracy.
- **Timeout 5000ms per resolver** — 10× p95 Cloudflare 1.1.1.1 latency (see
  Cloudflare Radar). Above 5s the resolver is meaningfully unreachable.
- **TTL thresholds (60s, 86400s)** — heuristic based on typical blue-green
  patterns and RFC 8767 (Serving Stale Data) discussion of multi-hour TTLs.

### Hypotheses the DNS probe feeds

- **H_DNS_NXDOMAIN:** All resolvers return NXDOMAIN → domain is not registered
  or typo in the target URL → **config_issue** (the user controls the URL).
- **H_DNS_DISAGREE:** Resolvers return different A sets → recent DNS change
  propagating → **config_issue with low confidence** (recent change was likely
  intentional, may resolve in minutes).
- **H_DNS_ALL_FAIL:** All resolvers fail with SERVFAIL or TIMEOUT →
  **upstream_outage** (resolver infrastructure problem) or network-level fault.

---

## HTTP Layer

### Signals captured

| Signal | Normal | Diagnostic meaning | Verdict class |
| --- | --- | --- | --- |
| **Final status code** | 2xx | 5xx → upstream server error; 4xx → client/config error; 3xx → redirect loop (if >5 hops) | 5xx → upstream; 4xx → config; 3xx×6+ → config |
| **Redirect chain length** | 0–2 hops | ≥3 hops → unnecessary redirects; ≥5 hops → likely redirect loop or protocol mismatch (http→https→www loop) | config concern; ≥5 → config_issue |
| **Per-hop redirect status + Location** | 301/302/307/308 | 308 vs 302 matters for method preservation; missing Location → broken redirect | config concern |
| **TTFB (time to first byte)** | <500ms typical | >3000ms → origin slow (upstream) or network (path) | upstream or network |
| **Full response time** | TTFB + body | >> TTFB → large body or slow origin streaming | informational |
| **Server header** | `nginx`, `cloudflare`, `awselb`, `vercel`, `gws` | Identifies which CDN/host is answering. If we expected CDN but see origin's raw `nginx`, config issue. | config concern (routing) |
| **Content-Length vs actual body size** | Equal | Mismatch → truncation (upstream) or misconfigured proxy | upstream (truncation) or config (proxy) |
| **Retry-After header on 503/429** | Absent (or, on 503, value present) | Present on 503 → upstream explicitly acknowledges rate-limit/outage | upstream (explicit) |
| **X-Cache / CF-Cache-Status** | varies | `MISS` vs `HIT` vs `BYPASS` — reveals CDN behavior | informational |
| **Connection header** | `keep-alive` typical | `close` on every request → upstream closing connections aggressively | upstream concern |
| **Response received at all?** | yes | Connection refused / DNS / TLS failure → which layer failed | respective layer |

### Thresholds and sources

- **5 redirects max** — curl and browsers cap at 5 by default (RFC 7231 §6.4).
- **TTFB <500ms** — matches Google's "good" Core Web Vitals TTFB threshold
  (Web Vitals 2024). Above 3000ms TTFB is "poor" per same source.
- **8s total timeout** — 4× TTFB poor threshold, allows full TLS + body.
- **Server header interpretation** — vendor fingerprints from their public
  documentation (nginx default, Cloudflare `server: cloudflare`, AWS ALB
  `server: awselb/2.0`).

### Hypotheses the HTTP probe feeds

- **H_HTTP_5xx:** Final status 5xx → origin server error → **upstream_outage**
  (regardless of who the origin is — if the user did not write the origin code,
  it is upstream).
- **H_HTTP_4xx_AUTH:** 401 or 403 → authentication/authorization failure →
  **config_issue** (the URL is the developer's, and the auth config is theirs).
- **H_HTTP_4xx_NOTFOUND:** 404 → route does not exist → **config_issue** (wrong
  path) — but if the URL is a third-party API path, 404 may indicate a
  deprecated endpoint → **upstream_or_outage** (API changed under us).
- **H_HTTP_REDIRECT_LOOP:** Redirect chain ≥5 hops → **config_issue**
  (http↔https or www↔apex loop).
- **H_HTTP_TTFB_HIGH:** TTFB >3000ms with HTTP 2xx → slow origin →
  **upstream_outage with low confidence** (slow ≠ down, but degraded).

---

## TLS Layer

### Signals captured

| Signal | Normal | Diagnostic meaning | Verdict class |
| --- | --- | --- | --- |
| **Handshake success** | yes | handshake fail → cert/hostname/protocol issue | config |
| **Cert valid_to − now** | >30 days | <0 → expired (config); <7 → urgent; <14 → warning (Let's Encrypt renewal window); <30 → mild warning | config |
| **Cert issuer CN** | Let's Encrypt, DigiCert, Amazon, Google Trust, Cloudflare | self-signed → config (unexpected for public domain); unrecognized CA → could be corporate MITM proxy | config |
| **Hostname match** | SAN contains target hostname | mismatch → config (cert not provisioned for this hostname) | config |
| **Chain depth** | 2 (leaf + intermediate) | 1 → missing intermediate (config); ≥4 → unnecessary cross-signed chain | config concern |
| **Chain validity** | all links valid | broken link → browser failures even if leaf is valid | config |
| **Protocol version** | TLS 1.2 or 1.3 | TLS 1.0/1.1 only → deprecated (RFC 8996) | config |
| **Cipher suite** | modern (AES-GCM, ChaCha20) | RC4, 3DES, CBC-only → deprecated | config |
| **OCSP stapling** | present preferred | absent → mild config concern (performance, not correctness) | informational |
| **SNI required** | yes on shared hosts | SNI not offered → config or upstream (shared host misroute) | config |

### Thresholds and sources

- **14-day cert expiry warning** — Let's Encrypt renewal window is 30 days, so
  14 days means auto-renewal has already failed at least once. Source:
  Let's Encrypt renewal guidelines.
- **7-day urgent** — beyond this, automated renewal has failed twice.
- **30-day mild warning** — for non-Let's-Encrypt issuers where renewal is
  manual.
- **TLS 1.2 minimum** — RFC 8996 (2021) deprecates TLS 1.0 and 1.1 for public
  web. TLS 1.3 preferred (RFC 8446).
- **Chain depth 2** — RFC 5246 recommended minimum (leaf + intermediate).
  Three or more indicates cross-signing (fine, but heavier).

### Hypotheses the TLS probe feeds

- **H_TLS_EXPIRED:** Cert expired → **config_issue** (the developer controls
  renewal).
- **H_TLS_HOSTNAME_MISMATCH:** SAN does not contain hostname → **config_issue**
  (cert provisioned for wrong domain).
- **H_TLS_CHAIN_BROKEN:** Missing intermediate → **config_issue** (server not
  serving full chain).
- **H_TLS_DEPRECATED:** TLS 1.0/1.1 only → **config_issue** (server
  configuration).
- **H_TLS_SELF_SIGNED:** self-signed on public domain → **config_issue**
  (unless the domain is on a private network).
- **H_TLS_HANDSHAKE_FAIL_TLS_VERSION:** handshake failure with no cert detail
  → could be config (server requires client cert) OR upstream (firewall
  stripping SNI). Ambiguous — mark low confidence.

---

## Security Headers Layer

### Signals captured

| Signal | Normal | Diagnostic meaning | Verdict class |
| --- | --- | --- | --- |
| **HSTS presence** | present on HTTPS sites | absent → mild config concern (no forced HTTPS); present with max-age <6 months → mild concern; preload-eligible but not submitted → informational | config |
| **CSP presence** | present (ideally enforcing, not report-only) | absent → config concern (XSS surface) | config |
| **X-Content-Type-Options** | `nosniff` | absent → mild config concern | config |
| **X-Frame-Options** | `DENY` or `SAMEORIGIN` | absent → mild config concern (unless CSP `frame-ancestors` present) | config |
| **Access-Control-Allow-Origin** | specific origin, or `*` for public APIs | `*` with credentials allowed → security bug (config); `*` for public API → intentional (not a problem) | config or informational |
| **Server-Timing** | present | absent → no impact on user; present → reveals upstream timing (useful for upstream diagnosis) | informational |

### Thresholds and sources

- **HSTS max-age 6 months** — Chromium HSTS preload list minimum
  (hstspreload.org).
- **CSP presence** — Mozilla Observatory and Google CSP Evaluator treat absence
  as a finding.
- **X-Content-Type-Options nosniff** — OWASP Secure Headers Project.
- **Headers are informational for verdict, not decisive.** A missing CSP does
  not indicate a service is broken — it indicates the developer could harden
  it. **Headers do not contribute to `config_issue` vs `upstream_outage`
  classification by default.** They are surfaced as findings for the developer
  but not as evidence for the outage verdict.

### Hypotheses the headers probe feeds

- **H_HEADERS_NO_HSTS:** absent on HTTPS site → **config_issue** with weight
  **zero** (informational). Does not push verdict class.
- **Headers do not contribute to outage verdict.** They are surfaced as
  hardening findings, not diagnostic evidence.

---

## WebSocket Layer

### Signals captured

| Signal | Normal | Diagnostic meaning | Verdict class |
| --- | --- | --- | --- |
| **Upgrade status code** | 101 Switching Protocols | 4xx → auth/route issue (config); 5xx → upstream; no response → firewall/network | 4xx → config; 5xx → upstream; no response → network |
| **Sec-WebSocket-Accept correctness** | matches SHA-1 of Sec-WebSocket-Key + RFC GUID | mismatch → config (broken server-side handshake) | config |
| **Subprotocol negotiation** | `Sec-WebSocket-Protocol` matches requested | mismatch → config (protocol negotiation failed) | config |
| **Time to 101** | <500ms typical | >3000ms → upstream handshake slow | upstream |
| **First message received** | binary/text | none within 2s → server accepted but not sending (application bug; ambiguous) | ambiguous |
| **Close code** | application-defined | 1000 normal; 1006 abnormal (network); 4000–4999 app-defined | close code informs, does not conclude |

### Thresholds and sources

- **RFC 6455** for Sec-WebSocket-Accept, close codes, and upgrade semantics.
- **5-second connection timeout** — 10× p95 WebSocket handshake latency across
  Cloudflare, AWS, GCP (published SLAs).
- **2s first-message window** — heuristic; documents intent, does not force a
  verdict.

### Hypotheses the WebSocket probe feeds

- **H_WS_UPGRADE_4XX:** 401/403/404 → **config_issue** (auth, wrong path).
- **H_WS_UPGRADE_5XX:** → **upstream_outage** (server errored during handshake).
- **H_WS_NO_RESPONSE:** No response within 5s → **config_issue** (firewall
  blocking port 443 to this path) OR **upstream_outage** (server accepting TCP
  but not completing upgrade) — **ambiguous, low confidence**.
- **H_WS_HANDSHAKE_MALFORMED:** Accept header wrong → **config_issue** (server
  implementation bug, but it is the server's config).

---

## The Verdict Engine — Hypothesis Graph

The classifier is a rule engine, not a weighted average. Each hypothesis is
either **triggered** or **not triggered** by the actual signal values. The
verdict is determined by which hypotheses fire.

### Config-issue hypotheses

| ID | Trigger condition | Weight |
| --- | --- | --- |
| `H_DNS_NXDOMAIN` | All resolvers return NXDOMAIN | High (0.9) |
| `H_DNS_DISAGREE` | Resolvers disagree on A records | Medium (0.5) |
| `H_HTTP_4XX_AUTH` | Final status 401 or 403 | High (0.9) |
| `H_HTTP_REDIRECT_LOOP` | ≥5 redirect hops | High (0.9) |
| `H_TLS_EXPIRED` | Cert expired | Very high (1.0) |
| `H_TLS_HOSTNAME_MISMATCH` | SAN mismatch | Very high (1.0) |
| `H_TLS_CHAIN_BROKEN` | Missing intermediate | High (0.9) |
| `H_TLS_DEPRECATED` | TLS 1.0/1.1 only | High (0.9) |
| `H_WS_UPGRADE_4XX` | 401/403/404 on WebSocket | High (0.9) |
| `H_WS_HANDSHAKE_MALFORMED` | Accept header wrong | High (0.9) |

### Upstream-outage hypotheses

| ID | Trigger condition | Weight |
| --- | --- | --- |
| `H_DNS_ALL_FAIL` | All resolvers fail (SERVFAIL or TIMEOUT) | High (0.9) |
| `H_HTTP_5XX` | Final status 5xx | Very high (1.0) |
| `H_HTTP_TTFB_HIGH` | TTFB >3000ms + 2xx | Low (0.3) |
| `H_HTTP_RETRY_AFTER` | 503 with Retry-After | Medium (0.6) |
| `H_WS_UPGRADE_5XX` | 5xx on WebSocket | Very high (1.0) |
| `H_WS_NO_RESPONSE` | 5s timeout, no response | Medium (0.5, ambiguous — see above) |

### Confidence scoring

Confidence is a product of two factors: **agreement** (how much the signals agree) and **volume** (how much total signal weight we captured).

```text
config_weight = sum of triggered config hypotheses' weights
upstream_weight = sum of triggered upstream hypotheses' weights
total_weight = config_weight + upstream_weight

if total_weight == 0:
    verdict = healthy (or unknown if signals were missing)
    confidence = 1.0
else:
    # Agreement ratio (0.0 to 1.0)
    agreement = max(config_weight, upstream_weight) / total_weight

    # Volume scale (0.0 to 1.0). Requires total weight of at least 1.0
    # to reach full confidence. A single weak signal (e.g., 0.5) caps
    # confidence at 50%.
    volume_scale = min(1.0, total_weight)

    confidence = agreement * volume_scale

    if config_weight > upstream_weight:
        verdict = config_issue
    elif upstream_weight > config_weight:
        verdict = upstream_outage
    else:
        verdict = unknown
        confidence = 0.0
```

**Why this matters:** A single `H_DNS_DISAGREE` (weight 0.5) means we found a small config issue and zero upstream issues. The agreement is 100%, but the volume of evidence is only 0.5. The final confidence is `1.0 * 0.5 = 50%`. This accurately reflects that we are sure it is a config issue, but we are not highly confident because the overall impact is likely minor.

**Evidence array:** every triggered hypothesis contributes one string to
`evidence[]` explaining the trigger. Example:
`"H_HTTP_5XX triggered: final HTTP status 503"`.

---

## What This Document Does Not Cover

- **Multi-probe consensus.** The tool runs once. Distributed-probe consensus
  (querying from multiple geographic vantage points) is a future extension and
  is out of scope for Sprint 1.
- **Historical baselines.** The tool compares to thresholds, not to the target's
  own history. Historical comparison is a future extension.
- **Ambiguity resolution.** When hypotheses conflict (e.g., 5xx from origin but
  TLS expired), the tool reports both, verdict = `unknown`, and surfaces both
  evidence strings. The developer sees the conflict and decides.
- **Performance budgets.** This document defines signal-level diagnostics.
  Sprint-level performance budgets (all probes complete in <15s) are in the
  orchestrator design, not here.

---

*Last updated: Sprint 1, before Phase 4. This document is the contract for
every subsequent phase. Any code that deviates must either update this
document or be rejected.*
