# Weekly Feature Reel Brief

- **Date:** 2026-12-28
- **Slug / Output:** `2026-12-28-sequence-analysis` → `output/clips/2026-12-28-sequence-analysis-reel.mp4`
- **Format:** `portrait-desktop` (`1280×800` desktop with pan/zoom)
- **Target App / Route:** `/index.html#saved-games?mock=sample` → `/spike/sequences/?game=sample-game`
- **Title:** Simple Coding · Key Sequences
- **Subtitle:** Counter vs Build-Up · Sequence Strip & Clip Metadata
- **Target Runtime:** ~35–45s (max 60s)

## Hook (1.5–2.5s)
- **Narration:** "Simple Coding automatically generates key sequences from your coded matches—every outcome from counter-attacks or build-up play."
- **Caption:** "Auto-generated key sequences."

## Shots (5 Steps)

1. **Step 1 — Open Key Sequences from Matches**
   - **Action / Target:** On the Matches home page, click `Key Sequences` on the `FIRE vs TIGERS` match card to launch the sequences tool, landing on the sequences list and stats overview (avoiding the empty video media element).
   - **Selector hint:** `.saved-game-card .saved-game-sequences` (post-nav focus: `#sequence-list` / `#sequence-stats-btn`)
   - **Zoom:** `1.45`
   - **Narration:** "From your Matches home page, tap Key Sequences on any saved match to jump straight into sequence analysis."
   - **Caption:** "Open Key Sequences from Matches."

2. **Step 2 — Filter Key Sequences by Origin**
   - **Action / Target:** Filter sequences by either `Counter` or `Build-Up` in `#filter-origin`; select `Counter` to focus on counter-attack sequences.
   - **Selector hint:** `#filter-origin` (`value: "Counter"`)
   - **Zoom:** `1.65`
   - **Narration:** "Filter your key sequences by counter-attacks or build-up play—here we'll choose Counter to focus on fast-break sequences."
   - **Caption:** "Filter by Counter or Build-Up."

3. **Step 3 — Inspect the Sequence Strip & Definition**
   - **Action / Target:** Click the first sequence row in `#sequence-list` to load the play and inspect `#active-sequence-strip` (origin badge, lead start time, classification reason, and full event chain).
   - **Selector hint:** `#sequence-list .entry-row:nth-of-type(1)` → `#active-sequence-strip`
   - **Zoom:** `1.45`
   - **Narration:** "Click any row to open the sequence strip—it shows how the attack was defined, its start lead window, and the full event chain."
   - **Caption:** "See the sequence definition & chain."

4. **Step 4 — Flag Clips to Train the System**
   - **Action / Target:** Click `Flag` inside `#active-sequence-strip` to submit feedback that helps teach the sequence system how to improve its results.
   - **Selector hint:** `#active-sequence-strip #video-flag-btn`
   - **Zoom:** `1.05`
   - **Narration:** "Spot a sequence that needs tuning? Hit Flag on the strip to send feedback and help teach the system to improve its results."
   - **Caption:** "Flag clips to train the system."

5. **Step 5 — Download Clip Metadata**
   - **Action / Target:** Click `Download` inside `#active-sequence-strip` to export the clip metadata used to automate video clip generation from the source video.
   - **Selector hint:** `#active-sequence-strip #active-download-btn`
   - **Zoom:** `1.3`
   - **Narration:** "Then hit Download on the strip to export the clip metadata—ready to automate video clip generation from your source video."
   - **Caption:** "Export metadata for auto-clipping."

## Outro / Payoff (2–3s)
- **Action / Focus:** Focus `#active-sequence-strip`
- **Narration:** "Every key sequence classified, refined with feedback, and ready for automated clip generation."
- **Caption:** "Key sequences, ready to clip."
