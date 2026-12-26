# Weekly Feature Reel Brief

- **Date:** 2026-12-26
- **Slug / Output:** `2026-12-26-live-match-simple-setup` → `output/clips/2026-12-26-live-match-simple-setup-reel.mp4`
- **Target App / Route:** `/index.html#event-capture`
- **Title:** Live Match Setup
- **Subtitle:** Simple Board Configuration · Bulimba vs Easts on Mobile
- **Target Runtime:** ~28–32s (max 60s)
- **Product Friction:** Friction 1 (Game setup divergence) — one-tap board selection and quick team setup for mobile sideline coding

## Hook (2–3s)
- **Narration:** "Set up a live match on your phone in seconds with the Simple Board configuration."
- **Caption:** "Set up a live match in seconds."

## Shots (4 Steps)

1. **Step 1 — 1 · Board**
   - **Action / Target:** Select `Simple (6 Events)` (`simple-starter`) from the Board dropdown
   - **Selector hint:** `#boardSelect` (`simple-starter`)
   - **Narration:** "Choose the Simple Board configuration for six core events—ideal for one-handed phone coding."
   - **Caption:** "Select the Simple Board configuration."

2. **Step 2 — 2 · Teams**
   - **Action / Target:** Tap `Set Up Match`, enter `BULIMBA` (Green) and `EASTS` (Black)
   - **Selector hint:** `#newGameButton` → `#teamCode1` (`BULIMBA`), `#teamSwatches1` (`green`), `#teamCode2` (`EASTS`), `#teamSwatches2` (`black`)
   - **Narration:** "Set up Bulimba in green and Easts in black so tags prefix automatically."
   - **Caption:** "Set Bulimba (Green) vs Easts (Black)."

3. **Step 3 — 3 · Ready**
   - **Action / Target:** Tap `Ready Match` to load the live board and arm the match clock
   - **Selector hint:** `#teamSetupSubmit` (waits for `#pauseResumeButton:not(.hidden)`)
   - **Narration:** "Tap Ready Match to load your team buttons and arm the clock."
   - **Caption:** "Tap Ready Match to arm the clock."

4. **Step 4 — 4 · Start**
   - **Action / Target:** Tap `Start Clock` (`#pauseResumeButton`) on the whistle so the counter begins running
   - **Selector hint:** `#pauseResumeButton`
   - **Narration:** "On the whistle, tap Start Clock so your match timestamps stay in sync."
   - **Caption:** "Tap Start Clock on the umpire's whistle."

## Outro / Payoff (2–3s)
- **Action / Focus:** Highlight `#timer` running alongside the `BULIMBA` and `EASTS` 6-event rows
- **Narration:** "Clock running and teams locked in—you're ready to code live."
- **Caption:** "Clock running—ready to code live."
