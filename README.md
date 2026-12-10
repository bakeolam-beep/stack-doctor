# Stack Doctor

> A network diagnostic terminal by **Bakebeep**

Paste a URL. Get a streaming, hypothesis-based diagnostic verdict in under 30 seconds: DNS, HTTP/TLS, security headers, and WebSocket handshake — with the evidence behind every conclusion cited line by line.

**Status:** Sprint 2.75 MVP complete — full-stack diagnostic tool, self-hostable, zero third-party services.

---

## The Problem

Every developer has lost hours to the same question: **"Is it me, or is it them?"**

Your code did not change. The API returns 500s. The WebSocket will not connect. The vendor's status page says "all operational." You guess. You `curl` things. You refresh.

Stack Doctor answers that question in under 30 seconds with an auditable verdict — not a guess. It runs five concurrent network probes, applies a documented hypothesis engine, and produces a confidence-weighted verdict of **`config_issue`**, **`upstream_outage`**, **`healthy`**, or **`unknown`** — each with cited evidence you can verify.

---

## What Works Today

### Five network probes, each specified in `docs/diagnostics-design.md`

- **DNS** — three independent providers (Google, Cloudflare, AdGuard Unfiltered) via JSON DNS-over-HTTPS. Per-resolver latency, A/AAAA records, TTL, cross-resolver consensus.
- **HTTP/HTTPS** — full redirect chain captured manually, TTFB, final status, complete response headers, body size, optional custom request headers (auth tokens, API keys) for diagnosing auth-protected endpoints.
- **TLS** — certificate subject/issuer, validity window, days remaining with visual progress gauge, hostname match, chain depth, self-signed detection, OCSP stapling, protocol version.
- **Security headers** — HSTS, CSP, X-Content-Type-Options, X-Frame-Options, CORS. Severity-grouped triage list. Informational only — does not affect the outage verdict.
- **WebSocket** — 101 handshake detection, 4xx/5xx classification, DNS-failure exemption, non-WS URL skip.

### A classifier, not a weighted average

The verdict engine uses documented hypothesis weights (`H_HTTP_5XX`, `H_TLS_EXPIRED`, `H_DNS_NXDOMAIN`, etc.) that are either triggered or not. When hypotheses conflict, the tool returns `unknown` at confidence 0.0 — it does not pretend to certainty it does not have.

Every verdict carries:
- `confidence` — the fraction of independent signal weight agreeing with the verdict
- `evidence[]` — human-readable strings citing each triggered hypothesis
- `hypotheses[]` — machine-readable hypothesis IDs

### Live streaming, not polling

Results stream via Server-Sent Events as each probe finishes. The five probes run **in parallel**; results are pushed to the browser within milliseconds. Total wall-clock time for a healthy URL: **1–3 seconds**. For a degraded URL: **4–10 seconds**.

### Replay for slow clients

If a client connects mid-check, the backend replays historical events from the database before subscribing to live ones. **No events are ever missed.** This closes the SSE late-connect race documented in the original blueprint's "Sprint 2 hardening" section.

### Synthesized visualizers, not raw JSON

Each module's payload is transformed into a scannable summary:
- DNS renders as a resolver comparison table with consensus badge
- TLS renders as a certificate expiry gauge with chain facts as checkmarks
- Headers render as a severity-grouped triage list with one-line explanations
- HTTP renders as status code headline + timing breakdown + server badge
- WebSocket renders as upgrade result + protocol + close code

No module dumps raw JSON. That is the entire point.

### Honest vantage disclosure

The header shows the probe origin — `probe: 203.0.113.42 · local · 4m`. Every user knows where the diagnosis ran from. Not "from the cloud." From a specific IP and region.

### Hardened for deployment

- **Rate limiting** — 10 checks per minute per IP, with `Retry-After` headers on rejection
- **Custom request headers** — credentials used for the probe run only, never persisted, never logged, never emitted in SSE
- **Input validation** — URLs, headers, and header values validated at the API boundary
- **Security model documented** in `docs/security.md`

---

## Architecture  POST /api/check → 202 { checkId }
→ orchestrator starts (fire-and-forget)
├── 4 probes in parallel: dns, http, tls, websocket
├── headers (sequential — consumes http response)
├── classifier (hypothesis weights → verdict + confidence)
└── event bus → SQLite persistence

GET /api/stream/:checkId → Server-Sent Events
├── replay DB events (for late-connecting clients)
├── flush buffered live events (dedupe by replay key)
└── continue streaming live until check_complete

GET /api/probe-info → probe origin metadata (IP, region, uptime)

text

No external database. SQLite in WAL mode via `better-sqlite3`. No polling. No WebSockets for the streaming layer — this is one-way server → client, which is exactly what SSE is for.

---

## Stack

- **Runtime:** Node.js 24 LTS, TypeScript 7 (strict)
- **Backend:** Express 5, `better-sqlite3@^12` in WAL mode, `ws@^8`, native `fetch`
- **Frontend:** React 19, Vite 7, Tailwind CSS v4, Geist Sans + Geist Mono
- **Real-time:** Server-Sent Events (native `EventSource`)

---

## Development

Requires Node.js 24 LTS (see `.nvmrc`). Two terminals.

```bash
# Terminal A — backend
cd server
npm install
npm run dev
# → stack-doctor server listening on :3000

# Terminal B — frontend
cd web
npm install
npm run dev
# → VITE ready, http://localhost:5173/
Open http://localhost:5173/, paste a URL, press Enter.

Usage
Diagnose a public endpoint
bash
curl -X POST http://localhost:3000/api/check \
  -H "Content-Type: application/json" \
  -d '{"url":"https://api.stripe.com"}'
Response: 202 { "checkId": "<uuid>" }

Then stream results:

bash
curl -N http://localhost:3000/api/stream/<checkId>
Diagnose an auth-protected endpoint
Add custom request headers to the POST body. They are used only by the HTTP probe, for the duration of one check, and are never persisted or logged.

bash
curl -X POST http://localhost:3000/api/check \
  -H "Content-Type: application/json" \
  -d '{
    "url":"https://api.stripe.com/v1/customers",
    "headers": {"Authorization":"Bearer sk_test_..."}
  }'
See docs/security.md for the full security model.

Documentation
docs/diagnostics-design.md — the diagnostic contract. Every signal captured, every threshold cited, every hypothesis documented.

docs/frontend-design.md — the frontend design contract. Component inventory, interaction contracts, the hero moment choreography.

docs/security.md — the security model. What is accepted, blocked, redacted, and never persisted.

docs/roadmap.md — the honest roadmap. Current limitations (single vantage point, WAF, VPN, application-layer) and the cost of closing each gap.

Known Limitations
This tool is deliberately narrow. It answers the network-layer question "is it me or them?" It does not:

Diagnose application-layer bugs (returns 500 because of your code — the tool says "5xx, upstream" and stops there)

Reach URLs behind corporate VPNs (probe agent is not on that network)

Bypass Web Application Firewalls reliably (WAFs fingerprint clients; some block the probe)

Provide multi-region vantage (all checks run from a single server)

Compare to historical baselines (each check is a point-in-time snapshot)

Alert or notify (deliberately not a monitoring tool)

The docs/roadmap.md document specifies the cost — engineering time and infrastructure dollars — of closing each of these gaps. Sprint 2.75 ships what it ships. Sprint 3+ closes gaps in priority order.

Repository Layout
text
stack-doctor/
├── server/          # Backend — probes, classifier, orchestrator, SSE, SQLite
├── web/             # Frontend — React + Vite + Tailwind
├── docs/            # Design contracts, security model, roadmap
├── .nvmrc           # Node 24 LTS pin
└── README.md
Roadmap
See docs/roadmap.md for:

Current known limitations and why each exists

Sprint 3 (public MVP — deployable, multi-region, shareable URLs)

Sprint 4 (auth vault, extended history, CI integration)

Sprint 5 (browser automation, in-VPC agents, synthetic transactions)

Infrastructure cost estimates per sprint

License
All rights reserved. Copyright © 2026 Bakebeep.

This repository is made available publicly for portfolio and educational purposes. No license is granted for commercial redistribution, hosting, or reselling without explicit written permission from Bakebeep.

If you want to contribute, self-host, or build on top of Stack Doctor, contact Bakebeep directly.

Stack Doctor is a product of Bakebeep.
