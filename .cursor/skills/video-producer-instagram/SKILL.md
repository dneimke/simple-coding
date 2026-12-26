---
name: video-producer-instagram
description: Produces vertical 9:16 (1080x1920, 30fps, under 60s) Instagram-ready feature demo reels from a weekly Markdown brief using the existing Playwright + Neural TTS + Remotion pipeline. Use when asked to produce a weekly reel, convert a brief in briefs/weekly/ into a vertical demo video, or run the Video Producer subagent.
---

# Video Producer (Instagram 9:16 Reels)

Produce polished, vertical `1080×1920` (`30fps`, `< 60s`) feature reels from a short weekly Markdown brief without cluttering the main chat.

## Studio Architecture (Reuse Existing Pipeline)

Do **not** create parallel capture or FFmpeg scripts. Use the repo's declarative pipeline:

1. **Human Brief**: `briefs/weekly/YYYY-MM-DD-feature.md` (authored from `briefs/weekly/_template.md`).
2. **Journey Manifest**: `scripts/video/journeys/<id>.json` (validated against `scripts/video/journeys/journey.schema.json`, `"format": "portrait"`).
3. **Voiceover**: `scripts/video/generate-voiceover.mjs` (ElevenLabs if configured in `.env`/`.env.local`, automatic fallback to `msedge-tts` `en-AU-WilliamNeural`).
4. **Playwright Capture**: `scripts/video/run-journey.spec.ts` (`390×844` @ `2x`, `#agent-cursor` tap ring, `telemetry.json` synced to `durations.json` with `~0.4–0.6s` post-tap breathing room).
5. **Remotion Composition**: `scripts/video/remotion/JourneyVideo.tsx` (`1080×1920`, `30fps`, shrunk phone bezel, Instagram safe-zone framing, branded hook intro + outro card).
6. **Build & Export**:
   ```bash
   node scripts/video/build-journey.mjs scripts/video/journeys/<id>.json --out output/clips/YYYY-MM-DD-feature-reel.mp4
   ```
   - Raw intermediates (`raw-capture.webm`, `voiceover.mp3`, `telemetry.json`, `durations.json`, `frames/`, `final.mp4`) stay in gitignored `artifacts/video/<id>/`.
   - Final deliverable goes to gitignored `output/clips/YYYY-MM-DD-feature-reel.mp4`.

## 9:16 Instagram Reel Safe-Zone & Branding Rules

Follow [context/brand.md](../../../context/brand.md) for all visual and copy standards. In `JourneyVideo.tsx` (`portrait` format):
- **Top Safe Zone (`0–165px`)**: Reserved clear of the Reels header/camera UI (`headerMarginTop: 165`).
- **Bottom Safe Zone (`1520–1920px`)**: Reserved clear of the Instagram account handle, caption, audio ticker, and progress bar.
- **Right-Side Action Margin**: Caption bar width is `820px` centered (`130px` margins on left and right) so text never collides with Like/Comment/Share icons.
- **Phone Bezel**: `screenH: 1100`, `screenW: 508`, `bezelPad: 12` so the header, device, and lower-third caption bar all sit inside `y = 165..1513px`.
- **Total Runtime**: Keep total video duration **under 60 seconds** (target `20–45s`, `3–5` shots).

## Subagent Workflow (Video Producer)

When delegating to a **Video Producer** subagent (`invoke_subagent` with `TypeName: "self"` or `"Video Producer"`):
1. Read `briefs/weekly/YYYY-MM-DD-feature.md`.
2. **Verify Live Selectors**: Inspect `src/index.html`, `src/timeline-video.html`, or component JS before writing any selector—never guess selectors.
3. Author `scripts/video/journeys/<id>.json` with `"format": "portrait"`, `seedState`, concise `hookNarration`, `3–5` steps (`postHoldMs >= 480`), and `outroNarration`.
4. Run `node scripts/video/build-journey.mjs scripts/video/journeys/<id>.json --out output/clips/YYYY-MM-DD-feature-reel.mp4`.
5. **Mandatory Visual Verification**: Open `artifacts/video/<id>/frames/*.png` with `read_file` and verify:
   - [ ] Audio & beat sync (`durations.json` matches `telemetry.json` cues).
   - [ ] Caption bar sits above `y = 1520px` and is readable without clipping.
   - [ ] Tap highlight rings and callout pills align with the tapped UI controls.
   - [ ] Branded intro pill (`frame-0-hook.png`) and outro/payoff (`frame-*-outro.png`) render cleanly.
   - [ ] Final MP4 exists in `output/clips/` and intermediates remain only in `artifacts/video/<id>/`.
6. Report back with the final `output/clips/*.mp4` path, duration, and the completed verification checklist.
