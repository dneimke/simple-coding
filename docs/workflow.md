# Asynchronous Dispatch Workflow

Human-facing guide to how this repository uses Two-Phase Asynchronous Dispatch to eliminate "glue toil" in AI-assisted engineering. Operational agent rules live in [`AGENTS.md`](../AGENTS.md).

## Operating Philosophy: Eliminating "Glue Toil"

The hidden tax of AI-assisted engineering is **"glue toil"**: spending 45 minutes acting as middleware—typing long problem descriptions, debating layout in chat, refreshing dev servers, clicking through 4 screens to reproduce state, and manually testing edge cases.

We split work into **Two-Phase Asynchronous Dispatch** via the global `ux-dispatch` plugin:

1. **Phase 1: Interactive UX Authority (`/ux-contract`)** — Drop a 2-second screenshot, question, or rough idea. The agent inspects current visual snapshots, challenges the idea against personas and push-back rules, grills you on edge cases via low-friction multiple-choice options, and locks a **5-Part Dispatch Contract** without touching production code.
2. **Phase 2: Autonomous Execution (`/ux-ship`)** — Once the contract is locked, dispatch `/ux-ship` and step away. Return to an open Pull Request with **green deterministic tests**, **automated visual snapshots**, and **clean guardrail audits** ready for a fast review and merge.

### Measuring Cycle Latency via Git Branches

Do not track time manually. Measure **Cycle Latency** via Git branches:
- Always branch from `origin/main` using `feature/<short-name>`.
- The delta between first commit/dispatch and merged PR represents end-to-end cycle time.

## The 4-Step Optimization Blueprint

1. **Input Optimization (The "Screenshot Drop")** — Skip three-paragraph layout essays. A visual snippet, circled screenshot, or raw bullet list feeds directly into triage (`a → b → c`).
2. **Design Tokens (Zero UI Debate)** — Strict design tokens in `src/styles.css` and [`docs/design-language.md`](design-language.md). Semantic classes (`btn-blue`, `team-color-*`, `--touch-min`) are protected.
3. **Test-First Handoff (Prevent Code Drift)** — Logic, state, and DOM changes begin with a failing Jest test in `tests/`. The task is finished when `npm test` and `npm run guardrails` are green.
4. **Verification Optimization (Seeded URLs & Automated Visual Demos)** —
   - **Direct Seeded URLs:** Query parameters (`?mock=active`, `?mock=sample`, `?seed=sample`) instantly initialize application state without clicking through setup modals or menus.
   - **Automated Visual Snapshots:** `npm run test:visual` (supports `--filter <pattern>` and `--list`) executes headless Chromium via Playwright, generating viewport-clipped mobile (`390x844` fold proof) and desktop (`1280x800`) screenshots into `.visual-proof/`.
