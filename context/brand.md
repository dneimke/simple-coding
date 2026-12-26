# Video & Reel Branding Preferences

Canonical brand and visual framing rules for **Simple Coding** demo videos and weekly 9:16 Instagram Reels (`scripts/video/remotion/JourneyVideo.tsx`).

## 1. Intro & Outro Card Hierarchy
Both the **Intro Card** (`hook` beat) and **Outro Card** (post-payoff slate) follow a two-line hierarchy:
- **Primary Brand Title:** `SIMPLE CODING` — uppercase, extra-bold (`40px`, `fontWeight: 900`, `letterSpacing: 0.06em`, `#f8fafc`).
- **Subtitle:** The video's `title` (`20px`, `fontWeight: 600`) — no extra third-line tagline on the card.
- **Accent Rule:** A `64×4px` pill bar above the title:
  - Intro Card: **Amber** (`#f59e0b` bar, `#fbbf24` subtitle).
  - Outro Card: **Emerald** (`#10b981` bar, `#34d399` subtitle).

## 2. Palette & Typography
- **Canvas:** Deep slate-to-navy radial (`#1e3a8a` → `#0f172a` → `#020617`).
- **Active / Tap Highlights:** Amber (`#f59e0b`) border + soft glow.
- **Payoff / Logged State:** Emerald (`#10b981`) border + soft glow.
- **Font Stack:** `'Segoe UI', Inter, system-ui, -apple-system, sans-serif`.

## 3. 9:16 Instagram Reel Safe Zones (`1080×1920`, `30fps`)
- **Top Safe Zone (`0–165px`):** Reserved clear of Instagram's Reels header (`headerMarginTop: 165`).
- **Bottom Safe Zone (`1520–1920px`):** Reserved clear of Instagram's account handle, caption, audio ticker, and progress bar.
- **Side Safe Margins:** Caption bar is `820px` wide centered (`130px` left/right margins) to clear right-side Like/Comment/Share icons.
- **Device Bezel:** `508×1100` screen (`bezelPad: 12`) so header + bezel + caption bar fit inside `y = 165..1513px`.

## 4. Voice & Copy Guidelines
- **Runtime:** Under `60s` (target `20–45s`, `3–5` shots).
- **Spoken Copy:** Concise, coach/analyst-friendly language. Zero developer jargon (`localStorage`, `JSON`, `DOM`, etc.).
- **Pronunciation:** Handled automatically in `scripts/video/generate-voiceover.mjs` (`A25E`, `BS1`–`4`, `CE`, `PC`, `Sportscode`, `MyVA`).
