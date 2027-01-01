---
name: video-producer-instagram
description: Produces vertical 9:16 (1080x1920, 30fps, under 60s) Instagram-ready feature demo reels from a weekly Markdown brief using the existing Playwright + Neural TTS + Remotion pipeline. Use when asked to produce a weekly reel, convert a brief in briefs/weekly/ into a vertical demo video, or run the Video Producer subagent.
---

# Video Producer (Instagram 9:16 Reels)

Produce polished, vertical `1080×1920` (`30fps`, `< 60s`) feature reels from a short weekly Markdown brief without cluttering the main chat.

## Studio Architecture (Reuse Existing Pipeline)

Do **not** create parallel capture or FFmpeg scripts. Use the repo's declarative pipeline:

1. **Human Brief**: `briefs/weekly/YYYY-MM-DD-feature.md` (authored from `briefs/weekly/_template.md`).
2. **Journey Manifest**: `scripts/video/journeys/<id>.json` (validated against `scripts/video/journeys/journey.schema.json`, `"format": "portrait"` for mobile or `"portrait-desktop"` for desktop-in-Reel).
3. **Voiceover**: `scripts/video/generate-voiceover.mjs` (ElevenLabs if configured in `.env`/`.env.local`, automatic fallback to `msedge-tts` `en-AU-WilliamNeural`).
4. **Playwright Capture**: `scripts/video/run-journey.spec.ts` (`390×844` @ `2x` for `portrait`, `1280×800` @ `2x` for `portrait-desktop`, `#agent-cursor` tap ring, `telemetry.json` synced to `durations.json` with `~0.4–0.6s` post-tap breathing room).
5. **Remotion Composition**: `scripts/video/remotion/JourneyVideo.tsx` (`1080×1920`, `30fps`, shrunk phone/desktop bezel, Instagram safe-zone framing, branded hook intro + outro card).
6. **Build & Export**:
   ```bash
   node scripts/video/build-journey.mjs scripts/video/journeys/<id>.json --out output/clips/YYYY-MM-DD-feature-reel.mp4
   ```
   - Raw intermediates (`raw-capture.webm`, `voiceover.mp3`, `telemetry.json`, `durations.json`, `frames/`, `final.mp4`) stay in gitignored `artifacts/video/<id>/`.
   - Final deliverables go to gitignored `output/clips/YYYY-MM-DD-feature-reel.mp4` and its companion Instagram caption `output/clips/YYYY-MM-DD-feature-reel.txt`.

## 9:16 Instagram Reel Safe-Zone & Branding Rules

Follow [context/brand.md](../../../context/brand.md) for all visual and copy standards. In `JourneyVideo.tsx` (`portrait` format):
- **Top Safe Zone (`0–165px`)**: Reserved clear of the Reels header/camera UI (`headerMarginTop: 165`).
- **Bottom Safe Zone (`1520–1920px`)**: Reserved clear of the Instagram account handle, caption, audio ticker, and progress bar.
- **Right-Side Action Margin**: Caption bar width is `820px` centered (`130px` margins on left and right) so text never collides with Like/Comment/Share icons.
- **Viewport Framing (`portrait` vs `portrait-desktop`):**
  - `portrait` (`390×844` @ `2x`) renders at `1.0x` inside the `508×1100` bezel (`JourneyVideo.tsx` enforces `scale = 1` for `portrait`) so 100% of the mobile UI, modal edges, and outer buttons fit without horizontal clipping.
  - `portrait-desktop` (`1280×800` @ `2x`) renders inside a `920×575` centered desktop bezel in the `1080×1920` safe zone with dynamic pan-and-zoom (`resolveCameraState`): use `zoom: 1.0` for full-width rows, toolbars, cards, and open menus/popovers (higher zoom clips both edges), and reserve `zoom: 1.3–1.6` for compact, localized controls (e.g., a single modal or sidebar cluster).
- **Brisk Pacing (`25–35s` target, max `60s`)**: Keep spoken narration to `10–15` words (`~3–4.5s`) per beat in helpful instructor style, with `~0.4–0.6s` post-tap settle (`postHoldMs: 450–600`) and a `2.5s` (`75`-frame) dynamic outro (zooms/blurs the final phone bezel, fades out the bottom caption bar, and overlays `SIMPLE CODING`, payoff, CTA, and `matchlib.com` pulled from `context/brand.md`).
- **Tap Highlights, Follow-Ups & Exact Labels**: Tap highlights auto-fade `0.55s` after `clickCompleteSec` (unless `keepHighlightAfterClick: true`) so rings never linger over state-changed buttons. Whenever a step clicks a trigger to open a menu or popover, add a `focus` entry in `followUpActions` targeting the opened menu/popover itself (with `"scrollIntoView": "center"` and a narration-matched `preClickHoldMs`) so the highlight wraps the revealed UI rather than staying on the trigger button. Narration/captions must match exact live button labels (e.g., `Start Clock`).

## Instagram Caption Output

Whenever a reel is produced, write a ready-to-paste caption to `output/clips/YYYY-MM-DD-feature-reel.txt` (gitignored) following [context/brand.md](../../../context/brand.md) voice and terminology rules:
- **Hook:** 1 short, conversational line explaining the sideline/coaching benefit.
- **Steps:** Numbered summary (`1️⃣`–`5️⃣`) of the demonstrated workflow using exact in-app button/view labels (zero developer jargon).
- **Payoff & CTA:** 1-line payoff + `Try it free at matchlib.com (link in bio).`
- **Hashtags:** Core tags (`#FieldHockey #HockeyCoaching #VideoAnalysis #SportsAnalytics #PerformanceAnalysis #SimpleCoding #Sportscode`) plus 2–3 feature-specific tags.

## Subagent Workflow (Video Producer)

When delegating to a **Video Producer** subagent (`invoke_subagent` with `TypeName: "self"` or `"Video Producer"`):
1. Read `briefs/weekly/YYYY-MM-DD-feature.md`.
2. **Verify Live Selectors**: Inspect `src/index.html`, `src/timeline-video.html`, or component JS before writing any selector—never guess selectors.
3. Author `scripts/video/journeys/<id>.json` matching the brief's `Format` (`"portrait"` or `"portrait-desktop"`), `seedState`, concise `hookNarration`, `3–5` steps (`postHoldMs >= 480`, and `zoom: 1.5–1.8` on detail shots when using `"portrait-desktop"`), and `outroNarration`.
4. Run `node scripts/video/build-journey.mjs scripts/video/journeys/<id>.json --out output/clips/YYYY-MM-DD-feature-reel.mp4`.
5. **Mandatory Visual Verification**: Open `artifacts/video/<id>/frames/*.png` with `read_file` and verify:
   - [ ] Audio & beat sync (`durations.json` matches `telemetry.json` cues).
   - [ ] Caption bar sits above `y = 1520px` and is readable without clipping.
   - [ ] Tap highlight rings and callout pills align with the tapped UI controls.
   - [ ] Branded intro pill (`frame-0-hook.png`) and outro/payoff (`frame-*-outro.png`) render cleanly.
   - [ ] Final MP4 exists in `output/clips/` and intermediates remain only in `artifacts/video/<id>/`.
6. **Generate Instagram Caption**: Write the ready-to-paste description and hashtags to `output/clips/YYYY-MM-DD-feature-reel.txt`.
7. Report back with the final `output/clips/*.mp4` path, `output/clips/*.txt` path (including the caption text), duration, and the completed verification checklist.
