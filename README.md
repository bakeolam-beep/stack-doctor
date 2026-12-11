# Stack Doctor

**Network diagnostics. Clear evidence. Better decisions.**

Stack Doctor is a real-time network diagnostics tool that investigates web endpoints and helps developers understand whether a connectivity problem originates from their configuration or an upstream service.

Submit a URL, run a diagnostic check, and follow the evidence as results arrive. Stack Doctor examines DNS resolution, HTTP responses, TLS certificates, security headers and WebSocket connectivity, then produces an evidence-backed diagnostic verdict.

**A product by BakeBeep.**

---
## Product Preview

Stack Doctor brings network diagnostics into a single, evidence-driven workspace.

### Diagnostic Workspace

![Stack Doctor diagnostic workspace](docs/assets/stack-doctor-workspace.png)

*Submit an endpoint and initiate a diagnostic investigation.*

### Diagnostic Results

![Stack Doctor diagnostic results](docs/assets/stack-doctor-diagnostic-results.png)

*Inspect the diagnostic verdict, connection lifecycle, and individual probe findings across DNS, HTTP, TLS, security headers and WebSocket connectivity.*

## Overview

When an API stops responding, a connection fails, or a WebSocket refuses to connect, identifying the source of the problem can take longer than fixing it.

Stack Doctor brings several network-level checks together in one diagnostic workflow. Instead of relying on a single response or guessing at the cause, it collects independent signals, evaluates diagnostic hypotheses and presents the findings in a readable interface.

### What it does

- Investigates DNS resolution across multiple public resolvers.
- Examines HTTP and HTTPS responses, redirects and response timing.
- Inspects TLS certificates and connection properties.
- Reviews important HTTP security headers.
- Tests WebSocket handshake connectivity.
- Streams diagnostic results as individual checks complete.
- Produces a confidence-aware verdict supported by diagnostic evidence.

## Diagnostic capabilities

| Module | What it investigates |
|---|---|
| DNS | Resolver responses, A/AAAA records, TTL, latency and resolver consensus. |
| HTTP/HTTPS | Response status, redirects, time to first byte, response headers and body size. |
| TLS | Certificate validity, issuer, hostname match, expiry, chain depth and protocol information. |
| Security headers | HSTS, CSP, CORS and other important browser security headers. |
| WebSocket | Upgrade handshake, connection response and failure classification. |

### Evidence-based diagnostic verdicts

Stack Doctor uses a hypothesis-based classifier rather than treating every diagnostic signal as an interchangeable score.

The current verdict categories are:

- `config_issue` — evidence points towards a configuration-related problem.
- `upstream_outage` — evidence indicates an upstream service or endpoint failure.
- `healthy` — the available diagnostic signals indicate a healthy endpoint.
- `unknown` — the evidence is insufficient or conflicting.

Each verdict includes:

- **Confidence:** the degree of agreement among the relevant diagnostic signals.
- **Evidence:** human-readable explanations supporting the conclusion.
- **Hypotheses:** machine-readable identifiers for the diagnostic conditions that were triggered.

The `unknown` verdict is intentional. Stack Doctor does not manufacture certainty when the available evidence does not support a reliable conclusion.

### Live diagnostic streaming

Results are delivered through Server-Sent Events (SSE), allowing the interface to update as individual probes finish rather than waiting for the entire diagnostic process.

The backend also supports replaying previously recorded diagnostic events when a client connects after a check has already started.

### Visual diagnostic summaries

Results are presented through dedicated visualizers instead of requiring users to interpret raw JSON.

Each diagnostic module has a purpose-built presentation for its findings, including resolver comparisons, certificate information, response timing and security-header triage.

---

## Getting started

You can run Stack Doctor locally using Node.js and npm.

### Requirements

| Requirement | Version |
|---|---|
| Node.js | 24 LTS |
| npm | Included with Node.js |
| Git | Required to clone the repository |

The repository includes an `.nvmrc` file specifying the Node.js version.

### 1. Clone the repository

```bash
git clone https://github.com/bakeolam-beep/stack-doctor.git
cd stack-doctor
```

### 2. Start the backend

Open a terminal:

```bash
cd server
npm install
npm run dev
```

The backend development server listens on port `3000`.

### 3. Start the frontend

Open a second terminal from the repository root:

```bash
cd web
npm install
npm run dev
```

Vite starts the frontend development server, normally at:

```text
http://localhost:5173
```

### 4. Open Stack Doctor

Visit:

**http://localhost:5173**

You can now submit an endpoint and inspect its diagnostic results.

Keep both development processes running while using the application.

---

## Using Stack Doctor

### 1. Submit an endpoint

Enter the URL of the public web endpoint you want to investigate.

For example:

```text
https://api.example.com
```

### 2. Configure optional request headers

For endpoints that require authentication, use the advanced options to provide custom request headers.

Supported use cases include Bearer authentication and API-key-based access.

Custom request headers are used for the diagnostic request and are not intended to be stored as persistent credentials. See the security documentation for the handling rules and limitations.

### 3. Run the diagnostic

Start the check and allow the diagnostic modules to execute.

Results arrive progressively as the probes complete.

### 4. Review the findings

Inspect each diagnostic module and its evidence.

Pay attention to:

- DNS resolution and resolver agreement.
- HTTP response status and timing.
- TLS certificate validity.
- Security-header findings.
- WebSocket handshake results.
- The final diagnostic verdict and its supporting evidence.

### 5. Interpret the verdict

Use the verdict as a starting point for investigation, not as a substitute for inspecting the underlying evidence.

A healthy network-level result does not necessarily mean the application itself is functioning correctly.

---

## API usage

The backend exposes an HTTP API for initiating checks and receiving their results.

### Start a diagnostic check

```bash
curl -X POST http://localhost:3000/api/check \
  -H "Content-Type: application/json" \
  -d '{"url":"https://api.example.com"}'
```

A successful request returns an accepted response containing a `checkId`:

```json
{
  "checkId": "<uuid>"
}
```

Use the returned identifier to subscribe to the diagnostic event stream.

### Stream diagnostic results

```bash
curl -N http://localhost:3000/api/stream/<checkId>
```

The endpoint delivers diagnostic events using Server-Sent Events.

### Diagnose an authenticated endpoint

Custom request headers can be included in the check request:

```bash
curl -X POST http://localhost:3000/api/check \
  -H "Content-Type: application/json" \
  -d '{
    "url": "https://api.example.com/resource",
    "headers": {
      "Authorization": "Bearer YOUR_TEST_TOKEN"
    }
  }'
```

Use test credentials where possible. Do not place real credentials in shell history, shared terminals, screenshots or public examples.

---

## How it works

Stack Doctor separates diagnostic execution, event delivery and result presentation.

### Diagnostic workflow

```mermaid
flowchart TD
    A[Endpoint submitted] --> B[POST /api/check]
    B --> C[Diagnostic orchestrator]

    C --> D[DNS probe]
    C --> E[HTTP probe]
    C --> F[TLS probe]
    C --> G[WebSocket probe]

    E --> H[Security headers analysis]

    D --> I[Hypothesis classifier]
    F --> I
    G --> I
    H --> I

    I --> J[Verdict and evidence]
    J --> K[Event bus and SQLite persistence]
    K --> L[SSE event stream]
    L --> M[Frontend visualizers]
```

The DNS, HTTP, TLS and WebSocket probes execute in parallel. Security-header analysis follows the HTTP response because it uses the response headers collected by that probe.

The backend persists diagnostic events using SQLite in WAL mode. The frontend receives events through the SSE stream.

### Main API endpoints

| Endpoint | Purpose |
|---|---|
| `POST /api/check` | Initiates a diagnostic check. |
| `GET /api/stream/:checkId` | Streams diagnostic events for a check. |
| `GET /api/probe-info` | Returns probe-origin metadata. |

---

## Technology

### Backend

- Node.js 24
- TypeScript
- Express 5
- SQLite with `better-sqlite3`
- WebSocket support through `ws`
- Server-Sent Events for streaming

### Frontend

- React 19
- TypeScript
- Vite 8
- Tailwind CSS 4
- Geist Sans and Geist Mono

### Data and communication

- SQLite persistence in WAL mode.
- Native `fetch` for HTTP requests.
- Server-Sent Events for real-time result delivery.
- A hypothesis-based diagnostic classification engine.

---

## Repository structure

```text
stack-doctor/
├── docs/
│   ├── diagnostics-design.md
│   ├── frontend-design.md
│   ├── roadmap.md
│   └── security.md
│
├── server/
│   ├── data/
│   └── src/
│       ├── checks/
│       ├── security/
│       ├── types/
│       ├── classifier.ts
│       ├── db.ts
│       ├── event-bus.ts
│       ├── index.ts
│       ├── orchestrator.ts
│       └── probe-info.ts
│
├── web/
│   ├── public/
│   └── src/
│       ├── components/
│       ├── hooks/
│       ├── types/
│       ├── App.tsx
│       ├── index.css
│       └── main.tsx
│
├── .nvmrc
├── LICENSE
└── README.md
```

---

## Security considerations

Stack Doctor performs network requests to user-supplied endpoints. This is an important part of its functionality and also creates operational security considerations.

The existing implementation includes:

- Request rate limiting.
- URL and custom-header validation.
- Restrictions on certain request headers.
- Credential redaction.
- Protection against custom request headers being persisted or emitted through diagnostic events.

**Important deployment warning:** The current security model allows checks against private and internal network addresses and arbitrary target ports. This creates Server-Side Request Forgery (SSRF) and port-scanning risks when the service is exposed to untrusted users.

Do not expose an unauthenticated instance to the public internet without an appropriate deployment security boundary. Review the security documentation before deploying the service.

See [`docs/security.md`](docs/security.md).

---

## Known limitations

Stack Doctor is designed to investigate network-level connectivity and endpoint behaviour. It is not a complete application observability or monitoring platform.

Current limitations include:

- **Single vantage point:** checks originate from the running diagnostic server.
- **Private network access:** the probe cannot automatically join a user's corporate VPN.
- **Web Application Firewalls:** some WAFs may block or alter diagnostic requests.
- **Application-level diagnosis:** it cannot determine the internal cause of an application error.
- **Historical analysis:** checks are point-in-time diagnostic runs, not a complete historical monitoring system.
- **Continuous monitoring:** it does not currently provide scheduled checks or alerting.

These limitations are part of the product's current scope and are documented further in the roadmap.

---

## Documentation

For a deeper understanding of the product:

| Document | Description |
|---|---|
| [Diagnostics Design](docs/diagnostics-design.md) | Diagnostic signals, probe behaviour, thresholds and classifier hypotheses. |
| [Frontend Design](docs/frontend-design.md) | Interface structure, component inventory and interaction contracts. |
| [Security](docs/security.md) | Request validation, credential handling, redaction and deployment considerations. |
| [Roadmap](docs/roadmap.md) | Known limitations, planned capabilities and future development priorities. |

---

## License and ownership

Copyright © 2026 BakeBeep. All rights reserved.

Stack Doctor is proprietary software. This repository is publicly accessible for portfolio, demonstration and educational review purposes. Public availability does not grant permission to commercially redistribute, host, resell or create derivative commercial offerings from the software without prior written permission from BakeBeep.

For licensing, partnership or other enquiries, contact BakeBeep directly.

---

<div align="center">

**STACK DOCTOR**

Network diagnostics, with evidence behind every conclusion.

A product by **BakeBeep**

*Building digital products people love to use.*

</div>