# Stack Doctor — Frontend Design (The Instrument Pivot)

> The design contract for the React frontend. We are building a diagnostic
> instrument, not a dashboard. It must be dense, scannable by an SRE in
> milliseconds, and organized by network abstraction layers (OSI).

---

## Design Principles

1. **Information Density is King.** No expand/collapse clicks. All telemetry is visible. If the user has to click to see why a check failed, the UI has failed.
2. **OSI Layer Architecture.** Data is grouped logically: Resolution (DNS), Transport (TCP/TLS), Application (HTTP/Headers), and Remediation.
3. **Calibrated Neon.** A deep charcoal canvas (`#080B11`) with high-contrast neon (Lime, Pink, Cyan) used exclusively for status and alerts.
4. **Mono for Data, Sans for UI.** All IPs, latencies, and headers use `Geist Mono` (or JetBrains Mono). UI labels use `Geist Sans` (uppercase, tracking-wider).
5. **Actionable Diagnostics.** The tool does not just say "missing HSTS"; it opens a drawer with the exact Nginx/Caddy config to fix it.

---

## Visual System

### Colors
```css
--bg-base: #080B11; /* Deep charcoal, not pure black */
--bg-elevated: #0E131F; /* Card surface */
--border-subtle: rgba(255,255,255,0.06);

--status-pass: #10B981; /* Calibrated Emerald */
--status-warn: #F59E0B; /* Amber */
--status-fail: #F43F5E; /* Hot Pink / Rose */

--accent-cyan: #06B6D4;
--accent-lime: #84CC16;   Typography
UI Labels: Geist Sans (500 weight, 11px, uppercase, tracking-wider).

Telemetry: Geist Mono (tabular-nums to prevent jitter).

Layout: The OSI Bento Grid
text
+---------------------------------------------------------------------------------------------------------+
| [NAVBAR] STACK DOCTOR // RUN: #8492-AF  •  PROBE: FRA-01 (Frankfurt)  •  TARGET: example.com  [⌘K]      |
+---------------------------------------------------------------------------------------------------------+
| [HERO] ENGINE VERDICT: DEGRADED (Score: 82/100) — 1 Critical Vulnerability, Latency Anomaly detected    |
| [WATERFALL]  DNS: 18ms ─── TCP: 12ms ─── TLS 1.3: 24ms ──────── TTFB: 814ms ─── XFR: 4ms (Total: 872ms)|
+---------------------------------------------------------------------------------------------------------+
| [LAYER 3 / 4: EDGE & TRANSPORT]                     | [LAYER 7: APPLICATION & TIMINGS]                  |
| +-------------------------------------------------+ | +-----------------------------------------------+ |
| | RESOLUTION & BGP ROUTING (DNS Consensus)        | | | HTTP/3 & EDGE PERFORMANCE (HTTP Headers)      | |
| | Anycast: Cloudflare (AS13335)                   | | | Status: 200 OK • Protocol: HTTP/3 (QUIC)      | |
| | Consensus: 4/4 Resolvers Converged              | | | TTFB: 814ms [! High Latency Detected]         | |
| +-------------------------------------------------+ | +-----------------------------------------------+ |
| | CERTIFICATE CHAIN EXPLORER                      | | | SECURITY & POSTURE (Security Headers)         | |
| | Root CA ──> Intermediate ──> Leaf [Valid: 76d]  | | | 🔴 HSTS: Missing  | 🟢 X-Frame: SAMEORIGIN   | |
+-----------------------------------------------------+---------------------------------------------------+
| [HYPOTHESIS & REMEDIATION ENGINE]                                                                       |
| +-----------------------------------------------------------------------------------------------------+ |
| | ROOT CAUSE ANALYSIS (AUTOMATED RCA)                                                                 | |
| | Issue: TTFB accounts for 93.3% of total time. Fix: Origin database query execution...               | |
| | [ Click to view fix snippets for Nginx / Caddy ]                                                    | |
+---------------------------------------------------------------------------------------------------------+
| [LIVE TERMINAL / RAW TELEMETRY STREAM DRAWER]                                        [▲ Expand Stream]  |
+---------------------------------------------------------------------------------------------------------+
Component Inventory
1. Header & Input (Top Command Bar)
Header: Shows STACK DOCTOR, Run ID, Probe Origin, and Target URL. Includes a ⌘K command palette trigger.

2. Hero & Waterfall
VerdictBanner: The overall score (e.g., HEALTHY, CONFIG ISSUE), confidence, and a summary line.

ConnectionWaterfall: A horizontal bar chart right below the verdict showing DNS (Blue), TCP (Indigo), TLS (Purple), TTFB (Amber), and XFR (Emerald) timings. If TTFB > 300ms, highlight it in amber.

3. The Bento Grid (Layer 3 & 4)
DnsConsensusMatrix: A table showing Resolver (Cloudflare, Google, Quad9, Authoritative NS), Latency, Resulting IP, and Status (Match/Divergence). If divergence, highlight in pink.

TlsChainGraph: A visual node graph: [Root CA] -> [Intermediate] -> [Leaf]. Leaf shows days remaining with a visual health ring.

4. The Bento Grid (Layer 7 & Security)
HttpVisualizer: Status code, protocol (HTTP/3), TTFB, Compression (Brotli).

HeadersTriage: A list of critical headers. Missing items show a red dot and a [Fix] button.

5. The Doctor Drawer (Remediation Engine)
RemediationDrawer: A slide-out panel triggered by clicking a missing header. Shows risk level, and copy-paste snippets for Nginx, Caddy, and Cloudflare Transform Rules.

6. The Live Terminal (Raw Telemetry)
TerminalDrawer: A collapsible bottom drawer showing the raw HTTP/socket stream (> GET / HTTP/2, < 200 OK, < server: cloudflare).

Design History
Sprint 2.75, Phase 21 — The OSI Bento Pivot. Initial MVP used a stacked list. Visual review (inspired by Web Check and Datadog) proved that dense, multi-column Bento grids with actionable RCA (Root Cause Analysis) are the industry standard for network engineering. We moved to an OSI-layer grid (L3/L4 -> L7 -> Remediation) with calibrated neon colors and a live terminal drawer. Minimalism was abandoned in favor of information density.
