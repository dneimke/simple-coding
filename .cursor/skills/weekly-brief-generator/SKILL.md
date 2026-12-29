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

4. **Grill on Product Story & Framing (`ask_question`):**
   - Unless the user already spelled out all details, ask **2–4 quick, high-signal questions** via `ask_question` (with `(Recommended)` options) to surface nuances that code inspection alone misses:
     - **Target format (`portrait` vs `portrait-desktop`):** Explicitly confirm whether the reel should be recorded in `portrait` (`390×844` mobile phone bezel) or `portrait-desktop` (`1280×800` desktop bezel with pan/zoom)—never guess silently.
     - **What's automatic vs. manual:** Ensure the Hook captures what the system generates or infers automatically.
     - **Non-obvious control intent:** Clarify buttons whose real purpose goes beyond their tooltip (e.g., `Flag` = train the system, `Download` = export metadata for automated clipping).
     - **Dwell time, empty states & pronunciation:** Confirm which sections need extra screen time, which empty/unseeded elements to skip, and any new acronyms (`KPIs`, etc.) to add to `scripts/video/generate-voiceover.mjs`.

5. **Author `briefs/weekly/YYYY-MM-DD-<slug>.md`:**
   - **Choose `Format` (`portrait` vs `portrait-desktop`):**
     - Default to `portrait` (`390×844` mobile) for sideline/mobile workflows.
     - Use `portrait-desktop` (`1280×800` desktop inside the `1080×1920` Reel canvas) when the user asks for desktop mode or when the feature is desktop-first (e.g., `spikes/sequences/`, multi-pane Match Review / Video Coding, dense tables or timelines).
     - For `portrait-desktop`, include a **Zoom** hint per shot (`1.5–1.8` to pan/zoom onto the active button, card, or table row so it reads clearly on a phone, or `1.0` for brief full-screen context).
   - Keep `Title` short and punchy (it appears as the subtitle under `SIMPLE CODING` on both the Intro and Outro cards).
   - **Helpful Instructor Voice (`Narration`):** Write each shot's `Narration` as a natural, helpful instructor explaining **what** we are doing and **why** it matters on the sideline (e.g., *"Next, we'll set up our two teams so every event tag is automatically prefixed and colour-coded."*), using canonical product names (`Simple Board configuration`, etc.) and keeping total runtime under `60s`.
   - **Punchy On-Screen `Caption`:** Keep `Caption` to ≤ 8 words so it fits cleanly in the `820px` caption bar.
   - End with a clear **Outro / Payoff** (e.g., opening `Log → Recent`, `Statistics`, or `Presentation Mode` to show the result).

6. **Handoff:**
   - Present the saved brief path and offer to run the `video-producer` subagent (`.cursor/skills/video-producer-instagram/SKILL.md`) to render `output/clips/YYYY-MM-DD-<slug>-reel.mp4`.
