# Video & Reel Branding Preferences

Canonical brand and visual framing rules for **Simple Coding** demo videos and weekly 9:16 Instagram Reels (`scripts/video/remotion/JourneyVideo.tsx`).

- **Primary Public URL:** `matchlib.com`

## 1. Intro & Outro Card Hierarchy
- **Intro Card (`hook` beat):** Two-line hierarchy with an **Amber** (`#f59e0b`) `64×4px` accent bar:
  - **Primary Brand Title:** `SIMPLE CODING` — uppercase, extra-bold (`40px`, `fontWeight: 900`, `letterSpacing: 0.06em`, `#f8fafc`).
  - **Subtitle:** The video's `title` (`20px`, `fontWeight: 600`, `#fbbf24`) — no extra third-line tagline.
- **Outro Card (`2.5s` / `75` frames post-payoff):** Clean dark branded slate with an **Emerald** (`#10b981`) `64×4px` accent bar and three centered elements inside the Instagram safe zone:
  1. **One-line payoff:** `Track every key play live.` (`30px`, `fontWeight: 800`, `#f8fafc`)
  2. **Clear CTA:** `Try it free — link in bio` (`18px`, `fontWeight: 600`, `#cbd5e1`)
  3. **Display URL pill:** `matchlib.com` (`22px`, `fontWeight: 800`, `#34d399` inside a `1.5px solid #10b981` pill)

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
- **Persona (Helpful Instructor):** Write narration as a calm, helpful instructor guiding a coach or analyst—sound natural and conversational, explaining **what** we are doing and **why** it helps on the sideline (avoid terse, robotic commands).
- **Canonical Terminology:** Use exact in-app names (e.g., `Simple Board configuration`, `Ready Match`, `Match Review`), never developer jargon (`localStorage`, `JSON`, `DOM`, etc.).
- **Narration vs. Captions:** Let spoken **Narration** explain the "what + why" crisply (`10–15` words / `~3–4.5s` per beat); keep on-screen **Captions** punchy (`≤ 8 words`) so they fit cleanly in the `820px` caption bar.
- **Runtime:** Under `60s` total (target `25–35s`, `3–5` shots, `~0.4–0.6s` post-tap settle).
- **Pronunciation:** Handled automatically in `scripts/video/generate-voiceover.mjs` (`A25E`, `BS1`–`4`, `CE`, `PC`, `Sportscode`, `MyVA`).
