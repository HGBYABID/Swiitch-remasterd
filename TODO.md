# Switch — Product & Engineering Improvement Roadmap (TODO)

This document captures prioritized retention, UX, reliability, and architecture upgrades identified from researching the `Swiitch-remasterd` codebase. Each item is scoped as a single actionable task with full technical and product documentation.

---

## Summary Index

### Phase 1 — Core Reliability, Data Persistence & Day-1 Fixes
- [x] **Task 1:** Fix Pomodoro & Countdown wall-clock drift and React StrictMode double-logging
- [x] **Task 2:** Persist selected music folder and remove hardcoded machine/user paths
- [x] **Task 3:** Lift `goals` state into `App.tsx`, `study_data.json`, and Overview Dashboard
- [x] **Task 4:** Add live window-title timer, OS desktop notifications, and break auto-start toggles
- [x] **Task 5:** Add full workspace JSON backup/restore and CSV study-log export

### Phase 2 — Retention Loops, Feature Synergy & Instant Focus Audio
- [x] **Task 6:** Bind focus sessions (`Pomodoro`, `Stopwatch`, `Countdown`, `Cinema`) to Tasks & Goal milestones
- [x] **Task 7:** Add built-in Web Audio ambient soundscape mixer (Brown Noise, Rain, Binaural Focus)
- [x] **Task 8:** Make "The Switch" (Human vs. Hollow mode) functionally distinct and profile-editable
- [x] **Task 9:** Add Streak Protection (Streak Freezes & Scheduled Rest Days)
- [x] **Task 10:** Add 12-week / 365-day study consistency heatmap and weekly targets in Analytics
- [x] **Task 11:** Add Forest progression milestones and optional Strict Focus stakes

### Phase 3 — Power-User Speed, Audio Queueing & Visual Polish
- [ ] **Task 12:** Add global keyboard shortcuts and `Ctrl/Cmd+K` Command Palette
- [ ] **Task 13:** Streamline 14-tab sidebar navigation with a Unified Focus switcher / customizable rail
- [ ] **Task 14:** Add custom study playlists, "Up Next" queue, and clear 30s preview vs. full-track badges
- [ ] **Task 15:** Add full `.light-theme` CSS support and built-in light palettes

---

## Phase 1: Core Reliability, Data Persistence & Day-1 Fixes

### - [x] Task 1: Fix Pomodoro & Countdown wall-clock drift and React StrictMode double-logging
- **Priority:** P0 (Critical Bug / Trust)
- **Category:** Reliability & Core Timers
- **Problem & Current Behavior:**
  - In `src/App.tsx` (lines 1293–1335 and 1389–1408), `pomoTimerRef` and `cdTimerRef` decrement state (`prev - 1`) every `1000ms` via `setInterval`, whereas Stopwatch (`swElapsedMs`, lines 1218–1234) computes elapsed time using `Date.now()`. When the OS sleeps or WebKitGTK throttles background tabs/windows, Pomodoro and Countdown drift behind real time.
  - Inside `src/App.tsx` (lines 1296–1321), side effects (`playStudyChime`, `handlePomodoroComplete`, `setPomoCycleCount`, `setPomoMode`) are called **inside** the `setPomoTimeLeft((prev) => ...)` state updater. The same pattern exists in local fallback modes of `src/components/Pomodoro.tsx` (lines 132–140) and `src/components/CountdownTimer.tsx` (lines 63–71). Because `src/main.tsx` (line 12) wraps `<App />` in `<StrictMode>`, updater functions execute twice in development, risking duplicate logged `StudySession`s and duplicate `PlantedTree`s.
  - Stopping Stopwatch under 1 minute triggers blocking `window.alert()` (`src/App.tsx` line 1268, `src/components/Stopwatch.tsx` line 112), and active timer progress is lost if the app closes mid-session.
- **Why It Matters for Retention:**
  - Inaccurate clocks or double-counted sessions break user trust immediately—students rely on exact exam/sprint timing.
- **Technical Implementation Plan:**
  1. Refactor Pomodoro and Countdown in `src/App.tsx` (and fallback loops in `src/components/Pomodoro.tsx` / `src/components/CountdownTimer.tsx`) to track target `endTimeRef` (`Date.now() + remainingSecs * 1000`) on start/resume and compute `Math.max(0, Math.ceil((endTimeRef.current - Date.now()) / 1000))` on tick.
  2. Move completion detection into a clean `useEffect` (or guarded completion handler with an `isCompletingRef` / timestamp idempotency check) outside `setState` updaters.
  3. Replace blocking `alert()` in `saveSw` (`src/App.tsx` / `src/components/Stopwatch.tsx`) with a non-blocking inline toast/banner.
  4. Optionally snapshot active timer state (`mode`, `endTimeMs` / `elapsedMs`, `isRunning`) to `localStorage` so an accidental restart doesn't lose a 45-minute sprint.
- **Affected Files:**
  - `src/App.tsx`
  - `src/components/Pomodoro.tsx`
  - `src/components/CountdownTimer.tsx`
  - `src/components/Stopwatch.tsx`
- **Acceptance Criteria:**
  - Completing a Pomodoro in React `<StrictMode>` logs **exactly 1** `StudySession` and **exactly 1** `PlantedTree`.
  - Minimizing or sleeping the app for 5 minutes updates Pomodoro and Countdown accurately to wall-clock time upon wake.
  - Zero `window.alert()` calls remain in timer flows.

---

### - [x] Task 2: Persist selected music folder and remove hardcoded machine/user paths
- **Priority:** P0 (Day-1 Onboarding Blocker)
- **Category:** Portability & Local Media UX
- **Problem & Current Behavior:**
  - In `src/App.tsx` (lines 323–325), `currentFolder` is hardcoded to `"/home/abid/Desktop/songs"` and is **never persisted** in `study_data.json` or `localStorage`. Every app restart reverts to `/home/abid/Desktop/songs` even if the user selected another folder via `Browse Folder`.
  - In `src-tauri/src/lib.rs` (line 74) and `src/tauriApiBridge.ts` (line 99), home/default fallbacks hardcode `"/home/abid"`.
  - In `src-tauri/src/lib.rs` (lines 884, 929, 1052, 1092), `select_folder`, `select_video`, `select_lyrics_file`, and `save_text_file` shell out to `zenity`, which fails on Windows/macOS and Linux systems without `zenity` installed.
- **Why It Matters for Retention:**
  - New users who don't have `/home/abid/Desktop/songs` hit an empty Library on every launch and must manually re-pick their music folder every session.
- **Technical Implementation Plan:**
  1. Initialize `currentFolder` in `src/App.tsx` from `localStorage.getItem('study_music_folder')` / `studyData.currentFolder`, and if unset, fetch `await window.api.getDefaultFolder()` at startup.
  2. Persist `currentFolder` inside the `saveStudyData()` payload (`src/App.tsx` lines 648–674) and `localStorage` whenever `handleSelectFolder` succeeds.
  3. In `src-tauri/src/lib.rs`, replace hardcoded `"/home/abid"` fallback with Tauri `app.path().home_dir()` / `audio_dir()` (checking `~/Music` first, then `~/Desktop/songs` if it exists).
  4. Replace (or supplement with fallback) `zenity` subprocess calls in `src-tauri/src/lib.rs` with `tauri-plugin-dialog` (or cross-platform OS file picker fallback) so dialogs work across Linux DEs, Windows, and macOS.
  5. Also ensure `get_songs` or the UI creates/handles missing default directories gracefully with a welcoming "Choose your Music folder" onboarding prompt.
- **Affected Files:**
  - `src/App.tsx`
  - `src/tauriApiBridge.ts`
  - `src-tauri/src/lib.rs`
  - `src-tauri/Cargo.toml` / `src-tauri/capabilities/default.json` (if adding `tauri-plugin-dialog`)
- **Acceptance Criteria:**
  - Selecting a music folder persists across full app restarts.
  - Default folder resolves to the active OS user's music directory with no hardcoded username paths.
  - Folder/file pickers work without crashing if `zenity` is absent.

---

### - [x] Task 3: Lift `goals` state into `App.tsx`, `study_data.json`, and Overview Dashboard
- **Priority:** P0 (Data Safety & Cross-App Consistency)
- **Category:** State Architecture & Persistence
- **Problem & Current Behavior:**
  - Unlike `subjects`, `sessions`, `plantedTrees`, `tasks`, `mindMaps`, `songPlayRecords`, and `activityLogs` (which all live in `src/App.tsx` and persist to disk via `window.api.saveStudyData()` into `~/.config/swiitch-remasterd/study_data.json`), `goals` in `src/components/GoalManager.tsx` (lines 28–38 and 66–72) are stored **only** in WebView `localStorage` (`study_goals_data`).
  - `GoalItem.subjectId` is defined in `src/types.ts` (line 168), but `GoalManager` does not receive `subjects` from `App.tsx`, so goals cannot be tagged or filtered by subject.
  - `Dashboard.tsx` has zero visibility into active goals or approaching target dates.
- **Why It Matters for Retention:**
  - WebView `localStorage` can be cleared or desynced from `study_data.json`, risking silent goal loss; meanwhile, surfacing active deadlines on Overview pulls users back daily to finish milestones.
- **Technical Implementation Plan:**
  1. Move `goals` state and CRUD handlers (`handleAddGoal`, `handleUpdateGoal`, `handleDeleteGoal`, `handleToggleGoalComplete`, `handleToggleMilestone`) into `src/App.tsx`.
  2. Migrate any existing `localStorage` `study_goals_data` entries on first load if `studyData.goals` is empty, then persist `goals` inside `saveStudyData()` (`study_data.json`) and `localStorage`.
  3. Pass `goals`, `subjects`, and handlers to `GoalManager.tsx`, adding a Subject selector on the Goal create/edit modal and subject pills on goal cards.
  4. Add a compact **"Active Goals"** card (showing top 3 active/due-soon goals and milestone progress bars) in `src/components/Dashboard.tsx`.
- **Affected Files:**
  - `src/App.tsx`
  - `src/components/GoalManager.tsx`
  - `src/components/Dashboard.tsx`
  - `src/assets/main.css`
- **Acceptance Criteria:**
  - Creating/updating a goal writes to `~/.config/swiitch-remasterd/study_data.json` alongside tasks and sessions.
  - Goals can be linked to a `Subject` and appear on the Overview dashboard.
  - Existing goals in `localStorage` (`study_goals_data`) migrate seamlessly without data loss.

---

### - [x] Task 4: Add live window-title timer, OS desktop notifications, and break auto-start toggles
- **Priority:** P0 (Background Usability)
- **Category:** Desktop Integration & Timer UX
- **Problem & Current Behavior:**
  - When the user works in another window (IDE, browser, PDF reader) while a timer runs, `document.title` remains static (`"Switch - Study Workspace & Music Studio"` from `index.html`).
  - Timer completion only synthesizes a short Web Audio chime (`playStudyChime` in `src/utils/chimes.ts`). If system audio is low or muted, the user misses the end of focus/breaks.
  - In `src/App.tsx` (lines 1305–1318), Pomodoro automatically starts counting down the break immediately after focus finishes (and auto-starts focus after break finishes), with no user preference to pause and wait for user confirmation.
- **Why It Matters for Retention:**
  - Students usually keep Switch behind study material; glancing at the taskbar/dock or receiving a desktop notification keeps them anchored in Switch's Pomodoro rhythm instead of forgetting the timer.
- **Technical Implementation Plan:**
  1. Add a `useEffect` in `src/App.tsx` updating `document.title` whenever `pomoIsRunning`, `swIsRunning`, or `cdIsRunning` is active (e.g., `24:15 · Math — Switch`), restoring the default title when idle.
  2. Add OS desktop notifications on focus/break/countdown completion (using `tauri-plugin-notification` in Rust/TS with a clean Web `Notification` fallback).
  3. Add timer behavior preferences (`autoStartBreaks: boolean`, `autoStartNextFocus: boolean`, `enableDesktopNotifications: boolean`, `chimeVolume: number`) to `LayoutSettings` or a dedicated `TimerPreferences` object in `src/types.ts`, persisted in `study_data.json` and editable in `ThemeCustomizer.tsx` ("Layout & Timers").
  4. Add an optional **"Log Elapsed Time"** action when stopping a Countdown/Pomodoro early (if >= 1 minute has elapsed) so interrupted focus isn't wasted.
- **Affected Files:**
  - `src/App.tsx`
  - `src/types.ts`
  - `src/themes.ts`
  - `src/components/ThemeCustomizer.tsx`
  - `src/utils/chimes.ts`
  - `src-tauri/Cargo.toml` / `src-tauri/src/lib.rs` / `src-tauri/capabilities/default.json` (if using `tauri-plugin-notification`)
- **Acceptance Criteria:**
  - Window title displays live `MM:SS` countdown/elapsed time while any timer is running.
  - Desktop notification fires when Pomodoro focus, break, or Countdown completes (when enabled).
  - Users can toggle auto-start breaks and auto-start focus independently.

---

### - [x] Task 5: Add full workspace JSON backup/restore and CSV study-log export
- **Priority:** P0 (Data Safety & Trust)
- **Category:** Portability & Export
- **Problem & Current Behavior:**
  - Users invest heavily in study history (`sessions`), `plantedTrees`, `tasks`, `goals`, `mindMaps`, `customThemes`, and `songPlayRecords`, yet only Mind Maps have an export button (`handleExportJSON` in `src/components/MindMapStudio.tsx` line 241).
  - Moving machines, reinstalling Linux, or experimenting with data carries high risk of total history loss, and students/researchers cannot export their study hours into spreadsheets.
- **Why It Matters for Retention:**
  - High switching cost + zero fear of data loss dramatically increases long-term retention for multi-month power users.
- **Technical Implementation Plan:**
  1. Add a **"Data & Backups"** card inside `ThemeCustomizer.tsx` (or Preferences modal) with:
     - **Export Workspace Backup (`.json`):** Bundles `study_data.json` + `userProfile` + `goals` + `favorites` + `lyrics` metadata with a versioned schema (`exportVersion: 1`, `exportedAt`) and saves via `window.api.saveTextFile()` (with browser Blob fallback).
     - **Import / Restore Backup (`.json`):** Validates JSON schema, shows a preview summary (`X sessions, Y trees, Z tasks, W goals`) before confirming merge or replace, and persists immediately.
  2. Add an **"Export CSV"** button in `src/components/Analytics.tsx` (Verified Study Sessions header) that outputs `date,iso_timestamp,mode,subject,duration_minutes,task_title` via `window.api.saveTextFile()`.
- **Affected Files:**
  - `src/App.tsx`
  - `src/components/ThemeCustomizer.tsx`
  - `src/components/Analytics.tsx`
  - `src/assets/main.css`
- **Acceptance Criteria:**
  - Exporting JSON generates a valid, restorable snapshot of all user data.
  - Importing a backup validates invalid JSON gracefully without corrupting current state.
  - Exporting CSV from Analytics produces a clean spreadsheet-ready file matching the active filters (or all sessions).

---

## Phase 2: Retention Loops, Feature Synergy & Instant Focus Audio

### - [x] Task 6: Bind focus sessions (`Pomodoro`, `Stopwatch`, `Countdown`, `Cinema`) to Tasks & Goal milestones
- **Priority:** P1 (Core Retention Loop)
- **Category:** Cross-Feature Synergy
- **Problem & Current Behavior:**
  - In `src/types.ts` (lines 21–30), `StudySession` only records `subjectId`, `subjectName`, `subjectColor`, `durationMinutes`, `mode`, `timestamp`, and optional `treeType`. There is no link to a `TaskItem` or `GoalItem`.
  - On `Dashboard.tsx` (lines 420–448) and `TaskManager.tsx` (lines 424–489), users can check off tasks, and on `Dashboard.tsx` (lines 286–308) they can click "Start Pomodoro", but there is no **"Focus on this task"** workflow.
  - Completing a study sprint does not notify or update any Goal or Task.
- **Why It Matters for Retention:**
  - Connecting *Intent* (Tasks/Goals) → *Action* (Timer/Cinema) → *Reward* (Forest/Analytics) turns Switch from a collection of separate widgets into a single cohesive habit loop.
- **Technical Implementation Plan:**
  1. Extend `StudySession` in `src/types.ts` with optional `taskId?: string`, `taskTitle?: string`, and `goalId?: string`, plus optional `estimatedPomodoros?: number` / `loggedMinutes?: number` on `TaskItem`.
  2. Add `activeTaskId` and `activeGoalId` state in `src/App.tsx`.
  3. Add a quick **"Focus"** icon button on task rows in `Dashboard.tsx` and `TaskManager.tsx` that sets `activeTaskId` (and auto-selects the task's `subjectId`) and switches to `pomodoro` or `cinematic`.
  4. Show the active task/goal pill inside `Pomodoro.tsx`, `Stopwatch.tsx`, `CountdownTimer.tsx`, and `CinematicFocus.tsx` with a dropdown to change or clear it.
  5. On session completion, show a subtle non-blocking completion toast/prompt: *"Logged 25m on [Task]. Mark task complete?"* (and increment linked Goal progress/milestone if selected), plus show `taskTitle` in `Analytics.tsx` session history.
- **Affected Files:**
  - `src/types.ts`
  - `src/App.tsx`
  - `src/components/Dashboard.tsx`
  - `src/components/TaskManager.tsx`
  - `src/components/Pomodoro.tsx`
  - `src/components/Stopwatch.tsx`
  - `src/components/CountdownTimer.tsx`
  - `src/components/CinematicFocus.tsx`
  - `src/components/Analytics.tsx`
- **Acceptance Criteria:**
  - Clicking "Focus" on any task starts/opens a focus timer pre-tagged with that task and its subject.
  - Completed sessions record the linked `taskTitle` / `goalId` and appear in Analytics.
  - Users can mark the linked task done in one click upon completing a session.

---

### - [x] Task 7: Add built-in Web Audio ambient soundscape mixer (Brown Noise, Rain, Binaural Focus)
- **Priority:** P1 (Day-1 Value & Audio Stickiness)
- **Category:** Audio Engine & Focus Environment
- **Problem & Current Behavior:**
  - Switch currently requires local audio files (`~/Desktop/songs`) or searching online previews (`NamidaPlayer.tsx`) to play any audio. If a user doesn't have local MP3s ready—or wants non-lyrical focus noise while reading—there is zero built-in soundscape support.
  - `CinematicFocus.tsx` provides visual presets (`Rain`, `Matrix`, `Embers`, `Night Sky`, `Neon Horizon`, `Forest Mist`), yet those visual scenes are completely silent unless the user provides a custom MP4 video with audio.
- **Why It Matters for Retention:**
  - Built-in ambient soundscapes (like Brown Noise or Rain paired with Cinema backdrops) give new users instant value in the first 10 seconds without needing local files or internet streams.
- **Technical Implementation Plan:**
  1. Create a lightweight procedural ambient synthesizer module (e.g., `src/utils/ambientSoundscapes.ts` or integrated into `src/audioEngine.ts`) using Web Audio API `AudioBufferSourceNode` / `BiquadFilterNode` / `OscillatorNode` (zero external MP3 asset bloat):
     - **Brown Noise** (deep low-pass filtered noise)
     - **Pink / Soft White Noise**
     - **Steady Rain** (band-pass modulated noise + subtle droplet layer)
     - **Warm Hearth / Crackle** (low rumble + sparse filtered impulses)
     - **40Hz Gamma / 14Hz Beta Binaural Focus** (optional subtle pure carrier tones)
  2. Route ambient channels to a dedicated `ambientMasterGain` connected to `ctx.destination` (independent from the music `<audio>` element so users can mix Rain + Lo-Fi music simultaneously!).
  3. Add an **Ambience** tab in `SoundSettings.tsx` and a compact **Ambience Mixer** popover inside `CinematicFocus.tsx` (optionally auto-matching Cinema preset like `Rain` -> `Steady Rain`, `Embers` -> `Warm Hearth` when toggled on).
  4. Persist ambient channel volumes & active state in `study_data.json` (while respecting browser/WebView autoplay rules by resuming cleanly on user toggle).
- **Affected Files:**
  - `src/utils/ambientSoundscapes.ts` (new)
  - `src/audioEngine.ts`
  - `src/components/SoundSettings.tsx`
  - `src/components/CinematicFocus.tsx`
  - `src/App.tsx`
  - `src/types.ts`
- **Acceptance Criteria:**
  - Users can play and layer 2+ ambient sounds with independent volume sliders completely offline with zero local music files.
  - Ambient audio mixes smoothly alongside local/online music playback and EQ controls.
  - Soundscapes automatically clean up or mute cleanly without crackling or clipping.

---

### - [x] Task 8: Make "The Switch" (Human vs. Hollow mode) functionally distinct and profile-editable
- **Priority:** P1 (Signature Brand Differentiator)
- **Category:** Identity, Engagement & Personalization
- **Problem & Current Behavior:**
  - `OnboardingModal.tsx` asks every user for a **Human Name** and **Hollow Name**, and `App.tsx` prominently features the topbar persona toggle (`handleToggleSwitch`, lines 734–758).
  - Currently, toggling Hollow Mode only switches a badge label, plays `switch_zangetsu.mp3` / `switch.mp3`, flashes the screen, and adds a 2px crimson top border (`.startup-app-viewport.hollow-active` in `src/assets/main.css` line 12951). It has zero behavioral impact on timers, themes, or analytics.
  - Profile names (`humanName`, `hollowName`) cannot be edited after onboarding, and `Dashboard.tsx` doesn't greet the user by their active persona name.
- **Why It Matters for Retention:**
  - "The Switch" is Switch's unique hook compared to generic Pomodoro apps. Making the toggle physically transform the workspace into "deep attack/sprint mode" makes users actively look forward to flipping it when locking in.
- **Technical Implementation Plan:**
  1. Add a **Persona & Switch Rules** configuration inside `ThemeCustomizer.tsx` allowing users to:
     - Edit `humanName` and `hollowName` anytime (persisting via `saveUserProfile` and `saveStudyData`).
     - Configure optional **Hollow Mode Triggers**: e.g., auto-apply a selected Hollow theme (such as `vampiricNeon` / `gothicVoid` / custom), auto-switch Pomodoro duration to an intense sprint preset (e.g., `50m`), auto-open `CinematicFocus`, or adjust audio EQ preset.
  2. Add optional `persona?: 'human' | 'hollow'` on `StudySession` in `src/types.ts` so `Analytics.tsx` can display **Human vs. Hollow Output** (minutes & average session length in each mode).
  3. Display a concise personalized greeting header on `Dashboard.tsx` using `userProfile.humanName` / `userProfile.hollowName`.
  4. Make `OnboardingModal.tsx` friendlier to first-time users who don't know *Bleach* lore by offering helpful one-click default presets (`Regular / Deep Work`) alongside custom names, plus a quick daily-goal & music-folder step.
- **Affected Files:**
  - `src/types.ts`
  - `src/App.tsx`
  - `src/components/OnboardingModal.tsx`
  - `src/components/ThemeCustomizer.tsx`
  - `src/components/Dashboard.tsx`
  - `src/components/Analytics.tsx`
- **Acceptance Criteria:**
  - Users can edit Human/Hollow names and configure Hollow Mode behavior in Preferences.
  - Toggling the Switch smoothly applies configured persona rules and restores Human settings when toggled back.
  - Analytics tracks study time logged in Human vs. Hollow mode.

---

### - [x] Task 9: Add Streak Protection (Streak Freezes & Scheduled Rest Days)
- **Priority:** P1 (Habit Retention)
- **Category:** Gamification & Consistency
- **Problem & Current Behavior:**
  - `streakDays` in `src/components/Dashboard.tsx` (lines 106–132) and `src/components/Analytics.tsx` (lines 82–111) are strictly binary: if `sessions` has a 1-day gap, the streak immediately resets to `0`.
  - Users taking a planned exam break, sick day, or weekend off lose a 30-day streak and often churn out of discouragement.
- **Why It Matters for Retention:**
  - Forgiving streak mechanics ("streak shields" + rest days) are proven to double multi-week habit retention while keeping users honest about real focus days.
- **Technical Implementation Plan:**
  1. Extract streak calculation into a single shared helper (`src/utils/streakUtils.ts`) used by both `Dashboard.tsx` and `Analytics.tsx` (eliminating duplicate calculation logic).
  2. Add `streakSettings` to `study_data.json` / `src/types.ts`:
     - `restDays: number[]` (weekdays `0–6`, e.g., Sunday off doesn't break streak, though studying on a rest day still extends it).
     - `freezeTokens: number` (max e.g. 2–3; earn +1 token for every 7 active study days) and `frozenDates: string[]` (`YYYY-MM-DD` dates automatically shielded by a token when a day is missed).
     - `longestStreak: number` (display "Best Streak" alongside current streak).
  3. Surface streak shield count, rest-day configuration, and a subtle "Streak Protected" badge in `Dashboard.tsx` and `Analytics.tsx`.
- **Affected Files:**
  - `src/utils/streakUtils.ts` (new)
  - `src/types.ts`
  - `src/App.tsx`
  - `src/components/Dashboard.tsx`
  - `src/components/Analytics.tsx`
  - `src/components/ThemeCustomizer.tsx`
- **Acceptance Criteria:**
  - Single shared streak calculation powers Dashboard and Analytics identically.
  - Scheduled rest days and earned Freeze Tokens prevent streak resets cleanly and display longest-ever streak.

---

### - [x] Task 10: Add 12-week / 365-day study consistency heatmap and weekly targets in Analytics
- **Priority:** P1 (Long-Term Motivation)
- **Category:** Analytics & Reflection
- **Problem & Current Behavior:**
  - `src/components/Analytics.tsx` only charts `Past 7 Days` (`weeklyData`, lines 146–167), and `timeRange` toggles only `'all' | '7days'`.
  - There is no multi-week/yearly heatmap, no weekly hours goal bar, and no week-over-week comparison (e.g., `+2.4h vs last week`).
- **Why It Matters for Retention:**
  - Users stay longer when they can visually admire months of accumulated effort and see momentum across weeks, not just a rolling 7-day bar chart.
- **Technical Implementation Plan:**
  1. Add a **Study Consistency Heatmap** card in `src/components/Analytics.tsx` (toggleable between Last 12 Weeks and Full Year), rendering daily cells colored by intensity relative to `dailyGoalHours` with hover tooltips (`Date · Minutes · Sessions · Trees`).
  2. Add a **Weekly Target & Delta** summary (e.g., `This week: 14.5h / 21h target · +18% vs last week`) derived from `dailyGoalHours * activeDaysPerWeek` (or customizable `weeklyGoalHours`).
  3. Expand `timeRange` filter in `Analytics.tsx` to `'7days' | '30days' | '90days' | 'all'`.
- **Affected Files:**
  - `src/components/Analytics.tsx`
  - `src/assets/main.css`
- **Acceptance Criteria:**
  - Heatmap renders accurate daily totals from `sessions` with responsive layout and clear tooltips.
  - Range toggle updates KPIs, donut chart, mode split, and rhythm breakdown for 7d / 30d / 90d / All Time.

---

### - [x] Task 11: Add Forest progression milestones and optional Strict Focus stakes
- **Priority:** P2 (Gamification Depth)
- **Category:** Forest & Focus Motivation
- **Problem & Current Behavior:**
  - In `src/components/Pomodoro.tsx` (lines 44–50), all 5 tree species (`sakura`, `pine`, `oak`, `bonsai`, `willow`) are unconditionally available from minute 0.
  - Cancelling or resetting a running Pomodoro leaves zero feedback in `Forest.tsx`, and `Forest.tsx` has no progression tiers, unlock rewards, or subject-filtering on the island view (the CSS comment on line 6513 of `main.css` even notes *"0 dead"* badges, yet withered trees aren't implemented).
- **Why It Matters for Retention:**
  - Earning new tree variants/island themes over 10h, 25h, 50h, and 100h gives players concrete milestones to chase, while optional Strict Focus keeps users from drifting off mid-sprint.
- **Technical Implementation Plan:**
  1. Add optional `status?: 'alive' | 'withered'` on `PlantedTree` in `src/types.ts` (default `'alive'` for full backwards compatibility).
  2. Add a **"Strict Focus"** toggle on `Pomodoro.tsx` / `CinematicFocus.tsx`: when enabled, clicking Reset/Skip after >60 seconds of focus prompts confirmation (*"Abandoning now will wither this tree"*) and records a withered tree if confirmed (displaying living vs. withered badge counts in `Forest.tsx`).
  3. Add progression tiers & unlockable rare tree variants (or milestone badges like *Sapling Keeper*, *Grove Architect*, *Ancient Sanctuary*) tied to `totalStudyMinutes` and `plantedTrees.filter(t => t.status !== 'withered').length`.
  4. Add a Subject filter chip bar on `Forest.tsx` so users can inspect trees planted per subject.
- **Affected Files:**
  - `src/types.ts`
  - `src/App.tsx`
  - `src/components/Pomodoro.tsx`
  - `src/components/CinematicFocus.tsx`
  - `src/components/Forest.tsx`
  - `src/assets/main.css`
- **Acceptance Criteria:**
  - Existing user trees render normally as `'alive'`.
  - Strict Mode requires explicit confirmation to abort mid-sprint and reflects withered trees accurately in Forest.
  - Forest displays milestone progress and allows filtering by subject.

---

## Phase 3: Power-User Experience, Audio Queueing & Visual Finish

### - [ ] Task 12: Add global keyboard shortcuts and `Ctrl/Cmd+K` Command Palette
- **Priority:** P2 (Power-User Retention)
- **Category:** Navigation & Productivity Speed
- **Problem & Current Behavior:**
  - Only `CinematicFocus.tsx` (`H` and `M`, lines 459–477) and modal `Escape` handlers (`ScientificCalculator.tsx`, `RemixLab.tsx`) listen for keyboard shortcuts.
  - Switching between Overview, Tasks, Pomodoro, Library, and Calculator requires clicking through a 14-item sidebar every time.
- **Why It Matters for Retention:**
  - Keyboard-first desktop users stay far more engaged when they can switch subjects, jump tabs, or start/pause focus in <1 second without breaking flow.
- **Technical Implementation Plan:**
  1. Build a lightweight `CommandPalette.tsx` modal triggered via `Ctrl+K` / `Cmd+K` (or a subtle search trigger in the topbar of `App.tsx`) supporting fuzzy filtering across:
     - All tabs (`Overview`, `Pomodoro`, `Tasks`, `Cinema`, `Calculator`, etc.)
     - Subjects (instant switch)
     - Today's pending Tasks (jump & start focus)
     - Actions (`Toggle Human/Hollow Mode`, `Start/Pause Pomodoro`, `Play/Pause Music`, `Toggle Lyrics`, `Open Preferences`, `Open Sound & EQ`).
  2. Add guarded global shortcuts (skipping whenever focus is inside `<input>`, `<textarea>`, or `<select>`): e.g., `Alt+1..9` tab navigation, `Space` play/pause timer or music (configurable), `Ctrl/Cmd+Shift+S` toggle Human/Hollow switch.
  3. Include a small `?` shortcuts cheat-sheet accessible from the Command Palette footer.
- **Affected Files:**
  - `src/components/CommandPalette.tsx` (new)
  - `src/App.tsx`
  - `src/assets/main.css`
- **Acceptance Criteria:**
  - `Ctrl/Cmd+K` opens the Command Palette anywhere in the app and executes commands via Enter/Arrow keys.
  - Typing inside calculator formulas, search boxes, task inputs, or mind maps never triggers accidental global shortcuts.

---

### - [ ] Task 13: Streamline 14-tab sidebar navigation with a Unified Focus switcher / customizable rail
- **Priority:** P2 (First-Impression & UX Clarity)
- **Category:** Information Architecture
- **Problem & Current Behavior:**
  - The left sidebar in `src/App.tsx` (lines 1647–1835) exposes **14 primary tabs** plus 3 footer utilities—including 3 separate timer tabs (`Pomodoro`, `Stopwatch`, `Countdown`) and 4 separate audio tabs (`Library`, `Remix Lab`, `Cinema`, `Discover`).
  - Meanwhile, `CinematicFocus.tsx` (lines 1216–1238) already shows how clean a unified `Pomodoro | Stopwatch | Countdown` switcher feels in one view.
- **Why It Matters for Retention:**
  - Reducing visual sprawl lowers cognitive overload for new users while preserving every single power feature for advanced users.
- **Technical Implementation Plan:**
  1. Add a **"Unified Focus Timer"** mode (or default Focus view containing a sleek top segmented pill `Pomodoro | Stopwatch | Countdown` while keeping deep-links/dashboard shortcuts working seamlessly).
  2. In `ThemeCustomizer.tsx` ("Layout & Timers"), let users optionally pin/hide secondary studio tabs (`Remix Lab`, `Discover`, `Calculator`, `Mind Maps`) from the sidebar rail (they remain accessible via `Ctrl/Cmd+K` Command Palette even when hidden from the rail).
  3. Ensure compact/icon-only sidebar mode (`.layout-sidebar-compact`) shows clean tooltips on every rail item.
- **Affected Files:**
  - `src/App.tsx`
  - `src/types.ts`
  - `src/themes.ts`
  - `src/components/ThemeCustomizer.tsx`
  - `src/assets/main.css`
- **Acceptance Criteria:**
  - Users can toggle between classic separate timer tabs or unified Focus view, and customize visible sidebar items without losing access to hidden tools.
  - Existing saved `study_active_tab` values migrate cleanly without landing on a dead screen.

---

### - [ ] Task 14: Add custom study playlists, "Up Next" queue, and clear 30s preview vs. full-track badges
- **Priority:** P2 (Audio Studio Retention)
- **Category:** Music Player & Discover
- **Problem & Current Behavior:**
  - In `src/App.tsx` (lines 2136–2153), Library filtering only supports `All`, `MP3`, `M4A`, and `Favorites` (even though Rust scans `wav`, `ogg`, `flac`, `aac`, `opus`, `webm`, `wma` too—meaning WAV remixes from `RemixLab` don't even have a format filter chip). There are no custom playlists (e.g., *Deep Study*, *Nightcore*, *Hollow Mode*) or an interactive "Up Next" playback queue.
  - In `src/utils/musicSearchService.ts` (lines 39–53), iTunes Search returns 30-second previews (`isFullTrack: false`), while Archive.org returns full files (`isFullTrack: true`). In `src/components/NamidaPlayer.tsx` (lines 286–290), iTunes tracks only show a tiny `"Preview"` badge and the `"Download"` button looks identical, confusing users when downloaded files are only 30 seconds long.
- **Why It Matters for Retention:**
  - Music is one of Switch's biggest daily return triggers; reliable playlists/queueing and honest expectations on online downloads prevent frustration.
- **Technical Implementation Plan:**
  1. Add `Playlist` type (`id`, `name`, `songIds`, `createdAt`) in `src/types.ts` and persist playlists in `study_data.json`. Add playlist creation, "Add to Playlist", and **"Play Next / Add to Queue"** actions in Library track rows and a compact Up Next popover on the bottom docked player.
  2. Add a `WAV / Lossless` (or dynamic extension) chip to Library format filters so saved `RemixLab` `.wav` files are easy to filter.
  3. In `NamidaPlayer.tsx`, display explicit duration + badge (`30s Preview · iTunes` vs. `Full Audio · Archive.org`), add a `"Full Tracks Only"` filter toggle, and reflect already-downloaded local files accurately across sessions (comparing normalized artist/title against `localSongs` rather than only session-local `downloadedIds` state).
- **Affected Files:**
  - `src/types.ts`
  - `src/App.tsx`
  - `src/components/NamidaPlayer.tsx`
  - `src/assets/main.css`
- **Acceptance Criteria:**
  - Users can create/manage study playlists, reorder or enqueue tracks in "Up Next", and filter `.wav`/lossless remixes.
  - Online search clearly labels 30-second previews vs. full tracks and remembers previously downloaded songs across restarts.

---

### - [ ] Task 15: Add full `.light-theme` CSS support and built-in light palettes
- **Priority:** P2 (Visual Accessibility & Polish)
- **Category:** Theming & Design System
- **Problem & Current Behavior:**
  - `src/themes.ts` (lines 320–325) toggles `.light-theme` on `document.documentElement`, and `src/components/ThemeCustomizer.tsx` (lines 450–466) actively lets users create Light custom themes.
  - However, `src/assets/main.css` currently contains **zero `.light-theme` rules** and uses hardcoded dark-mode colors across dozens of selectors (e.g., `rgba(255, 255, 255, 0.04)`, `#ffffff` text highlights, `#fca5a5` light error text on translucent red, dark checkmarks `#000000` / `#0b0f19`), causing low contrast or broken surfaces whenever a user selects Light mode.
- **Why It Matters for Retention:**
  - Students studying during daytime in bright libraries or classrooms often prefer a crisp light theme; broken contrast immediately makes the app feel unfinished.
- **Technical Implementation Plan:**
  1. Introduce semantic CSS tokens in `:root` and `.light-theme` inside `src/assets/main.css` (e.g., `--surface-hover`, `--surface-subtle`, `--text-dim`, `--danger-text`, `--danger-bg`, `--shadow-card`) to replace hardcoded `rgba(255, 255, 255, ...)` overlays and low-contrast light-on-light text.
  2. Audit modals (`ThemeCustomizer`, `SoundSettings`, `SubjectManager`, `OnboardingModal`), `Dashboard`, `Tasks`, `Goals`, `Analytics`, `Library`, and `ScientificCalculator` under a Light theme to ensure WCAG-readable contrast.
  3. Add 1–2 curated built-in light themes (e.g., `paper` / *Paper Daylight* and `sageLight` / *Warm Matcha Light*) to `THEMES` in `src/themes.ts` (updating `BuiltinThemeId` in `src/types.ts`).
- **Affected Files:**
  - `src/assets/main.css`
  - `src/themes.ts`
  - `src/types.ts`
- **Acceptance Criteria:**
  - Switching to any built-in or custom Light theme renders crisp borders, hover states, text, charts, calculator keys, and error banners with legible contrast.
  - Dark themes remain visually untouched.
