# 5-Part Dispatch Contract & Seeded URLs Reference

Canonical schema shared by [`/ux-design`](../../ux-design/SKILL.md) (Phase 1) and [`/async-ux-pipeline`](../SKILL.md) (Phase 2).

## Direct Seeded URLs

| View | Direct Seeded URL | State Loaded | `--filter` Suite / Screen Key |
| :--- | :--- | :--- | :--- |
| **Event Capture (Active)** | `index.html#event-capture?mock=active` | In-progress timer at 07:05, FIRE vs TIGERS, 4 logged events | `live-capture`, `chord` |
| **Event Capture (Team Setup)** | `index.html#event-capture` | Idle capture screen & team setup modal | `team-setup` |
| **In-Game Log (Active)** | `index.html#log?mock=active` | Live recent log with delete/undo enabled | `in-game-log` |
| **Saved Games (Matches Hub)** | `index.html#saved-games?mock=sample` | Saved games list pre-populated with sample game | `saved-games`, `dropdown`, `cloud-sync`, `continue-coding`, `append-xml` |
| **Saved Game Log** | `index.html#log/sample-game` | Read-only match timeline & statistics | `saved-game-log` |
| **Match Review** | `timeline-video.html?game=sample-game&mock=sample` | Synchronized timeline, video UI, alignment, sweep & playlists | `match-review`, `video-url`, `sweep`, `alignment`, `presentation`, `playlist` |
| **Video Coding / Continue Coding** | `timeline-video.html?game=sample-game&mock=sample&mode=tag` | Focus Tagging Mode with 1-tap quick tags, zones & speed controls | `video-coding`, `video-new-match`, `video-zone`, `chord` |
| **Configure** | `index.html#configure` | Visual button board customizer & templates | `configure`, `board-import` |
| **Help** | `index.html#help` | Coding modes & anchor navigation | `help` |
| **Sequence Trial** | `spike/sequences/` | Attacking sequences & FFmpeg clip list export | `sequence` |

---

## 5-Part Dispatch Contract Template

```markdown
### 5-Part Dispatch Contract: <Feature / Bug Title>

#### 1. Goal, Target Persona & Seeded Journey
- Target Persona & User Impact: Who this serves and the operational benefit.
- Friction Served: Friction 1 (game setup), Friction 2 (single-pass tagging), or Friction 3 (zero-render review) — or name the invariant/regression being repaired.
- Journey & Seeded URL: Exact route from the table above (e.g., `index.html#event-capture?mock=active`).
- Push-Back Triage: Confirmation that the Product Gate, Eyes-on-Pitch, Persona Isolation, and Config-over-Code rules were validated.

#### 2. Locked 3-Tap Sideline Journey
- Tap 1 (Entry): Exact element, placement above the `390x844` mobile fold, touch target >= 44px (`--touch-min`), and `src/styles.css` classes.
- Tap 2 (Action): Interaction mechanics, instant visual feedback, and 1-tap undo/escape path (`Ctrl+Z` / cancel).
- Tap 3 (Outcome): State persistence (`localStorage` draft/game) and < 0.5s non-blocking visual confirmation.

#### 3. Component & State Architecture
- Target Files: Exact paths to touch in `src/`, `src/styles.css`, and `tests/`.
- Design Tokens & Styling: Semantic classes (`btn-*`, `team-color-*`), `--touch-min`, Tailwind for layout/spacing only.
- Invariants & Protected Contracts: Storage keys (`fieldHockeyGames_v1`, `fieldHockeyCaptureDraft_v1`, etc.), Sportscode XML schema (`<ALL_INSTANCES>`, `<ROWS>`), and zero developer jargon in UI copy.

#### 4. Sideline Edge Cases & Traps
- Environmental & Hardware: Sunlight contrast, `390px` portrait viewport fold constraint, rapid multi-tap prevention.
- Resilience: Mid-quarter page reload/camera clock survival, offline handling, empty state behavior.
- Traps to Avoid: Specific layout shifts, scroll-depth traps, or duplicate status chrome (banner + badge repeating text).

#### 5. Acceptance Criteria & Visual Proof Matrix
- Deterministic Unit Tests: Specific test assertions to write first in `tests/` (`npm test`).
- Visual Proof Filter & Files: Scoped command (`npm run test:visual -- --filter <pattern>`) and exact `.visual-proof/*.png` filenames (mobile + desktop) to inspect via `read_file`.
- Acceptance Criteria (Gherkin): 2–3 Given/When/Then scenarios covering the primary path and recovery/undo.
```
