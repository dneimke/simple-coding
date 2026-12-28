# Weekly Feature Reel Brief

- **Date:** 2026-12-28
- **Slug / Output:** `2026-12-28-sequence-analysis` → `output/clips/2026-12-28-sequence-analysis-reel.mp4`
- **Format:** `portrait-desktop` (`1280×800` desktop with pan/zoom)
- **Target App / Route:** `/spike/sequences/index.html`
- **Title:** Simple Coding · Sequence Analysis
- **Subtitle:** Counter vs Build-Up · Instant Clip Cutlists
- **Target Runtime:** ~30–35s (max 60s)

## Hook (1.5–2.5s)
- **Narration:** "Stop scrubbing through an entire match just to find your counter-attacks and circle entries."
- **Caption:** "Find every counter-attack in seconds."

## Shots (4 Steps)

1. **Step 1 — Stats**
   - **Action / Target:** Click `Stats` in the header to open the Circle Entry & 25m Entry breakdown (`Counter` vs `Build-Up`).
   - **Selector hint:** `#sequence-stats-btn`
   - **Zoom:** `1.65`
   - **Narration:** "Open Stats to compare circle and twenty-five-metre entries across counter-attacks and build-up play."
   - **Caption:** "Compare Counter vs Build-Up stats."

2. **Step 2 — Filter**
   - **Action / Target:** Select `Counter` in the Origin filter dropdown to isolate fast-break attacks.
   - **Selector hint:** `#filter-origin` (`value: "Counter"`)
   - **Zoom:** `1.75`
   - **Narration:** "Next, filter by Counter origin to isolate every fast-break transition in one clean list."
   - **Caption:** "Filter to Counter attacks only."

3. **Step 3 — Jump**
   - **Action / Target:** Click the first sequence row in `#sequence-list` to jump to the play and inspect `#active-sequence-strip`.
   - **Selector hint:** `#sequence-list .entry-row:nth-of-type(1)`
   - **Zoom:** `1.65`
   - **Narration:** "Click any sequence row to jump straight to that play and inspect the full attack chain."
   - **Caption:** "Click any row to jump to the play."

4. **Step 4 — Export**
   - **Action / Target:** Click `Export Clip Cutlist` in `#sequence-export-bar` to export the filtered clips.
   - **Selector hint:** `#export-sequences-btn`
   - **Zoom:** `1.7`
   - **Narration:** "Hit Export Clip Cutlist to bundle every filtered sequence into a shareable highlight list."
   - **Caption:** "Export your filtered clip cutlist."

## Outro / Payoff (2–3s)
- **Action / Focus:** Focus `#active-sequence-strip`
- **Narration:** "Every counter-attack isolated and ready to share with your squad in seconds."
- **Caption:** "Isolated & ready to share."
