# Switch (`Swiitch-remasterd`)

A local-first desktop study, focus, and audio workspace built with **Tauri 2**, **React**, **TypeScript**, and **Rust**.

Switch combines structured focus timers, task/goal scheduling, a growing Focus Forest, an offline Web Audio ambience mixer, an equalizer-backed music/video studio, concept mind mapping, and a simple calculator inside a single customizable desktop app.

---

## Key Features

### Dual Persona Workspace ("The Switch")
- Toggle between **Human** and **Hollow** modes from the top bar at any time.
- Customize both persona names (or start fast with `Scholar / Deep Focus` or `Ichigo / Zangetsu` presets during onboarding).
- Configure Hollow Mode rules in **Preferences** to automatically switch themes, apply deep-sprint Pomodoro durations, swap equalizer presets, or launch **Cinema** mode — and restore your previous Human workspace snapshot when switching back.

### Keyboard Shortcuts
- `Space` — play/pause the current library track, or the loaded Video Play stream.
- `←` / `→` — previous / next library track.
- `↑` / `↓` — raise/lower volume by 5% (Video Play volume when a video is loaded).
- `Ctrl/Cmd + K` — open the command palette.
- Cinema mode ignores the media keys so its looping backdrop is never interrupted.

### Focus Timers, Tasks & Goal Synergy
- **Pomodoro**, **Stopwatch**, **Countdown**, and **Cinema** focus modes.
- Bind any focus session directly to a pending **Task** or **Goal** using the focus target selector, or click the play button next to a task on **Overview** or **Tasks** to jump straight into a sprint for it.
- Track accumulated `loggedMinutes` per task, advance goal progress or mark tasks done right from the post-session completion banner, and plan time blocks on your daily schedule.
- **Count-based tasks** track per-rep progress (for example 25 push-ups) and can be opened straight into a focus timer so elapsed time is recorded with the count.

### Focus Forest & Strict Focus Stakes
- Every completed focus sprint plants a tree in your **Forest**.
- Start with 5 starter species (`Sakura`, `Evergreen Pine`, `Golden Oak`, `Zen Bonsai`, `Glowing Willow`) and unlock rare species (`Crimson Maple` at 5h, `Frost Cedar` at 15h, `Spirit Tree` at 30h) while advancing through Forest Ranks up to **Mythic Canopy**.
- Filter your grove by subject or enable **Strict Focus Stakes** so abandoning a sprint after 60+ seconds plants a withered tree instead of a healthy one.

### Offline Ambience Mixer, Music Studio, Video Play & Cinema
- **Sound & EQ** includes a multi-band equalizer plus an **Ambience** tab powered by an offline Web Audio synthesizer (`Brown Noise`, `Soft Air (Pink)`, `Gentle Rain`, `Warm Hearth`, and `40Hz Binaural`) with quick presets (`Rainy Study`, `Deep Brown + 40Hz`, `Cozy Hearth`).
- **Library**, **Remix Lab**, **Discover**, **Video Play**, and **Cinema** let you play local audio, adjust speed/pitch/reverb, watch/download synced videos in-app, view synced lyrics, and focus inside a looping video backdrop with an integrated inline Ambience mixer.
- **Discover** recommends genres and artists from your own play counts and listening time, with a day-seeded exploration slot so the suggestions stay local, deterministic, and varied.

### Embedded AI Workspace
- **AI Workspace** hosts **Qwen** and **DeepSeek** side by side inside isolated HTTPS-only child webviews with a shared prompt bar, keeping your web sign-in session local to the desktop app.

### Streaks, Shields & Analytics
- **Streak Protection**: Earn a Streak Shield every 7 active study days (up to 3 stored) to guard missed days, plus configure planned **Rest Days** (`Sun`–`Sat`) that preserve your streak without consuming a shield.
- **Analytics**: Inspect `7D`, `30D`, `90D`, or `All Time` study output, Weekly Focus Target deltas, Human vs. Hollow output splits, a `12 Weeks` / `Full Year` consistency heatmap, and CSV export.

### Built-In Study Utilities & Local-First Data
- **Mind Maps** studio, **Notes** studio (Markdown editing, tags, pinning, search, and Obsidian-compatible frontmatter import/export), **Calculator**, and **Subjects** manager.
- **14 built-in visual themes** (including the default **Paper & Ink**, **Electric Lime**, Amber, Monochrome, Emerald, Nord, Sepia, Violet, Cobalt, Indigo, Orchid, Matrix, Cyan, and Synthwave) plus custom theme editing.
- **Zero cloud lock-in**: Your data stays locally on your machine (`study_data.json` / `user_profile.json` + browser `localStorage`) with full JSON backup **Export / Import** in **Preferences**.

---

## Download & Install

### Option 1: One-Click Browser Download (Linux & Android)

Click a link below to download the latest installer directly in your web browser (auto-updated from `main`), or browse all versions on [**GitHub Releases**](https://github.com/HGBYABID/Swiitch-remasterd/releases):

| Format | Best for | Direct Download |
| --- | --- | --- |
| **Android APK** | Android phones & tablets | [**Download `Switch-android.apk`**](https://github.com/HGBYABID/Swiitch-remasterd/releases/latest/download/Switch-android.apk) |
| **AppImage** (Portable Executable) | Any Linux distribution | [**Download `Switch-linux-x86_64.AppImage`**](https://github.com/HGBYABID/Swiitch-remasterd/releases/latest/download/Switch-linux-x86_64.AppImage) |
| **`.deb` Package** | Ubuntu, Debian, Linux Mint, Pop!_OS | [**Download `Switch-linux-amd64.deb`**](https://github.com/HGBYABID/Swiitch-remasterd/releases/latest/download/Switch-linux-amd64.deb) |
| **`.rpm` Package** | Fedora, RHEL, openSUSE | [**Download `Switch-linux-x86_64.rpm`**](https://github.com/HGBYABID/Swiitch-remasterd/releases/latest/download/Switch-linux-x86_64.rpm) |

#### Run from your Desktop or Phone (No Terminal Needed)

- **Android Phone (`.apk`)**
  1. Tap [**Download `Switch-android.apk`**](https://github.com/HGBYABID/Swiitch-remasterd/releases/latest/download/Switch-android.apk) in your phone browser and open the downloaded file to install.
  2. Works 100% standalone offline (for single-device users), or open **Preferences → Device Sync** to pair with your Switch PC over home Wi-Fi (or a production account server).

- **Universal Linux (`AppImage`)**
  1. Click [**Download `Switch-linux-x86_64.AppImage`**](https://github.com/HGBYABID/Swiitch-remasterd/releases/latest/download/Switch-linux-x86_64.AppImage) in your browser (`Downloads` folder).
  2. Open your file manager, right-click `Switch-linux-x86_64.AppImage` → **Properties** → **Permissions**, and enable **Allow executing file as program** (or **Executable as Program**).
  3. Double-click `Switch-linux-x86_64.AppImage` to run Switch.
  > **Note for Ubuntu 22.04+ / 24.04+:** Linux browsers download files without execute permission, and AppImages require FUSE (`libfuse2` / `libfuse2t64`). If double-clicking does not open the app, install the `.deb` package instead or run `./Switch-linux-x86_64.AppImage --appimage-extract-and-run` once in terminal.

- **Ubuntu / Debian / Linux Mint (`.deb`)**
  1. Click [**Download `Switch-linux-amd64.deb`**](https://github.com/HGBYABID/Swiitch-remasterd/releases/latest/download/Switch-linux-amd64.deb) in your browser.
  2. Double-click the downloaded `.deb` file (or right-click → **Open With Software Install / App Center**) and click **Install**. Switch will appear in your application launcher.

- **Fedora / RHEL / openSUSE (`.rpm`)**
  1. Click [**Download `Switch-linux-x86_64.rpm`**](https://github.com/HGBYABID/Swiitch-remasterd/releases/latest/download/Switch-linux-x86_64.rpm) in your browser.
  2. Double-click the downloaded `.rpm` file to open your graphical software installer and click **Install**.

<details>
<summary>Prefer terminal commands?</summary>

```bash
# Universal Linux (AppImage)
chmod +x ~/Downloads/Switch-linux-x86_64.AppImage
~/Downloads/Switch-linux-x86_64.AppImage

# Ubuntu / Debian / Linux Mint (.deb)
sudo apt install ~/Downloads/Switch-linux-amd64.deb

# Fedora / RHEL / openSUSE (.rpm)
sudo dnf install ~/Downloads/Switch-linux-x86_64.rpm
```

</details>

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
   - Use the left sidebar to jump between **Overview**, **Pomodoro**, **Stopwatch**, **Countdown**, **Forest**, **Tasks**, **Goals**, **Mind Maps**, **Notes**, **Analytics**, **Library**, **Remix Lab**, **Cinema**, **Discover**, **Video Play**, **AI Workspace**, and **Calculator**.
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

8. **Offline-First Sync (Phone ↔ PC / 1TB Drive Vault)**
   - **Single-Device Mode (Default):** Use Switch offline on just a laptop or just a phone with zero account required.
   - **PC Vault + Wi-Fi Sync:** On desktop, open **Preferences → Device Sync**, optionally pick your 1TB hard drive folder as the SQLite vault location, and turn on **Start Phone Wi-Fi Server** to get a pairing code and QR bundle.
   - **Phone Field Sync:** Track sessions, tasks, goals, and trees completely offline on your phone; when back on Wi-Fi with your PC open, changes merge conflict-free (`updatedAt` + tombstones) in both directions.
   - **Standalone Production Server:** Compile `cargo build --release --bin switch_server` (`SWITCH_DATA_DIR=/var/lib/switch`) to run the same sync + multi-user account vault on an always-on server.

---

## Contributing (Suggestions, Updates & Code)

Contributions of all kinds are welcome—feature suggestions, UI feedback, bug reports, docs updates, and pull requests!

- **Suggest a feature or improvement:** Open an issue using the Feature Request template, or browse the roadmap in [TODO.md](./TODO.md) (including Phase 3 & Phase 4 ideas) to discuss or claim an item.
- **Report a bug:** Open an issue with your OS, how you run Switch (`AppImage`, `.deb`, `.rpm`, or `pnpm tauri dev`), steps to reproduce, and screenshots if helpful.
- **Submit code or docs updates:** See [CONTRIBUTING.md](./CONTRIBUTING.md) for the fork/branch workflow and verification checks (`pnpm run build` and `cargo check`).
