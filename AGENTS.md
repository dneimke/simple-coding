# Field Hockey Event Tracker — Agent Context

Static client-side web app (`src/index.html`, `src/timeline-video.html`, ES6 modules, Tailwind for layout/spacing, semantic CSS tokens in `src/styles.css`, Jest tests in `tests/`, Playwright visual verification in `scripts/visual-snapshot.js`).

---

## Product Gate (Binding)

simple-coding exists to remove three operational frictions (full rationale: [`docs/core-friction-points.md`](docs/core-friction-points.md)).

**If a change does not reduce one of these three frictions, do not implement it.** Name the friction before writing code, a board configuration, or a dispatch contract.

| Friction | Bottleneck to remove | Target |
| :--- | :--- | :--- |
| **1. Game setup divergence** | New teams and separate paths for live sideline coding vs. MP4 coding | Teams defined once, quick selectors, one clock engine for live time and video time |
| **2. Two-pass coding slog** | A required second pass for zones, ball origins, and tactical modifiers | Single-pass compound tags (chorded keys, a short modifier overlay, inferred state) |
| **3. Post-match assembly** | Manual in/out points, clip sizing, and rendered exports (~45 min) | Lead/lag sized at tag time; presentation mode seeks a filtered playlist in the browser |

**Four non-negotiable invariants:** client-side state with Sportscode XML fidelity, zero-render presentation, critical tags in ≤ 3 taps or keystrokes without modal lockup, and explicit separation of video scrubber time from the quarter match clock.

**In scope without a new friction win:**
- Bugfixes or refactors that restore an invariant or repair a regression in an existing solution to one of the three frictions (still name the friction or invariant).
- Requested repo hygiene (CI, test reliability, tooling, docs, and agent rules) that adds no user-facing product scope.
- `Continue coding` stays available to finish an unfinished quarter or add a targeted coach tag, without justifying a mandatory second labeling pass (Friction 2).

---

## Workflow & Gates

- **Two-Phase UX Dispatch** (global `ux-dispatch` plugin; human guide in [`docs/workflow.md`](docs/workflow.md)):
  1. **(a–c) Phase 1 (`/ux-contract`)**: Contextualize persona & journey → audit `.visual-proof/*.png` and code → enforce push-back rules, grill blind spots via `ask_question`, and lock a 5-Part Dispatch Contract without editing production code.
  2. **(d) Phase 2 (`/ux-ship`, or `.cursor/skills/board-config-generator/SKILL.md` for config-only asks)**: Branch from `origin/main` as `feature/<short-name>`, implement test-first, run scoped visual proof + mandatory vision self-audit, pass `npm test` and `npm run guardrails` (plus `npm run test:perf` for DOM/rendering changes), and open a PR.
- **PR Review Gate**: When reviewing a pull request or addressing review comments, follow [`REVIEW.md`](REVIEW.md).

---

## Personas & Non-Negotiable Quality Bars

| Persona | Setting & Attention | Core Goal | Non-Negotiable UX & Quality Bar |
| :--- | :--- | :--- | :--- |
| **1. Dedicated Analyst** | Video tower / tech bench (phone, tablet, or laptop); laptop post-match. **100% focused on coding**; fluent in shorthand (`BS1`–`4`, `BW`, `A25E`, `CE`, `ASC`, `APS`). | Code high-density spatial/tactical events across back-to-back games; export Sportscode XML to **MyVA / Hudl Sportscode**. | • Clock runs continuously with the camera and survives reloads (`draftService`).<br/>• `Complete` saves to `Saved Games` and immediately resets `Event Capture` (remembering team codes/colours) for the next match.<br/>• Sportscode XML preserves per-button `lead`/`lag` clip windows.<br/>• Multi-pass & ad-hoc coding: `Continue coding` resumes games in video tagging at `1x`/`1.5x`/`2x` to finish quarters or add targeted coach tags without losing prior events or team metadata. |
| **2. Bench Coach / Manager** | Dugout (phone one-handed or tablet) in outdoor sun/weather. **Split attention** (managing subs, cards, players). | Log events by **eyes-on-pitch spatial memory**, glance down to verify, and recover from mis-taps immediately. | • Buttons never shift position mid-game.<br/>• High-contrast outdoor legibility; touch targets $\ge 44\text{px}$ (`--touch-min`).<br/>• Clock bar shows `Last: <Event> · mm:ss` for 0.5s verification.<br/>• 1-tap `Undo` (`Ctrl+Z`) and `Log → Recent` delete while clock runs. |
| **3. Drafted Helper** | Sideline/stands (phone portrait). Injured player or volunteer **handed a phone 5 mins before pushback**. | Capture core match events (`A25E`, `CE`, `SHOT`, `PC`, `GOAL`, `CARD`) without messing up. | • Must be able to code without learning cryptic analyst shorthand or tracking dual sticky state (zones `1`–`4` + shared team toggle) during fast transitions. |
| **4. Self-Sufficient Head Coach** | **Halftime (2 mins):** glances at coder's device.<br/>**Post-match (15 mins):** laptop + projector in `Match Review`. | Validate halftime gut feel; turn exported XML + match MP4 into **6–10 starred teaching clips** in under 15 minutes. | • `Log → Statistics` must answer Team 1 vs Team 2 (`A25E`, `CE`, `SHOT`, `PC`, `GOAL`) at a glance.<br/>• `Match Review` (`timeline-video.html`) must filter events, seek accurately to the start of the play (`time - lead`), align with video, and step through `★ Favorites` in **Presentation Mode**. |

---

## Core Journeys, Deep Links & Seeded URLs

| Journey | Direct View URL | Instant Mock / Seed URL | `--filter` Keys (`npm run test:visual -- --filter <key>`) | Behavior |
| :--- | :--- | :--- | :--- | :--- |
| **1. Live Capture** | `index.html#event-capture` | `index.html#event-capture?mock=active` | `live-capture`, `chord`, `team-setup` | Boots with 4 logged events, timer at 07:05, FIRE vs TIGERS teams loaded. |
| **2. In-Game Log** | `index.html#log` | `index.html#log?mock=active` | `in-game-log` | Shows live recent events, undo/delete tabs without needing to click Start. |
| **3. Saved Games** | `index.html#saved-games` | `index.html#saved-games?mock=sample` | `saved-games`, `dropdown`, `cloud-sync`, `continue-coding`, `append-xml` | Seeds sample game into storage so cards and export/review actions are live. |
| **4. Saved Game Log** | `index.html#log/<id>` | `index.html#log/sample-game` | `saved-game-log` | Read-only match log for `sample-game` (auto-seeded if missing). |
| **5. Match Review** | `timeline-video.html?game=<id>` | `timeline-video.html?game=sample-game&mock=sample` | `match-review`, `video-url`, `sweep`, `alignment`, `presentation`, `playlist` | Loads timeline with 8 tactical events, favorites, and video player UI. |
| **6. Configuration** | `index.html#configure` | `index.html#configure` | `configure`, `board-import` | Visual button board customizer with protected templates and optional JSON view. |
| **7. Video Coding / Continue Coding** | `timeline-video.html?game=<id>&mode=tag` | `timeline-video.html?game=sample-game&mock=sample&mode=tag` | `video-coding`, `video-new-match`, `video-zone`, `chord` | Boots into Focus Tagging Mode with video player, 1-tap quick tags, speed controls, and auto-save enabled. |
| **8. Help & Sequence Trial** | `index.html#help`, `spike/sequences/` | `index.html#help`, `spike/sequences/` | `help`, `help-jump`, `sequences`, `nav-menu` | Coding mode guides, anchor jumps, and attacking sequence clip-list exports. |

---

## Push-Back Rules (Enforce in Step `c`)

1. **Eyes-on-pitch rule**: Push back on any change that adds taps, confirmation dialogs, or layout shifts during live event capture.
2. **Config over code**: If a tracking requirement can be solved by a JSON board configuration (`rowDefs`, `zones`, `team`, `lead`/`lag`), use `board-config-generator` instead of adding application code.
3. **Persona isolation**: Never degrade the *Drafted Helper* or *Bench Coach* experience to serve an *Expert Analyst* edge case—isolate advanced complexity behind named board configurations or progressive disclosure.
4. **Protected contracts**:
   - Never rename board colour classes (`btn-blue`, `btn-red`, `btn-green`, `btn-yellow`, `btn-orange`, `btn-gray`) or `team-color-*`.
   - Never break `localStorage` keys (`fieldHockeyGames_v1`, `fieldHockeyConfig_v1`, `fieldHockeyNamedConfigs_v1`, `fieldHockeyCaptureDraft_v1`, `fieldHockeyCloudSync_v1`) or Sportscode XML `<ALL_INSTANCES>` / `<ROWS>` structure (see `docs/feat/cloud-sync/spec.md`).
   - Follow [`docs/design-language.md`](docs/design-language.md) for all UI changes (tokens in `src/styles.css`, Tailwind for layout/spacing only).

---

## Execution Protocol (Non-Negotiable)

1. **Trace `Tap 1 → Tap 2 → Tap 3` First**: Never implement an entry button without implementing the complete interactive flow behind it. The target user must never hit a technical dead-end or raw JSON fallback mid-journey.
2. **Zero Developer Jargon in UI**: User copy must never mention `localStorage`, `JSON`, `factory default`, or internal state mechanics.
3. **Test-First State Logic**: Pure state helpers and storage contracts must be verified via unit tests (`npm test`) before UI handoff.
4. **Scoped Multi-State Visual Proof**: `npm run test:visual -- --filter <journey>` must capture every interactive state of the target flow in `.visual-proof/*.png` (desktop + `390x844` viewport-clipped mobile)—never just the static initial route.
5. **Mandatory Vision Self-Audit**: Passing `npm run test:visual` with exit code `0` is NOT completion. Open and inspect every `.visual-proof/*.png` generated for the target journey with `read_file` before replying. If primary actions are cut off below the `390x844` mobile fold, classes are unstyled, banners duplicate badges, or developer jargon is visible, fix it yourself before handing the turn back.

---

## UX Dispatch Bindings

- **Product Gate & Personas**: Reduce one of the three operational frictions in [`docs/core-friction-points.md`](docs/core-friction-points.md) (1. Game setup divergence, 2. Two-pass coding slog, 3. Post-match assembly) for Dedicated Analyst, Bench Coach / Manager, Drafted Helper, and Self-Sufficient Head Coach; enforce Eyes-on-pitch, Config over code, Persona isolation, and Protected contracts above.
- **Design System**: [`docs/design-language.md`](docs/design-language.md) and semantic CSS tokens in `src/styles.css` (Tailwind for layout/spacing only).
- **Seeded URLs**: `index.html#event-capture?mock=active`, `index.html#log?mock=active`, `index.html#saved-games?mock=sample`, `index.html#log/sample-game`, `timeline-video.html?game=sample-game&mock=sample`, `timeline-video.html?game=sample-game&mock=sample&mode=tag`, `index.html#configure`, `index.html#help` (seeded via `src/utils/seedData.js`).
- **Security & Protected Paths**: Reuse `escapeXml` (`src/utils/formatUtils.js`) and avoid unsafe raw HTML interpolation; never modify `.github/`, `.env*`, `package-lock.json`, `localStorage` storage keys, Sportscode XML schema, or `btn-*` / `team-color-*` contract classes unless explicitly authorized in the contract.
- **Test Command**: `npm test` (plus `npm run test:perf` for DOM/rendering changes)
- **Visual Snapshot Command**: `npm run test:visual -- --filter <key>` (outputs to `.visual-proof/`, supports `--list`)
- **Guardrails Command**: `npm run guardrails` (`npm run typecheck && npm run audit`, matching `.github/workflows/ci.yml`)
