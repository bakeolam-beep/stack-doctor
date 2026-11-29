# Stack Doctor

Real-time diagnostic terminal for the modern web stack.

Paste a URL, get a streaming diagnostic report: DNS, HTTPS, TLS, security headers, WebSocket handshake, and a verdict — **config_issue** or **upstream_outage**.

**Status:** Sprint 1 — backend foundation in progress.

## Stack

Node.js 24 (LTS) · TypeScript · Express 5 · SSE · better-sqlite3 · React + Vite (Sprint 4)

## Why

Every developer has lost time to the question: **"Is it me, or is it them?"** Stack Doctor answers it in under 30 seconds with an auditable verdict backed by raw network evidence.

## Development

Requires Node.js 24 LTS (see `.nvmrc`).

```bash
# server (Sprint 1 — in progress)
cd server
npm install
npm run dev
```

## Architecture

Probes — five independent network checks (DNS, HTTPS, TLS, security headers, WebSocket handshake), each answering one specific question

Stream — Server-Sent Events push incremental results as each probe completes

Verdict — weighted heuristic classification with evidence attached, so the developer can audit the reasoning

Persistence — SQLite in WAL mode, no external database required

This is a diagnostic tool, not a monitoring dashboard. Each check is user-initiated and one-shot.