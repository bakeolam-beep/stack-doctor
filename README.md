# Stack Doctor

Real-time diagnostic terminal for the modern web stack.

Paste a URL, get a streaming diagnostic report: DNS, HTTPS, TLS, security headers, WebSocket handshake, and a verdict — **config_issue** or **upstream_outage** — with the evidence behind it cited line by line.

**Status:** Sprint 1 complete — backend diagnostic pipeline working end-to-end. Frontend (React + Vite + Tailwind) is Sprint 2.

## The problem

Every developer has lost time to the question: **"Is it me, or is it them?"** Your code did not change. The API returns 500s. The WebSocket will not connect. The vendor's status page says "all operational." You guess. You `curl` things. You refresh.

Stack Doctor answers that question in under 30 seconds with an auditable verdict, not a guess.

## What works today

Five network probes, each specified in `docs/diagnostics-design.md` with cited thresholds:

- **DNS** — three independent providers (Google, Cloudflare, AdGuard Unfiltered) via JSON DoH over HTTPS. Per-resolver status, A/AAAA record sets, TTL, cross-resolver consensus.
- **HTTP/HTTPS** — redirect chain captured manually, TTFB, final status, full response headers, body size.
- **TLS** — certificate subject/issuer, validity window, days remaining, hostname match, chain depth, self-signed detection, OCSP stapling, protocol version.
- **Security headers** — HSTS, CSP, X-Content-Type-Options, X-Frame-Options, CORS. Informational only — does not affect the outage verdict.
- **WebSocket** — 101 upgrade detection, 4xx/5xx classification, DNS-failure exemption.

A **classifier** converts the union of hypotheses into a confidence-weighted verdict (`healthy`, `config_issue`, `upstream_outage`, or `unknown`) with an explicit evidence trail per triggered hypothesis. **Unknown is a valid answer** — the tool does not pretend to certainty it does not have.

Results stream live via **Server-Sent Events**. Clients that connect late receive a **full replay from the database** — no missing events, no race window.

## Architecture

```
POST /api/check → 202 { checkId }
→ orchestrator starts (fire-and-forget)
├── 4 probes in parallel: dns, http, tls, websocket
├── headers (sequential — consumes http response)
├── classifier
└── event bus → SQLite persistence

GET /api/stream/:checkId → Server-Sent Events
├── replay DB events (check_started, module_result×5, verdict, check_complete)
├── flush buffered live events (dedupe by replay key)
└── continue streaming live until check_complete
```

No external database. SQLite in WAL mode via `better-sqlite3`. No polling. No WebSockets for the streaming layer — this is one-way server → client, which is exactly what SSE is for.

## Stack

- **Runtime:** Node.js 24 LTS · TypeScript (strict)
- **HTTP:** Express 5
- **Real-time:** Server-Sent Events (native `EventSource`)
- **Persistence:** SQLite via `better-sqlite3@^12` in WAL mode
- **WebSocket client:** `ws@^8`
- **Frontend:** React + Vite + Tailwind (Sprint 2)

## Development

Requires Node.js 24 LTS (see `.nvmrc`).

```bash
cd server
npm install
npm run dev
```

The server listens on http://localhost:3000.

## API

### POST /api/check

Start a diagnostic run.

```bash
curl -X POST http://localhost:3000/api/check \
  -H "Content-Type: application/json" \
  -d '{"url":"https://example.com"}'
```

Response: `202 { "checkId": "<uuid>" }`

Accepted URL schemes: `http:`, `https:`, `ws:`, `wss:`.

### GET /api/stream/:checkId

Server-Sent Events stream. Returns the full event sequence — including events that fired before the client connected (replayed from the database) — then any remaining live events.

```bash
curl -N http://localhost:3000/api/stream/<checkId>
```

Event types: `check_started`, `module_result`, `module_error`, `verdict`, `check_complete`.

### GET /healthz

Liveness probe. Returns `{"ok":true}`.

## Diagnostic design

`docs/diagnostics-design.md` is the contract. Every signal captured is documented there — what it measures, what its value tells us, what the normal range is, what deviations mean diagnostically, and which verdict class they point toward. Every numeric threshold is cited to an RFC, an industry standard, or a provider's published SLA.

If a probe captures a signal that is not in the design doc, either the probe is wrong or the doc is incomplete. One of the two must change.

## Roadmap

**Sprint 2:**

- React + Vite + Tailwind frontend consuming the SSE stream
- Design doc refinement: distinguish "resolvers disagree on records" (config) from "one resolver returned empty" (upstream) — surfaced by real testing during Sprint 1
- Live event timeline UI with per-module drill-down

**Sprint 3+:**

- Multi-probe consensus across geographic vantage points
- Historical baselines (compare to target's own history, not just static thresholds)
- Persistence/export of diagnostic runs

## License

Private — no license set yet.