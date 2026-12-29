# Video & Reel Branding Preferences

Canonical brand and visual framing rules for **Simple Coding** demo videos and weekly 9:16 Instagram Reels (`scripts/video/remotion/JourneyVideo.tsx`).

- **Primary Public URL:** `matchlib.com`
- **Primary Brand Mark:** `context/assets/simple-coding-mark.png` (`512×512` transparent RGBA PNG — stylized field hockey stick node-mesh emblem, staged automatically by `scripts/video/build-journey.mjs`).

## 1. Intro & Outro Card Hierarchy
- **Intro Card (`hook` beat):** Emblem + two-line hierarchy with an **Amber** (`#f59e0b`) `64×4px` accent bar:
  - **Brand Mark Emblem:** `118×118px` rounded-square badge (`borderRadius: 30`, `#f8fafc → #e2e8f0` light surface for contrast, subtle amber outer glow, spring scale-in `0.88 → 1.0`).
  - **Primary Brand Title:** `SIMPLE CODING` — uppercase, extra-bold (`40px`, `fontWeight: 900`, `letterSpacing: 0.06em`, `#f8fafc`).
  - **Subtitle:** The video's `title` (`20px`, `fontWeight: 600`, `#fbbf24`) — no extra third-line tagline.
- **Outro Card (`2.5s` / `75` frames post-payoff):** Smoothly zooms in on the final captured phone bezel (`1.56x`), blurs & dims the capture, fades out the bottom step-progress/caption bar, and renders five centered elements inside the Instagram safe zone:
  1. **Brand Mark Emblem:** `148×148px` rounded-square badge (`borderRadius: 36`, `#f8fafc → #e2e8f0` light surface, emerald `#10b981` outer glow harmonizing with the teal nodes).
  2. **Accent bar + Brand label:** Emerald `#10b981` bar + `SIMPLE CODING`
  3. **One-line payoff:** `Track every key play live.` (`44px`, `fontWeight: 800`, `#ffffff`)
  4. **Clear CTA:** `Try it free — link in bio` (`22px`, `fontWeight: 600`, `#e2e8f0`)
  5. **Glowing URL pill:** `matchlib.com` (`26px`, `fontWeight: 800`, `#34d399` inside a `2px solid #10b981` glowing pill, read dynamically from this file)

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
