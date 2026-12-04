# Switch (`Swiitch-remasterd`)

A local-first desktop study, focus, and audio workspace built with **Tauri 2**, **React**, **TypeScript**, and **Rust**.

Switch combines structured focus timers, task/goal scheduling, a growing Focus Forest, an offline Web Audio ambience mixer, an equalizer-backed music/video studio, concept mind mapping, and a scientific calculator inside a single customizable desktop app.

---

## Key Features

### Dual Persona Workspace ("The Switch")
- Toggle between **Human** and **Hollow** modes from the top bar at any time.
- Customize both persona names (or start fast with `Scholar / Deep Focus` or `Ichigo / Zangetsu` presets during onboarding).
- Configure Hollow Mode rules in **Preferences** to automatically switch themes, apply deep-sprint Pomodoro durations, swap equalizer presets, or launch **Cinema** mode — and restore your previous Human workspace snapshot when switching back.

### Focus Timers, Tasks & Goal Synergy
- **Pomodoro**, **Stopwatch**, **Countdown**, and **Cinema** focus modes.
- Bind any focus session directly to a pending **Task** or **Goal** using the focus target selector, or click the play button next to a task on **Overview** or **Tasks** to jump straight into a sprint for it.
- Track accumulated `loggedMinutes` per task, advance goal progress or mark tasks done right from the post-session completion banner, and plan time blocks on your daily schedule.

### Focus Forest & Strict Focus Stakes
- Every completed focus sprint plants a tree in your **Forest**.
- Start with 5 starter species (`Sakura`, `Evergreen Pine`, `Golden Oak`, `Zen Bonsai`, `Glowing Willow`) and unlock rare species (`Crimson Maple` at 5h, `Frost Cedar` at 15h, `Spirit Tree` at 30h) while advancing through Forest Ranks up to **Mythic Canopy**.
- Filter your grove by subject or enable **Strict Focus Stakes** so abandoning a sprint after 60+ seconds plants a withered tree instead of a healthy one.

### Offline Ambience Mixer, Music Studio & Cinema
- **Sound & EQ** includes a multi-band equalizer plus an **Ambience** tab powered by an offline Web Audio synthesizer (`Brown Noise`, `Soft Air (Pink)`, `Gentle Rain`, `Warm Hearth`, and `40Hz Binaural`) with quick presets (`Rainy Study`, `Deep Brown + 40Hz`, `Cozy Hearth`).
- **Library**, **Remix Lab**, **Discover**, and **Cinema** let you play local audio, adjust speed/pitch/reverb, view synced lyrics, and focus inside a looping video backdrop with an integrated inline Ambience mixer.

### Streaks, Shields & Analytics
- **Streak Protection**: Earn a Streak Shield every 7 active study days (up to 3 stored) to guard missed days, plus configure planned **Rest Days** (`Sun`–`Sat`) that preserve your streak without consuming a shield.
- **Analytics**: Inspect `7D`, `30D`, `90D`, or `All Time` study output, Weekly Focus Target deltas, Human vs. Hollow output splits, a `12 Weeks` / `Full Year` consistency heatmap, and CSV export.

### Built-In Study Utilities & Local-First Data
- **Mind Maps** studio, **Scientific Calculator** (with 2D/3D graph plotter), and **Subjects** manager.
- **13 built-in visual themes** (including Obsidian, Amber, Nord, Academia, Gothic, Matrix, Cyberpunk, Synthwave) plus custom theme editing.
- **Zero cloud lock-in**: Your data stays locally on your machine (`study_data.json` / `user_profile.json` + browser `localStorage`) with full JSON backup **Export / Import** in **Preferences**.

---

## Download & Install

### Option 1: Download Prebuilt Desktop Installers (Linux)

Go to the [**GitHub Releases**](https://github.com/HGBYABID/Swiitch-remasterd/releases) page and download the installer matching your Linux distribution from the latest release (`v1.0.0`):

- **Ubuntu / Debian / Linux Mint (`.deb`)**
  ```bash
  sudo apt install ./Switch_1.0.0_amd64.deb
  ```
- **Fedora / RHEL / openSUSE (`.rpm`)**
  ```bash
  sudo dnf install ./Switch-1.0.0-1.x86_64.rpm
  ```
- **Universal Linux (`AppImage`)**
  ```bash
  chmod +x Switch_1.0.0_amd64.AppImage
  ./Switch_1.0.0_amd64.AppImage
  ```
  > If AppImage complains about FUSE on newer Ubuntu releases, make sure `libfuse2` is installed or run with `--appimage-extract-and-run`.

### Option 2: Build from Source (Linux, Windows & macOS)

Windows and macOS users (or anyone wanting the latest development code) can run or package Switch locally from source.

#### Prerequisites
1. **Node.js** `20+` and **pnpm** (`npm install -g pnpm`)
2. **Rust toolchain** (`cargo` & `rustc` via [rustup.rs](https://rustup.rs))
3. **Tauri 2 OS dependencies**: follow the [Tauri Prerequisites](https://v2.tauri.app/start/prerequisites/) for your OS (on Debian/Ubuntu: `libwebkit2gtk-4.1-dev build-essential curl wget file libxdo-dev libssl-dev libayatana-appindicator3-dev librsvg2-dev`).

#### Clone, Run & Package
```bash
git clone https://github.com/HGBYABID/Swiitch-remasterd.git
cd Swiitch-remasterd

# Install frontend dependencies
pnpm install

# Launch the desktop app in development mode
pnpm tauri dev

# Or build native installers for your OS (output goes under src-tauri/target/release/bundle/)
pnpm tauri build
```

---

## Full Usage Guide

1. **First Launch Onboarding**
   - Pick a starter persona preset (`Scholar / Deep Focus` or `Ichigo / Zangetsu`) or type custom Human and Hollow names.
   - Set your daily study goal (`1h`–`8h`) and optionally edit it anytime in **Preferences**.

2. **Navigating the Workspace**
   - Use the left sidebar to jump between **Overview**, **Pomodoro**, **Stopwatch**, **Countdown**, **Forest**, **Tasks**, **Goals**, **Mind Maps**, **Analytics**, **Library**, **Remix Lab**, **Cinema**, **Discover**, and **Calculator**.
   - Click the active subject tag in the top bar (or **Subjects** in the sidebar) to add subjects and switch your current study category.

3. **Running Focused Study Sessions**
   - Pick a Subject, optionally choose a target **Task** or **Goal** from the focus selector, choose your tree species, and start **Pomodoro**, **Stopwatch**, **Countdown**, or **Cinema**.
   - When the session finishes, use the bottom-right completion card to mark the linked task done or increment goal progress.
   - To raise the stakes, turn on **Strict Focus** so quitting a sprint after 60 seconds withers that session's tree.

4. **Customizing "The Switch" (Human ↔ Hollow)**
   - Click the **Human / Hollow** pill in the top bar to switch personas.
   - Open **Preferences** → **Persona & The Switch Rules** to rename personas, pick a Hollow-mode theme, enforce a deep-focus Pomodoro duration, swap EQ presets, or auto-open **Cinema**.

5. **Layering Offline Ambience & Music**
   - Open **Sound & EQ** (top bar or sidebar) → **Ambience** tab to mix Brown Noise, Pink Noise, Rain, Fireplace Hearth, and 40Hz Binaural frequencies—or pick one of the one-click mixes.
   - Inside **Cinema**, click **Ambience** on the toolbar or hit **Match Scene** to sync the ambient mix to your active video backdrop.

6. **Protecting Streaks & Tracking Progress**
   - Open **Preferences** to mark scheduled **Rest Days** (so planned off-days never break your streak) and adjust your **Weekly Goal Hours**.
   - Check **Analytics** for your daily/weekly consistency heatmap, Human vs. Hollow output ratio, session log, and CSV export.

7. **Backing Up Your Data**
   - Open **Preferences** and use **Export Backup** to save a portable JSON snapshot of sessions, tasks, goals, forest trees, mind maps, and preferences, or **Import Backup** to restore on another machine.

---

## Contributing (Suggestions, Updates & Code)

Contributions of all kinds are welcome—feature suggestions, UI feedback, bug reports, docs updates, and pull requests!

- **Suggest a feature or improvement:** Open an issue using the Feature Request template, or browse the roadmap in [TODO.md](./TODO.md) (including Phase 3 & Phase 4 ideas) to discuss or claim an item.
- **Report a bug:** Open an issue with your OS, how you run Switch (`AppImage`, `.deb`, `.rpm`, or `pnpm tauri dev`), steps to reproduce, and screenshots if helpful.
- **Submit code or docs updates:** See [CONTRIBUTING.md](./CONTRIBUTING.md) for the fork/branch workflow and verification checks (`pnpm run build` and `cargo check`).
