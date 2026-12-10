# Stack Doctor — Roadmap

> What this tool does today, what it does not do yet, and the honest cost
> of closing each gap. This document exists so no one — including future
> contributors — mistakes the current MVP for a finished product.

---

## Current State — Sprint 2.5

**What works today:**

- Five network probes: DNS, HTTP/HTTPS, TLS, security headers, WebSocket handshake
- Hypothesis-based classifier with weight tables and confidence scoring
- Real-time streaming via Server-Sent Events with database replay for slow clients
- Synthesized per-module visualizers (no raw JSON dumps in normal flow)
- SQLite persistence in WAL mode
- Node.js 24 + TypeScript 7 + Express 5 + React 19 + Tailwind v4
- Self-hostable, zero third-party services, no accounts, no telemetry

**What this means in practice:** a developer can clone the repo, run it locally, and diagnose a specific URL's network-layer state — one time, from the server's vantage point, with an auditable verdict.

---

## Known Limitations

Each limitation below is a **design boundary**, not a bug. They exist because closing them requires architectural changes, not additional code. Every serious monitoring product — Datadog, Pingdom, UptimeRobot, Checkly — has some subset of the same limitations.

### 1. Single Vantage Point

The tool probes from a single backend server's network. If the backend is on AWS us-east-1, a "healthy" verdict means healthy from us-east-1, not from the user's location.

**Impact:** regional CDN misconfigurations, ISP-specific blocking, and geographic routing issues cannot be diagnosed.

**Solution:** deploy 3-5 probe agents in different regions (us-east, eu-west, ap-southeast, etc.) and aggregate results. Requires infrastructure + a fanout orchestrator.

**Estimated effort:** 2 weeks engineering + $50-200/mo cloud.

### 2. Auth-Protected APIs

The tool probes URLs anonymously. Endpoints requiring authentication return `401/403`, which is diagnostically useful (you learn auth is required) but not sufficient to diagnose "is my specific API key working?"

**Impact:** developers debugging a specific integration cannot test their actual credentials through the tool.

**Partial solution (Sprint 2.75, Task 20.3):** user-supplied custom headers input. The tool uses provided headers for the probe run, redacts auth headers before persistence, and never logs credentials. This covers "does my key work?" for simple auth schemes. Does not cover OAuth flows, multi-step auth, or credential rotation.

**Full solution (Sprint 4):** encrypted credential vault + multi-step authentication flows. Significant security + compliance work.

**Estimated effort (full):** 2-3 weeks engineering + secrets-management infrastructure.

### 3. WAF-Protected Sites

Some endpoints sit behind Web Application Firewalls (Cloudflare, Akamai, AWS WAF, Fastly) that fingerprint clients and block requests that look automated. Our probes use clean HTTP clients; WAFs may return challenge pages instead of the actual response.

**Impact:** the tool may report "config_issue" when the site actually blocks all automated clients — a false positive on the config axis.

**Partial solution (Sprint 3):** detect WAF responses specifically (identified by known challenge page patterns) and produce a distinct verdict: `waf_challenge_detected`. This is honest — it says "the site is up, but its WAF blocked the probe."

**Full solution (Sprint 5):** browser automation (Puppeteer/Playwright) + TLS fingerprint impersonation + residential proxy pool. Expensive infrastructure; `$5-15/GB` proxy costs at scale.

**Estimated effort:** 2 days (detection) → 4-6 weeks (full bypass).

### 4. VPN-Protected URLs

The backend cannot reach resources behind corporate VPNs, zero-trust networks, or private VPCs, because the probe agent is not on those networks.

**Impact:** internal tooling, staging environments, and corporate-internal APIs cannot be diagnosed from a cloud deployment.

**Solution:** in-VPC agent model. Users run a probe agent Docker container inside their network; the agent dials out to the orchestrator (reverse tunnel); the orchestrator dispatches checks to the agent. This is the standard pattern — Datadog has it, New Relic has it, Dynatrace has it.

**Estimated effort:** 2-3 weeks engineering + deployment automation.

### 5. Application-Layer Bugs

The tool diagnoses network-layer state (can I reach you, can I handshake with you, do you respond?) but not application-layer behavior (does your API return the right data? does your database query succeed? does your business logic work?).

**Impact:** the tool cannot diagnose "the endpoint returns 500 because of a bug in your code." It can only say "the endpoint returns 500" and classify that as `upstream_outage` from the network perspective.

**Solution:** synthetic transactions — multi-step probe scripts that simulate real user flows (login → browse → checkout). Requires a scripting language, a test runner, and per-customer configuration.

**Estimated effort:** 3-4 weeks engineering. This crosses from "diagnostic tool" into "synthetic monitoring platform" territory — a significant scope expansion.

**Note:** this is a deliberate non-goal for Sprint 2-3. If Stack Doctor ever adds synthetic transactions, it becomes a different category of tool.

### 6. Database and Backend-Dependency Failures

The tool cannot diagnose failures in dependencies the endpoint relies on (databases, message queues, internal services) without probing those dependencies directly.

**Impact:** a 500 error caused by "database is down" looks like "API is down" from the network perspective. Both are `upstream_outage`, but the fix location differs.

**Solution:** probe composition. User specifies `?probes=api,db,redis` and the tool probes each dependency plus the endpoint. Requires per-dependency probe modules + endpoint-specific dependency declaration.

**Estimated effort:** 2 weeks per dependency type (Postgres, MySQL, Redis, Kafka, etc.).

### 7. Historical Comparison and Trend Analysis

The tool provides a point-in-time snapshot. It does not track a target's state over time, does not detect gradual degradation, and does not compare current performance to historical baselines.

**Impact:** cannot detect "this endpoint has been getting slower for a month" or "this certificate has been expiring for 6 weeks."

**Solution:** time-series storage of diagnostic results + baseline computation + anomaly detection. The current SQLite schema supports storage but not efficient time-series queries at scale.

**Estimated effort:** 2 weeks engineering. Storage cost grows linearly with check frequency.

### 8. Alerting and Notification

The tool produces a verdict but does not notify you when a verdict changes (healthy → broken). No email, no Slack, no PagerDuty.

**Impact:** cannot be used as a monitoring tool for detecting failures you are not actively looking at.

**Solution:** background scheduling + notification integrations. Crosses from "diagnostic tool" into "monitoring tool" territory. Requires scheduled re-runs, notification preferences, and incident state management.

**Estimated effort:** 1-2 weeks engineering. Explicitly out of scope for Sprint 2-5 — Stack Doctor is deliberately *not* a monitoring tool.

### 9. Continuous Monitoring / Scheduled Checks

Related to #8. The tool is one-shot. It does not run checks on a schedule.

**Solution:** cron scheduler + persistence of scheduled check results + UI for viewing schedules. Again, crosses into monitoring territory.

**Explicit non-goal** for Sprint 2-5. If you want continuous monitoring, use UptimeRobot, Pingdom, or Checkly. Stack Doctor is for the "something just broke, help me diagnose it" moment.

### 10. Deployment and Multi-Tenancy

The tool is self-hostable but requires developers to clone the repo and run two processes. No public deployment, no accounts, no shared state, no rate limiting per tenant.

**Solution:** production deployment (Railway, Fly.io, or self-managed), user accounts, API keys, per-tenant rate limiting, and per-tenant storage isolation.

**Estimated effort:** 2 weeks for a public instance, 4-6 weeks for multi-tenancy with billing.

---

## Sprint Roadmap

### Sprint 2.75 — Current Focus (2026-12)

**Scope:** close the biggest usability gaps before the MVP is published.

| Item | Status |
|---|---|
| Vantage line in UI (probe origin display) | In progress (Task 20.2) |
| Auth headers input with secure redaction | In progress (Task 20.3) |
| Per-IP rate limiting | In progress (Task 20.4) |
| README + honest positioning | In progress (Task 20.5) |
| LinkedIn + X posts with accurate claims | In progress (Task 20.6) |

**Estimated total:** ~5 hours engineering + documentation.

**What Sprint 2.75 does NOT fix:** multi-region, VPN, WAF, application-layer, trend analysis. All Sprint 3+.

### Sprint 3 — Public MVP (Q1 2026)

**Goal:** deployable as a public URL that any developer can use without cloning.

| Item | Effort | Cost |
|---|---|---|
| Deploy to Railway/Fly.io | 1 day | $5-20/mo |
| Public instance with rate limiting | Included in 2.75 | — |
| Multi-region probes (3 regions) | 1 week | $50-100/mo |
| Vantage display aggregation (show which region said what) | Included with multi-region | — |
| WAF challenge detection (`waf_challenge_detected` verdict) | 2 days | — |
| Shareable URLs (`?check=<uuid>` public link) | 1 day | — |
| Basic history view (last N checks per URL) | 3 days | — |
| Health endpoint + monitoring of the tool itself | 1 day | — |

**Estimated total:** 2-3 weeks engineering + $50-120/mo infrastructure.

### Sprint 4 — Auth + History + CI (Q2 2026)

| Item | Effort |
|---|---|
| Encrypted credential vault (user-supplied API keys for auth-protected probing) | 2 weeks |
| OAuth flow simulation (multi-step auth) | 1 week |
| Extended history (30-day retention, per-URL) | 1 week |
| CI integration (GitHub Action to run Stack Doctor on every deploy) | 3 days |
| Public API (programmatic check submission + result polling) | 1 week |

**Estimated total:** 5-6 weeks + secrets-management infrastructure.

### Sprint 5 — Advanced Diagnostics (Q3 2026)

| Item | Effort |
|---|---|
| Browser automation for WAF-protected sites | 3 weeks |
| In-VPC agent model (Docker container, reverse tunnel) | 2 weeks |
| Synthetic transactions (multi-step probe scripts) | 4 weeks |
| Trend analysis (baseline computation, anomaly detection) | 2 weeks |

**Estimated total:** 11-12 weeks + significant infrastructure costs (residential proxies, browser fleet).

### Non-Goals

Stack Doctor will **not** become:

- **A continuous monitoring tool.** Use UptimeRobot, Pingdom, or Checkly. That is a different category.
- **A full APM.** Use Datadog, New Relic, or OpenTelemetry. That is a different category.
- **A load testing tool.** Use k6 or Locust.
- **A security scanner.** Use OWASP ZAP or Burp Suite.
- **A performance profiler.** Use Chrome DevTools or clinic.js.

If you find yourself wanting one of these, you want a different tool. Stack Doctor is deliberately narrow.

---

## Infrastructure Cost Model

Rough current + projected costs as the tool scales:

| Stage | Monthly cost | Notes |
|---|---|---|
| **Sprint 2.5 (now)** | $0 | Self-hosted, single machine |
| **Sprint 3 (public MVP)** | $50-120 | 3 regions + storage + CDN |
| **Sprint 4 (with auth)** | $200-400 | Secrets vault + larger DB + per-tenant storage |
| **Sprint 5 (full coverage)** | $2,000-5,000 | Residential proxies + browser fleet + global edges |

The jump from Sprint 4 to Sprint 5 is **>10x** because bypassing WAFs at scale is genuinely expensive. This is why Datadog Synthetics costs what it costs.

---

## Design Principles for Future Work

Any future feature must satisfy these tests:

1. **Does it inform the "is it me or them?" question?** If not, it does not belong.
2. **Does it cite its reasoning?** Every verdict must be auditable. No black boxes.
3. **Does it refuse to lie?** `unknown` is a valid answer. Confidence must be honest.
4. **Does it respect the user's time?** Sub-30-second verdicts, always.
5. **Does it stay narrow?** If the feature is a monitoring tool or APM or load tester, it belongs in a different product.

---

## Contributing

If you want to work on a specific gap, open an issue referencing the sprint it belongs to. Sprint 2.75 items are already scoped. Sprint 3+ items need design docs before code (following the pattern of `docs/diagnostics-design.md` and `docs/frontend-design.md`).

---

*Last updated: Sprint 2.75, before the public MVP release. This document is the honest scope contract. Anyone who reads it knows what the tool does, what it does not do, and what it would cost to close each gap.*
