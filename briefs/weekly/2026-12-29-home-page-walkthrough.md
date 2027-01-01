# Weekly Feature Reel Brief

- **Date:** 2026-12-29
- **Slug / Output:** `2026-12-29-home-page-walkthrough` → `output/clips/2026-12-29-home-page-walkthrough-reel.mp4`
- **Format:** `portrait-desktop` (`1280×800` desktop with pan/zoom)
- **Target App / Route:** `/index.html#saved-games?mock=sample`
- **Title:** Simple Coding · Matches Home Page
- **Subtitle:** Coding Modes, Match Row States & Overflow Menu
- **Target Runtime:** ~75–85s (extended walkthrough)

## Product Story & Framing Notes (Before Writing Shots)
- **Product Gate Friction:** Reduces **1. Game setup divergence** (unified hub launching both Live Match and Tag Video coding paths, plus external file import) and **3. Post-match assembly** (one-click Review, Key Sequences, and Match report straight from saved match rows).
- **What's automatic:** The hub automatically detects each match's coding format (`Full zones`, `Basic tags`, `Partially mapped`, or `External format`), displays team color emblems and monograms, enables or guards downstream tools (`Key Sequences` / `Match report`), and offers **Auto-Convert Events** to map labels from external exports.
- **Why each control matters:**
  - `Live Match` (`#startLiveMatchButton`): Real-time pitch stopwatch with zero-look spatial buttons for sideline or video-tower coding.
  - `Tag Video` (`#codeFromVideoButton`): Post-match video coding mode synced to `1x` / `1.5x` / `2x` playback speed so you code directly against the video clock.
  - `Import` (`#createMatchDropdownButton`): Brings in pre-coded Sportscode XML (`Import Match File`) or jumps straight to a coaching report (`Match Report from File`) without re-coding.
  - `Cloud Sync` (`#cloudSyncButton`): Syncs saved matches across devices via Google Drive.
  - `i` Info button (`.saved-game-info-btn`) on warning rows: Opens the mapping coverage popover with **Auto-Convert Events**, and `Restore original events` appears in the `⋮` menu after conversion so you can always revert safely.
  - `Continue coding` inside `⋮` menu: Re-opens any saved match in video coding mode to finish an unfinished quarter or add targeted coach tags without losing prior events.
- **Framing / avoid:**
  - `?mock=sample` seeds `FIRE vs TIGERS` (`Full zones`). During recording, also inject two sample rows into `fieldHockeyGames_v1`—one `Partially mapped` row and one `External format` row—so every row state and the `Auto-Convert Events` popover are visibly demonstrated on screen.
  - Skip the `#activeMatchBanner` unless specifically showing an in-progress draft, and avoid clicking `Delete` (just highlight it inside the open menu).
  - Do not use developer jargon (`localStorage`, `JSON`, `XML schema`, `DOM`) in narration or captions.

## Hook (2.5–3.5s)
- **Narration:** "Everything in Simple Coding starts on the Matches home page—one hub for live sideline coding, video tagging, importing files, and launching match review."
- **Caption:** "One hub for every coding mode."

## Shots (7 Steps)

1. **Step 1 — Top CTAs: Live Match vs. Tag Video**
   - **Action / Target:** Focus on `.quick-start-strip` showing the two primary CTAs at the top of the page: `Live Match` (`#startLiveMatchButton`) and `Tag Video` (`#codeFromVideoButton`).
   - **Selector hint:** `.quick-start-strip`, `#startLiveMatchButton`, `#codeFromVideoButton`
   - **Zoom:** `1.35`
   - **Narration:** "At the top are your two primary coding modes. Choose Live Match for a real-time stopwatch and eyes-on-pitch buttons from the sideline—or choose Tag Video to code events against recorded video at up to double speed."
   - **Caption:** "Live Match or Tag Video."

2. **Step 2 — Toolbar: Search, Cloud Sync & Import Menu**
   - **Action / Target:** Pan across `.saved-matches-toolbar`, then click `#createMatchDropdownButton` to open `#createMatchMenu` showing `Import Match File` (`#importXmlButton`) and `Match Report from File` (`#reportFromXmlButton`).
   - **Selector hint:** `.saved-matches-toolbar`, `#cloudSyncButton`, `#createMatchDropdownButton`, `#createMatchMenu`
   - **Zoom:** `1.45`
   - **Narration:** "Below, search filters your library while Cloud Sync keeps matches updated across devices. Open Import for our third entry mode: load an exported Sportscode file to review immediately, or generate a Match Report straight from a file."
   - **Caption:** "Search, sync, or import matches."

3. **Step 3 — Saved Match Row: Full Zones (Ready)**
   - **Action / Target:** Close the Import menu and focus on the first `.saved-game-card` (`FIRE vs TIGERS`, `Full zones` badge, team color swatches, event count, `Review` and `Key Sequences` buttons).
   - **Selector hint:** `#savedGamesList .saved-game-card:nth-of-type(1)`, `.saved-game-pill`, `.saved-game-review`, `.saved-game-sequences`
   - **Zoom:** `1.45`
   - **Narration:** "Each saved match row shows team colors, date, event count, and a coding-format badge. A Full zones row includes pitch locations, so Review and Key Sequences are both ready in one click—while Basic tags tracks events without zone coordinates."
   - **Caption:** "Full zones: ready for review."

4. **Step 4 — Match Row States: Partially Mapped & External Format**
   - **Action / Target:** Scroll/pan to highlight the warning badges (`.saved-game-pill-warning`) on a `Partially mapped` row and an `External format` row, showing how `Key Sequences` stays active for partial coverage and disables (`.saved-game-sequences-disabled`) when labels are unrecognized.
   - **Selector hint:** `.saved-game-pill-warning`, `.saved-game-sequences-disabled`, `.saved-game-info-btn`
   - **Zoom:** `1.5`
   - **Narration:** "When you import files from another tool, rows automatically show their status. Partially mapped keeps Key Sequences open for recognized tags, while External format pauses Key Sequences and Match report until custom labels are aligned."
   - **Caption:** "Automatic format status badges."

5. **Step 5 — Mapping Coverage Popover & Auto-Convert**
   - **Action / Target:** Click `.saved-game-info-btn` on the `External format` or `Partially mapped` row to reveal `.saved-game-mapping-popover` with the `Auto-Convert Events` button (`.saved-game-autoconvert-btn`).
   - **Selector hint:** `.saved-game-info-btn`, `.saved-game-mapping-popover`, `.saved-game-autoconvert-btn`
   - **Zoom:** `1.55`
   - **Narration:** "Tap the info icon on any warning row to see exactly how many events are recognized. Hit Auto-Convert Events to run the built-in converter and align common export labels automatically."
   - **Caption:** "Auto-convert external labels."

6. **Step 6 — Overflow Menu: Open, Data & Manage Actions**
   - **Action / Target:** Dismiss the popover and click the `⋮` overflow toggle (`.saved-game-more button`) on the `FIRE vs TIGERS` card to display `.saved-game-menu` with its three grouped sections (`Continue coding`, `Match report`, `View log` / `Import events…`, `Export events` / `Edit match`, `Delete`).
   - **Selector hint:** `.saved-game-card:nth-of-type(1) .saved-game-more button`, `.saved-game-menu`
   - **Zoom:** `1.6`
   - **Narration:** "Finally, the three-dot menu gives you every secondary action in three tidy groups. Open lets you Continue coding in video mode, launch the Match report, or View log. Data handles importing or exporting events—plus restoring originals after a conversion. And Manage covers Edit match and Delete."
   - **Caption:** "Open, data & manage actions."

7. **Step 7 — Full Hub Recap**
   - **Action / Target:** Close the overflow menu and zoom out to `1.0` for a clean full-screen view of the Matches home page showing both top CTAs, the toolbar, and the saved match rows together.
   - **Selector hint:** `#saved-games-view`
   - **Zoom:** `1.0`
   - **Narration:** "Whether you tag live on the sideline, work through game film at double speed, or import an analyst's file, every match lives here—ready to review and share in seconds."
   - **Caption:** "Every match, ready to review."

## Outro / Payoff (2.5–3s)
- **Action / Focus:** Hold on `#saved-games-view` showing the Matches hub
- **Narration:** "Start live, tag video, or import—your whole match workflow starts right on the Matches home page."
- **Caption:** "Built for match-day speed."
