# Weekly Feature Reel Brief

- **Date:** 2026-12-27
- **Slug / Output:** `2026-12-27-match-report-walkthrough` → `output/clips/2026-12-27-match-report-walkthrough-reel.mp4`
- **Format:** `portrait` (`390×844` mobile)
- **Target App / Route:** `/index.html#saved-games?mock=sample` (opens Match Report in a new tab)
- **Title:** Match Report Walkthrough
- **Subtitle:** Home Page to Analytics Dossier · 4 Key Sections
- **Target Runtime:** ~35–45s (max 60s)
- **Product Friction:** Friction 3 (Post-match assembly) — one-tap interactive analytics dossier and shareable HTML/PDF export from any saved match

## Product Story & Framing Notes (Before Writing Shots)
- **What's automatic:** Match Report generates the Scoreboard, Head-to-Head KPIs, Period Breakdown (`Q1`–`Q4`), Attacking Momentum Timeline, and searchable Event Stream automatically from any coded match.
- **Why each control matters:** `Match report` (in `⋮`) replaces manual post-match spreadsheet assembly; `Save HTML` and `Print / PDF` export a standalone dossier for players and coaches.
- **Framing / avoid:** Spend dedicated time scrolling through Head-to-Head Match KPIs (`main > section:nth-of-type(2)`) so the proportional split bars and `Q1`–`Q4` cards are clearly readable—don't skip past them straight to Momentum.

## Hook (2–3s)
- **Narration:** "Turn any saved match into an interactive analytics dossier in one tap—no spreadsheets required."
- **Caption:** "One-tap Match Report from your home page."

## Shots (5 Steps)

1. **Step 1 — Open Report**
   - **Action / Target:** On the Matches home page, tap the `Report` button on a saved match card to open the Match Analytics Dossier
   - **Selector hint:** `.saved-game-card .saved-game-report`
   - **Narration:** "From the Matches home page, tap Report on any match card to launch the interactive dossier."
   - **Caption:** "Tap Report on any saved match."

2. **Step 2 — Scoreboard**
   - **Action / Target:** Highlight the top Scoreboard Card showing team badges, final scoreline, and the `Full Time` status pill
   - **Selector hint:** `main > section:nth-of-type(1)`
   - **Narration:** "At the top, the Scoreboard Card confirms the final scoreline, team badges, and Full Time status."
   - **Caption:** "Scoreboard Card: final score and teams."

3. **Step 3 — KPIs & Quarters**
   - **Action / Target:** Scroll directly to `main > section:nth-of-type(2)` (Head-to-Head Match KPIs) and hold/pan through the proportional split bars before showing the `Q1`–`Q4` Period Breakdown cards (`main > section:nth-of-type(3)`).
   - **Selector hint:** `main > section:nth-of-type(2)` (`followUpActions`: focus `main > section:nth-of-type(3)`)
   - **Narration:** "Next, Head-to-Head KPIs compare event share with split bars, while Period Breakdown tracks Shots and PCs across Q1 to Q4."
   - **Caption:** "KPI split bars & Q1–Q4 breakdown."

4. **Step 4 — Momentum**
   - **Action / Target:** Scroll to the Attacking Momentum Timeline SVG, calling out the minute-by-minute pressure bars above and below the centre line
   - **Selector hint:** `#momentum-svg` (`#bars-group`)
   - **Narration:** "The Attacking Momentum Timeline plots minute-by-minute pressure—emerald bars above for home, orange below for away."
   - **Caption:** "Minute-by-minute Attacking Momentum."

5. **Step 5 — Event Stream**
   - **Action / Target:** Scroll to the Match Event Stream (`#event-explorer`), calling out the search input, quarter filter dropdown, and timestamped event table
   - **Selector hint:** `#event-explorer` → `#event-search`, `#quarter-filter`, `#table-body`
   - **Narration:** "Finally, the Match Event Stream lets you search codes or filter by quarter to inspect every timestamped play."
   - **Caption:** "Search and filter the Event Stream."

## Outro / Payoff (2–3s)
- **Action / Focus:** Highlight `Save HTML` (`#download-report-btn`) and `Print / PDF` (`button[onclick="window.print()"]`) in the sticky header
- **Narration:** "Save as standalone HTML or print to PDF to share with your squad in seconds."
- **Caption:** "Save HTML or Print to PDF."
