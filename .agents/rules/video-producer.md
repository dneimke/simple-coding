---
trigger: glob
globs: scripts/video/**/*
description: "Instructional video producer rules for Remotion/Playwright demo captures and FFmpeg overlays."
---

# Instructional Video Producer Rules

- **No Guessed Selectors:** Before writing any Playwright video capture script, inspect the live component JSX/TSX or run a quick DOM query to verify exact `data-testid` or accessible role selectors.
- **Deterministic Viewport:** Always record instructional captures at `1280x720` (landscape), `1180x820` (`ipad-landscape`), or `390x844` (`deviceScaleFactor: 2`, `portrait` 9:16) with animations settled before advancing beats.
- **Telemetry Sidecar:** Every capture script MUST output `artifacts/video/<id>/telemetry.json` containing `{ step, label, timestampSec, x, y, width, height }` for every interaction.
- **Windows FFmpeg Font Path:** When generating FFmpeg `drawtext` filters on Windows, explicitly specify `fontfile='C\\:/Windows/Fonts/segoeui.ttf'` so font resolution never fails.
- **Visual Verification:** After rendering `*.mp4`, extract 3 keyframe PNGs (start, mid-action, final state) into `artifacts/video/frames/` so the user can visually inspect the overlay alignment directly inside Antigravity.
