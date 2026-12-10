# Stack Doctor — Frontend Design

> The design contract for the React frontend. Every component and interaction
> specified here is implementable. Anything not specified here does not exist.
> If the implementation and this doc disagree, one of them must change.

---

## Purpose

The frontend answers one question: **"What's wrong — and can I see the evidence?"**
It is a diagnostic terminal, not a dashboard. It loads fast, shows data densely,
and gets out of the way. A developer opens it at 2am because something is broken,
pastes a URL, and within 6 seconds has an auditable answer.

---

## Design Principles

1. **Information density is a feature.** Assume the user knows what 5xx, TLS, and NXDOMAIN mean. No tooltips. No explanations of what a probe checks.

2. **Mono for all data.** Every URL, timestamp, ID, hypothesis code, latency, HTTP status, DNS record renders in Geist Mono. Sans is for chrome and headings only. This is the single biggest "feels like a real tool" cue.

3. **Motion communicates arrival, not decoration.** Cards fade in when their result arrives. The verdict slides in when it fires. No bouncing, no floating, no glow that does not correspond to a real event.

4. **Reserve space for the verdict.** The verdict banner has a reserved slot from the moment the first module result arrives. When it appears, nothing else shifts. Skeletons match the exact geometry of the eventual content.

5. **Restraint in color.** One accent (warm cyan) for interactive affordances. Three semantic colors (green/amber/red) for status. Everything else neutrals. No gradients on cards. One subtle radial gradient on the verdict banner only.

6. **Keyboard-first, mouse-second.** `Enter` submits. `⌘/Ctrl+Enter` submits from anywhere. `Esc` clears the current check. `/` focuses the input. Every action has a keyboard path. Hints are quiet (inline in the UI), not a tutorial.

7. **Ambient, not garish.** Dark does not mean saturated. Deep neutrals at three luminance levels. Elevated surfaces differentiated by luminance and 1px borders, not shadow. No glassmorphism. No noise textures. No emojis. No mascots.

---

## What This Design Borrows From Awwwards (and What It Does Not)

**Borrowed:**
- Typography as the hero on the empty state — no illustrations, no feature cards.
- One choreographed hero moment per page (the verdict reveal).
- Deliberate negative space at structural boundaries (between input zone and cards zone).
- One accent color, used sparingly and only for interaction.
- Micro-interactions that indicate liveliness (pulse, tick, settle).

**Not borrowed:**
- Heavy assets. This tool loads in under 500ms on a cold cache. No hero images, no illustrations, no font CDNs. Total JS bundle target: <150KB gzipped.
- Decorative motion. Scroll-jacking, parallax, floating elements. Never.
- Illustrative content. No SVG art, no abstract shapes.
- WebGL, canvas, 3D. Never.
- Dark/light toggle. Dark only.

---

## Page & Flow Inventory

Stack Doctor is a **single-page app** with **eight states**. Not multi-page. This is a design decision, not a limitation. A diagnostic tool is used like Console.app or Activity Monitor — one window, one purpose, close when done.

Route: `/` only. URL state (`?check=<uuid>`) is deferred to Phase 20 stretch.

| State | Trigger | Visual state |
|---|---|---|
| `idle` | Fresh load, no check in progress | Full-height typographic hero, input focused, submit disabled (empty input) |
| `validating` | User presses Enter | 50ms inline URL check. Valid → proceed to `submitting`. Invalid → `error_invalid_url` |
| `submitting` | POST in flight | Input locked, submit button shows spinner. Typically <200ms |
| `streaming` | `checkId` returned, SSE open | Input at top (compact), cards populating below, verdict slot reserved empty |
| `complete` | `check_complete` received | All cards final, verdict visible, "Check another" affordance appears |
| `error_invalid_url` | Client or server rejects URL | Inline error under input (mono, amber). Does not touch other UI |
| `error_network` | POST fails (backend down, no network) | Toast top-right + inline error under input |
| `error_stream` | SSE disconnects mid-check or "check not found" | Inline error replacing cards area |

**Re-check flow:** from `complete`, user edits URL or clicks "Check another" → returns to `validating` with cards cleared.

**No other routes, no navigation menu, no settings, no history view.** If you want any of these, that is a Sprint 3 conversation, not Sprint 2.

---

## Visual System

### Color

```css
/* Neutrals — three luminance levels */
--bg-base:      #0a0e14;   /* app background */
--bg-elevated:  #121722;   /* cards, elevated surfaces */
--bg-hover:     #1a2030;   /* hover states */
--border-subtle: #1f2632;  /* default borders */
--border-strong: #2a3341;  /* hover, focused borders */

/* Text */
--text-primary:   #e8eaf0;
--text-secondary: #8b93a7;
--text-tertiary:  #5c6577;

/* Interactive accent */
--accent: #7dd3fc;         /* warm cyan, used ONLY on interactive affordances */

/* Status (per-probe) */
--status-pass: #4ade80;    /* green */
--status-warn: #fbbf24;    /* amber */
--status-fail: #f87171;    /* red */

/* Verdict (per-verdict-type) */
--verdict-healthy:         var(--status-pass);  /* #4ade80 */
--verdict-config:          var(--status-warn);  /* #fbbf24 — you can fix this */
--verdict-upstream:        var(--status-fail);  /* #f87171 — nothing you can do */
--verdict-unknown:         var(--text-secondary); /* #8b93a7 — we cannot say */   Rules:

Never use a semantic color for decoration. Red always means fail. Amber always means warn or config_issue. Green always means pass or healthy.

Accent (cyan) is only for interactive affordances (focus rings, submit button hover, active toggles). Not for data, not for status, not for headings.

No color-only signals. Every status has an icon or shape difference as well (see Accessibility).

No gradients except one radial gradient behind the verdict banner. See "The Hero Moment."

### Typography

Fonts:

Sans: Geist Sans Variable — via @fontsource-variable/geist

Mono: Geist Mono Variable — via @fontsource-variable/geist-mono

Both loaded from npm, not CDN. Only the variable range weights loaded (300–700).

Scale (px):

text
11  — mono labels (timestamps, small metadata)
12  — mono body (latency, status, hypothesis IDs)
13  — mono body alt (URLs, module names)
14  — sans body (default for chrome text)
16  — sans body large
18  — sans subheading
20  — sans section heading
24  — sans page heading (compact state)
32  — sans input hero (streaming, compact input)
48  — sans main hero (idle state only)
Line heights:

1.2 for headings

1.5 for sans body

1.3 for mono (tighter, keeps data compact)

Rules:

Data is always mono. Never sans for a URL, ID, timestamp, latency, hypothesis code, or HTTP status.

Headings are always sans. Never mono for a natural-language headline.

Labels (form labels, section headers) are sans at 11–13px, uppercase tracking 0.05em, color --text-secondary.

### Spacing Scale

text
4   8   12   16   24   32   48   64   96
Base unit 4px. Use the scale — no arbitrary values.

Structural spacing:

Between input and cards: 48px

Between cards: 16px

Card internal padding: 20px

Section vertical rhythm: 32px

### Radii & Borders

Buttons, inputs: 6px

Cards: 8px

Verdict banner: 12px

Borders: always 1px. Never thicker, never a shadow standing in for a border.

### Motion

Easing: all arrivals use cubic-bezier(0.16, 1, 0.3, 1) — Linear's curve. Nothing uses ease-in-out or spring physics.

Durations:

Element	Duration	Properties
Card arrival	240ms	opacity 0→1, translateY 8px→0
Verdict reveal	480ms	opacity 0→1, scale 0.98→1
Verdict gradient sweep	800ms	background-position 100%→0%
Confidence meter fill	800ms	width 0%→N%
Latency counter tick	400ms	numeric value 0→N
Hover state change	120ms	border-color, background-color
Payload expand	240ms	height, opacity
Chevron rotate	240ms	rotate 0°→180°
Pending dot pulse	1200ms	opacity 0.4↔1, infinite

prefers-reduced-motion: reduce: all durations become 0ms; pending pulse becomes static. Values snap instantly. No exceptions.

### Sound

None. No notification sounds, no click sounds, no success chimes. Ever.

---

## Component Inventory

Components are introduced in the phase specified. Anything not in this list is out of scope for Sprint 2.

### Layout (Phase 16):

AppShell — full-height container, bg-base, optional ambient glow layer

Header — left column: "STACK // DOCTOR" wordmark (sans, 14px, tracked out, primary color) with `v0.1.0` badge in small mono. Below the brand line: probe origin indicator in small mono (10px, tertiary color) showing `probe: <ip> · <region> · <uptime>`. Right: connection state indicator (dot + label: `idle` / `connecting` / `streaming` / `complete` / `error`) plus conditional `New check` button. **The probe origin indicator is the honest vantage disclosure — it tells every user that the diagnosis was performed from a specific place, not from an anonymous "cloud".** This addresses the roadmap's § "Known Limitations § 1. Single Vantage Point" at the UI level, even before multi-region support lands.

MainContent — max-width 1200px, centered, horizontal padding 32px (24px on mobile)

Footer — bottom of every page. Single line, centered, font-mono text-[10px] text-text-tertiary: Stack Doctor · © 2026 Bakebeep. The © symbol plus the company name is the standard attribution pattern — no redundant "Made by" line. Ambient system signature, not a marketing footer. No links, no social icons, no newsletter form.

### Empty state (Phase 16):

EmptyHero — 48px sans heading ("What's broken?" or similar), input zone below, 96px margin-top from header

### Input (Phase 16):

UrlInput — mono, --bg-elevated background, --border-subtle default border, --border-strong on hover, --accent on focus (2px outline offset 2px). Placeholder https://api.example.com. Full width in idle state, compact 480px width in streaming.

AdvancedOptions — collapsible panel below the URL input, visible only in `idle` state. Collapsed by default with text toggle "Advanced options" + chevron. Shows badge `<N> custom headers` when headers exist and panel is collapsed. Expanded state: header rows (`Header-Name` input | value input with per-row show/hide toggle | × remove button), "+ Add header" link, and security notice at the bottom. Header rows persist across `New check` (users should not re-paste their API key for every check). During `submitting`/`streaming`/`complete` the panel hides entirely (avoids clutter during active check) and a subtle line below the input reads `Sending N custom headers` for transparency about what was included in the run.

SubmitButton — accent-colored text, borderless on idle, shows ⌘↵ mono hint beside label. Disabled when input empty. Spinner during submitting.

UrlValidation — inline error below input, mono 12px, --status-warn color (amber, not red — red is for verdict outcomes)

### Cards (Phase 17):

CheckCard — **full-width row** in a stacked list. Layout: `ModuleIcon` (16px) | module name (mono 12px, `--text-primary`, 96px wide) | `StatusDot` + status word (mono 12px, colored, 96px wide) | spacer | latency (mono 12px, `--text-secondary`, right-aligned) | chevron (12px, `--text-tertiary`). Header row height: 48px. Body: collapsed by default. Click row toggles `PayloadPanel` which renders full-width below the row. Chevron rotates 180° on expand. **The earlier 5-across grid layout was rejected on visual review — cards at ~200px width rendered cramped, payloads overflowed horizontally, and the composition read as a spreadsheet rather than an instrument.** See Design History below.

ModuleIcon — 16px SVG, one per module (dns, http, tls, headers, websocket). Functionally distinct silhouettes, not decorative.

StatusDot — 8px circle. Colors per status. Pending state: pulses (opacity 0.4↔1). Settled state: static.

LatencyDisplay — mono 12px, ticks up 0→N over 400ms on arrival. Right-aligned.

PayloadPanel — module-aware router. Given `(module, payload)`, dispatches to the module-specific visualizer below. Falls back to raw JSON (`JSON.stringify(payload, null, 2)`) for modules without a visualizer yet (temporary — removed when all visualizers land).

DnsVisualizer (Phase 19.1) — consensus badge at top (`✓ Consensus · 3/3 resolvers agree` in green, or `⚠ Consensus · resolvers disagree` in amber). Resolver comparison table with columns: Resolver | Latency | A Records | Status (dot). Footer summary: TTL range, IPv6 presence, CNAME chain count.

TlsVisualizer (Phase 19.2) — handshake summary at top (`TLS 1.3 · handshake successful`). Certificate block: subject CN, issuer CN, validity range, days remaining with a visual progress bar (green >30d, amber <30d, red <7d). Chain block: depth, OCSP stapling, SAN match, self-signed flag.

HeadersVisualizer (Phase 19.2) — severity-grouped triage list. Critical items first (red icons), then recommended (amber), then informational (grey). Each row: severity icon, header name in mono, short explanation of what absence means. Summary counts at top (`0/2 critical · 2/3 recommended`).

HttpVisualizer (Phase 19.3) — final status code as headline with color (green 2xx, amber 3xx, red 4xx/5xx). TTFB and full response time as data points. Redirect chain as inline breadcrumb (`301 → 200`). Server header as a badge.

WebSocketVisualizer (Phase 19.3) — upgrade status as headline (`101 · successful`), protocol negotiated, first-message window (or skip note if not a WS URL), close code if applicable.

`[ Raw ]` toggle (Phase 19.5) — per-visualizer toggle to show raw JSON instead of the synthesized view. For engineers who need to reproduce the exact payload.

### Verdict (Phase 18):

VerdictBanner — reserved slot, full width. Contains: VerdictLabel, ConfidenceMeter, EvidenceToggle, timestamp. Ambient radial gradient behind, --verdict-* color tinted. Reveal choreography per "The Hero Moment."

VerdictLabel — verdict type as uppercase sans (e.g., "HEALTHY", "CONFIG ISSUE", "UPSTREAM OUTAGE", "UNKNOWN") in the semantic verdict color. 20px sans, letter-spacing: 0.02em.

ConfidenceMeter — segmented bar, 5 segments. Fills segments 0→N over 800ms ease-out. Percentage shown as mono 12px to the right.

EvidenceToggle — "Show evidence" / "Hide evidence" text button, 13px sans, secondary color.

EvidenceList — collapsed by default. When expanded, shows each hypothesis as an EvidenceItem.

EvidenceItem — row: HypothesisChip + one-line description (sans 14px, primary color) + source module (mono 11px, secondary). Example: [H_HTTP_5XX] Final status was 500 · from http module.

HypothesisChip — mono 11px, uppercase, pill-shaped, --bg-hover background.

### Timeline (Phase 19, optional):

TimelineStrip — horizontal row of dots below cards. One dot per event arrival, left-to-right.

TimelineEvent — on hover: tooltip with module name and timestamp (mono 11px).

### Utility (Phase 17-18):

ErrorToast — top-right, --bg-elevated, red left border. Auto-dismiss after 5s. Used only for error_network.

KeyboardHint — subtle mono 11px indicator, used inline in SubmitButton and elsewhere. Never a separate tutorial.

---

## Interaction Contracts (Per Event Type)

The SSE stream drives state transitions. Every event has a defined visual response. Nothing fires without a corresponding UI change, and nothing in the UI animates without a corresponding event.

SSE event	Visual response
check_started	Header connection indicator → streaming (accent dot). UrlInput compacts from 100%→480px width (240ms). EmptyHero fades out. VerdictBanner slot renders empty (reserved skeleton).
module_result	One CheckCard fades in (240ms, arrival easing). StatusDot settles to final color. LatencyDisplay counts up 0→N (400ms). TimelineStrip gains one dot.
module_error	Same as module_result but CheckCard border is --status-fail 1px. Payload section contains the error message in mono 12px.
verdict	VerdictBanner reveals per "The Hero Moment" choreography. Confidence meter fills. Evidence toggle appears.
check_complete	Header connection indicator → complete. "Check another" text button appears below verdict banner (sans 13px, secondary).
Stream disconnect	ErrorToast appears top-right. Header connection indicator → error. Cards remain visible but greyed (opacity 0.6).

---

## The Hero Moment

The verdict reveal is the single choreographed moment on the page. Every other animation is functional. This one is the reward. Get it right.

Sequence (fires on verdict event arrival):

0ms: last module_result has settled. Pending dots stop pulsing.

0–200ms: stillness. No animation. The page briefly feels complete.

200ms: VerdictBanner opacity 0→1, scale 0.98→1 over 480ms, cubic-bezier(0.16, 1, 0.3, 1).

400ms: radial gradient sweep across banner background, left to right, 800ms. Subtle — max opacity 0.15 at peak.

500ms: ConfidenceMeter segments begin filling left to right. Total fill time 800ms ease-out. Percentage counter increments simultaneously.

1000ms: EvidenceToggle fades in 240ms.

1240ms: reveal complete. Page is at rest.

Total: ~1.6s of deliberate reveal. Not a delay — a choreography. Users notice when it is done well and notice when it is missing.

prefers-reduced-motion: all durations → 0ms. Banner appears instantly at final state. No gradient sweep.

---

## Micro-Interactions

Every interaction below is intentionally subtle. None of them are decorative. Each one communicates something.

Interaction	Behavior
Hover on CheckCard header	Border --border-subtle → --border-strong over 120ms
Click CheckCard header	PayloadPanel expands 240ms (height + opacity). Chevron rotates 180°.
Hover on SubmitButton	Background tint shifts toward accent over 120ms
Focus on any interactive element	2px --accent outline, offset 2px, no glow
Focus on UrlInput	Border brightens to --accent over 120ms
Click "Check another"	CheckCard grid fades out (240ms). UrlInput expands back to 100% width. EmptyHero returns.
Press / anywhere	Focus moves to UrlInput
Press Esc during streaming	Cancels check: closes SSE, returns to idle
Click HypothesisChip	Nothing (Sprint 2). In Sprint 3, opens diagnostics doc anchor.

---

## States & Edge Cases

Beyond the eight flow states, these edge cases must render gracefully:

Case	Behavior
Backend not running	**In practice, Vite's dev proxy returns HTTP 502 when the backend is down.** The browser receives a valid 502 response — `fetch()` does NOT throw. The hook special-cases `502`/`503` to surface "Cannot reach backend. Is the server running?" which is the message users need. (The `fetch` catch-block remains as a defensive fallback for genuine network failures — offline, DNS failure, or direct backend connectivity without the proxy.)
Invalid URL	Inline error: "Not a valid URL. Must start with http://, https://, ws://, or wss://."
WebSocket-only URL submitted	All probes still run, WS probe becomes the primary signal. Cards render normally.
SSE closes mid-stream (server restart)	Cards already rendered stay visible but greyed. ErrorToast: "Connection lost. Reload to try again."
Unknown checkId (if URL persistence lands)	error_stream: "Check not found. It may have expired."
All five modules error	Verdict = unknown at 0.0 confidence. Banner renders neutral gray. Evidence lists all module errors.
Verdict = config_issue vs upstream_outage	Both use their semantic color. Never confuse the two. Amber = "you can fix." Red = "nothing you can do."

---

## Accessibility

WCAG AA minimum. All text meets contrast: --text-primary on --bg-base (14:1), --text-secondary (6:1), accent on bg-base (9:1).

Semantic HTML. <main>, <header>, <section>, <button> — no <div role="button">.

Focus visible on every interactive element. Never outline: none without replacement.

aria-live="polite" on the verdict banner container. Screen readers announce verdict arrival without interrupting other reading.

aria-live="off" on the card grid. Too noisy to announce each card.

No color-only signals. Each StatusDot has an aria-label ("pass", "warn", "fail", "pending"). Module icons are distinguishable by shape. Verdict banner has both color AND text label.

prefers-reduced-motion respected globally. All durations to 0ms.

Keyboard reachable. Everything clickable is focusable. Tab order matches visual order.

---

## Responsive

**All breakpoints:** `CheckCard` rows render as a single stacked column. Row layout is identical at every viewport (full width, column-aligned). `UrlInput` full-width on mobile, hero-width on desktop. `VerdictBanner` full-width. Timeline hidden below 1024px.

No horizontal scroll on any breakpoint. No hamburger menus (there is no menu).

---

## Deferred (Sprint 3+)

These are OUT of Sprint 2 scope. Documented here so we do not accidentally drift into them:

URL persistence (?check=<uuid> → replay on mount → shareable links). Phase 20 stretch if time permits. ~15 lines thanks to existing SSE replay from DB.

Dark/light toggle. Dark only for Sprint 2.

Settings page.

History view (list of past checks).

Multi-URL comparison.

Export to PDF or markdown.

Custom hypothesis weights.

Timeline strip on mobile (Sprint 2 hides it).

---

## Design History

- **Sprint 2, Phase 17 → 17.5 — CheckCard layout reversal.** Initial implementation followed this doc's 5-across grid spec. Visual review at Phase 17.3 rejected it: 200px-wide cards crowded "WEBSOCKET" against the status dot, payloads overflowed horizontally, and the overall composition read as a spreadsheet rather than a diagnostic instrument. Replaced with full-width stacked rows (column-aligned: icon | name | status | latency | chevron). The row variant reads like a terminal table, supports full-width payload expansion without horizontal scroll, and eliminates the density-vs-legibility tension. **Lesson for future components: card grids at >4-across are hostile to dense data. Prefer stacked rows for diagnostic output.**

- **Sprint 2.5, Phase 19 — Payload visualizer rewrite.** The Sprint 2 MVP rendered payloads as `JSON.stringify(payload, null, 2)` in a `<pre>` block. A design review identified this as the "raw JSON dump cop-out" — a diagnostic tool's job is to *synthesize* telemetry into cognitive models, not make users read curly braces, quotation marks, and commas. Phase 19 replaces the JSON dump with per-module visualizers that extract the important signals: DNS consensus status and resolver comparison, TLS certificate expiry as a visual gauge, Headers triage by severity. Raw JSON is preserved as an opt-in toggle (Phase 19.5) for reproduction cases, but no longer the default. **Lesson for future work: raw data dumps are never a substitute for synthesis. If a screen requires scrolling to understand, the design has failed.**

---

## What This Design Is NOT

Not a dashboard. No metrics tiles, no charts, no "all systems" indicators.

Not a monitor. No scheduling, no background checks, no "watch this URL."

Not multi-page. One route /. Eight states.

Not a marketing site. No hero illustrations, no feature cards, no testimonials, no pricing.

No auth, no accounts, no teams, no share. All Sprint 3+.

No emojis, no mascots, no illustrations. Ever.

No gradients on cards. Only on the verdict banner. Exactly once.

No shadows on cards. 1px borders only.

No glassmorphism. Ever.

No dark/light toggle.

No sound.

No skeleton loaders except in the verdict slot reservation.

Last updated: Sprint 2 start, before Phase 13. This document is the contract for every phase from 13 onwards. A component or interaction not specified here does not exist. Add to the doc, then build it — not the reverse.