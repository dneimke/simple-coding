---
name: async-ux-pipeline
description: >-
  Phase 2 Autonomous Execution Pipeline. Takes a locked 5-Part Dispatch Contract from
  /ux-design (or a self-contained fix), branches cleanly from origin/main, implements
  changes test-first, proves multi-state flows with scoped Playwright visual snapshots
  and mandatory vision self-audit, runs CI-parity guardrails, and ships a pull request.
---

# Autonomous UX & Verification Pipeline (Phase 2)

Never optimize merely for "making the static screen pass tests." Optimize for the target persona completing their actual job from Tap 1 to completion without human QA intervention.

## Context & Progressive Disclosure

Workspace rules already load `AGENTS.md` and `docs/core-friction-points.md` automatically—do **not** re-read them unconditionally:
- **Fast Path (5-Part Dispatch Contract already locked in conversation):** Skip re-reading `AGENTS.md`, `docs/core-friction-points.md`, and [`dispatch-contract.md`](./references/dispatch-contract.md). Only read `docs/design-language.md` if adding or modifying markup/CSS classes not already specified in Part 3 of the contract.
- **Cold Path (Invoked directly without a prior `/ux-design` contract):** Read [`./references/dispatch-contract.md`](./references/dispatch-contract.md) (canonical seeded URLs, `--filter` keys, and 5-Part Contract schema) and `docs/design-language.md` before changing markup, CSS, or JavaScript.

---

## Stage 1: Contract Check & Pre-Flight Branch Hygiene

1. **Contract Check**:
   - **If a 5-Part Dispatch Contract is already locked (from [`/ux-design`](../ux-design/SKILL.md))**: Do not re-interview the user. Proceed straight through **Pre-Flight → Stage 5** autonomously so the user can step away.
   - **If invoked directly without a locked contract**:
     - **Inspect Current Visual & Code State**: Check existing `.visual-proof/<journey>*.png` (`read_file`) or generate fresh ones via `npm run test:visual -- --filter <journey>`, and inspect relevant `src/` files so you never design blind.
     - **Product Gate**: Name the friction in `docs/core-friction-points.md` this change reduces (or the invariant/regression it repairs). If none, stop before touching `src/` or `tests/`.
     - **Evaluate Push-Back Rules & Personas**: If the request has unvalidated UX trade-offs, violates an `AGENTS.md` push-back rule, or has a `Tap 2` product fork, pause and run the [`/ux-design`](../ux-design/SKILL.md) grill (`ask_question`) **before** touching `src/` or `tests/`.
     - **Self-Contained Bug/Polish**: If unambiguous, output the canonical **5-Part Dispatch Contract** from [`./references/dispatch-contract.md`](./references/dispatch-contract.md) and proceed autonomously.
2. **Pre-Flight Git Branch (Before Editing Code)**:
   - Run `git status --short --branch` to ensure you do not piggyback onto an unrelated feature branch or edit on `main`.
   - Unless already on the dedicated `feature/<short-name>` branch for this contract with a clean base, fetch and branch from `origin/main`:
     `git fetch origin main && git switch -c feature/<short-name> origin/main`

## Stage 2: Design Tokens, Ergonomics & Copy Hygiene

Follow `docs/design-language.md`:
1. **Primary Actions Above the `390x844` Fold**: Primary workflow CTAs must be visible without scrolling past dense boards or long lists on a `390x844` mobile viewport. Touch targets >= 44px (`--touch-min`).
2. **Verified Styling**: Only use semantic CSS classes/tokens from `src/styles.css` (`btn-blue`, `team-color-*`, `--touch-min`) and Tailwind for layout/spacing only. Never leave unstyled elements or duplicate status chrome (e.g., a badge and banner repeating the same sentence).
3. **Zero Implementation Leakage**: Never expose developer jargon (`localStorage`, `JSON`, `factory default`, `schema`, `state`) in user-facing copy.

## Stage 3: Test-First State Verification

1. Write or update deterministic unit/state tests in `tests/` (with fake timers where applicable) covering the full state transition before or alongside UI changes.
2. Run `npm test` — all unit tests and sequence checks must exit `0` before visual verification.

## Stage 4: Scoped Multi-State Visual Proof & Mandatory Vision Self-Audit

Never ask the user to manually click through localhost, and never treat `npm run test:visual` exit code `0` as completion.

1. **Run Scoped Visual Snapshots (`--filter`)**:
   - Discover suite/screen keys via `npm run test:visual -- --list` (or [`./references/dispatch-contract.md`](./references/dispatch-contract.md)).
   - Run `npm run test:visual -- --filter <pattern>` (comma-separated for multiple suites, e.g., `--filter match-review,playlist`).
   - When adding a new multi-step interactive flow, add or extend a suite in `scripts/visual-snapshot.js` so each step (`step1`, `step2`, etc.) is captured on both `mobile` (`390x844` viewport-clipped) and `desktop` (`1280x800`).
2. **Mandatory Scoped Multimodal Self-Audit (`read_file`)**:
   - Inspect **every PNG listed under `Generated files in .visual-proof/:`** from your scoped `--filter` run (matching Part 5 of the Dispatch Contract) using `read_file`. Do not glob all historical files in `.visual-proof/`.
3. **Self-Reject & Fix Before Handoff**:
   - Note that `*-mobile.png` snapshots are viewport-clipped to `390x844` by default: **if a primary CTA is cut off or absent in `*-mobile.png`, it failed the mobile fold gate**.
   - Also reject unstyled classes, overlapping elements, redundant banners/badges, or developer jargon. Fix the code and re-run `npm run test:visual -- --filter <pattern>` before advancing.

## Stage 5: CI-Parity Guardrail Gate & Pull Request

Every change ships through a pull request. Never commit or push to `main`.

1. **Local Pre-PR Guardrail Gate (Match CI locally)**:
   - Run `npm run guardrails` (`npm run typecheck && npm run audit` via `fallow audit --base origin/main`) — fix any TypeScript/JSDoc errors, introduced dead code, duplication, or complexity violations locally before pushing.
   - If the change touches `src/index.html`, `src/timeline-video.html`, or event/timeline DOM rendering, also run `npm run test:perf` to verify 500/1,000-event paint/sync latency and DOM node invariants.
2. **Commit & Open Pull Request**:
   - Commit on `feature/<short-name>` with a concise message describing the user benefit (never commit untracked `.visual-proof/` artifacts or stray `diff.png` changes unless requested).
   - Push the branch and open a PR against `main` via `gh pr create` covering: *Persona & Friction Served*, *What Changed*, *Behaviour Preserved*, and *Verification* (unit tests, guardrails, and audited `.visual-proof/*.png` states).
3. **Concise Handoff**: Present a `<10-line` summary citing the PR URL, passing gates, and exact `.visual-proof/*.png` filenames audited.
