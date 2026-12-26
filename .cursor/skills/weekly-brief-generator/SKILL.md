---
name: weekly-brief-generator
description: Generates a structured weekly Instagram Reel brief in briefs/weekly/YYYY-MM-DD-feature.md from a feature idea, PR, or commit, aligned with context/brand.md and AGENTS.md product frictions. Use when asked to draft, plan, or generate a weekly feature brief for a demo video.
---

# Weekly Brief Generator

Create a concise, shoot-ready Markdown brief in `briefs/weekly/YYYY-MM-DD-<slug>.md` so the `video-producer` subagent can turn it into a 9:16 Instagram Reel (`1080×1920`, `< 60s`).

## Workflow

1. **Read Brand & Template:**
   - Read [context/brand.md](context/brand.md) for intro/outro hierarchy, tone, and `< 60s` (`3–5` shots) constraints.
   - Read [briefs/weekly/_template.md](briefs/weekly/_template.md) for the exact Markdown structure.

2. **Align with Product Gate (`AGENTS.md`):**
   - Identify which core friction the feature reduces:
     1. *Game setup divergence* (one-time team setup, unified live/video clock)
     2. *Two-pass coding slog* (single-pass compound tags, chorded keys, inferred state)
     3. *Post-match assembly* (lead/lag at tag time, zero-render Match Review presentation)
   - Frame the **Hook** around the concrete sideline or coaching time saved.

3. **Verify Live UI & Selectors:**
   - Inspect the target view (`src/index.html`, `src/timeline-video.html`, or component JS) before writing selector hints.
   - Never invent selectors or UI copy that doesn't exist in the app.

4. **Author `briefs/weekly/YYYY-MM-DD-<slug>.md`:**
   - Keep `Title` short and punchy (it appears as the subtitle under `SIMPLE CODING` on both the Intro and Outro cards).
   - Keep each shot's `Narration` to 1 short spoken sentence (~1.5–2.5s) and `Caption` to ≤ 8 words so it fits cleanly in the `820px` caption bar.
   - End with a clear **Outro / Payoff** (e.g., opening `Log → Recent`, `Statistics`, or `Presentation Mode` to show the result).

5. **Handoff:**
   - Present the saved brief path and offer to run the `video-producer` subagent (`.cursor/skills/video-producer-instagram/SKILL.md`) to render `output/clips/YYYY-MM-DD-<slug>-reel.mp4`.
