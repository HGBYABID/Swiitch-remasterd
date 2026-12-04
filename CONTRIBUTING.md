# Contributing to Switch (`Swiitch-remasterd`)

Thank you for helping improve Switch! Whether you are sharing an idea, reporting a bug, updating documentation, or writing code, your contributions are welcome.

---

## 1. Suggesting Features or Improvements

You don't need to write code to contribute:

1. Check [TODO.md](./TODO.md) and existing [GitHub Issues](https://github.com/HGBYABID/Swiitch-remasterd/issues) to see if your idea is already planned or discussed (especially Phase 3 & Phase 4 roadmap items).
2. Open a new issue using the **Feature Request** template.
3. Describe:
   - What workflow or problem it solves
   - How you imagine using it in the app (Pomodoro, Forest, Ambience, Analytics, Audio, etc.)
   - Any edge cases (offline mode, persistence, Human/Hollow persona behavior)

---

## 2. Reporting Bugs

If something breaks or behaves unexpectedly:

1. Open a new issue using the **Bug Report** template.
2. Include:
   - Your OS and architecture (e.g., Ubuntu 24.04 x86_64)
   - Install method (`.deb`, `.rpm`, `.AppImage`, or `pnpm tauri dev`)
   - Clear steps to reproduce
   - Expected vs. actual behavior (plus terminal logs or screenshots if available)

---

## 3. Contributing Code or Documentation Updates

### Local Setup

Make sure you have **Node.js 20+**, **pnpm**, and **Rust/Cargo** (plus [Tauri 2 OS prerequisites](https://v2.tauri.app/start/prerequisites/)) installed:

```bash
# 1. Fork the repository on GitHub, then clone your fork
git clone https://github.com/<your-username>/Swiitch-remasterd.git
cd Swiitch-remasterd

# 2. Install frontend dependencies
pnpm install

# 3. Start the desktop app in dev mode
pnpm tauri dev
```

### Project Layout

- `src/App.tsx` — Main workspace shell, state persistence, Human/Hollow Switch logic, and session orchestration
- `src/types.ts` & `src/themes.ts` — Shared TypeScript interfaces, theme catalog, and default preferences
- `src/components/` — Feature views (`Pomodoro`, `Forest`, `Analytics`, `TaskManager`, `GoalManager`, `SoundSettings`, `CinematicFocus`, `MindMapStudio`, `ScientificCalculator`, `ThemeCustomizer`, etc.)
- `src/utils/` — Pure helpers (`streakUtils.ts`, `forestMilestones.ts`, `ambientSoundscapes.ts`, `notifications.ts`, etc.)
- `src-tauri/` — Tauri 2 Rust backend (`src/lib.rs`, `tauri.conf.json`) for local JSON persistence, audio helpers, and packaging

### Workflow & Quality Checklist

1. Create a descriptive branch from `main`:
   ```bash
   git checkout -b feat/short-description
   ```
2. Keep changes focused and maintain existing persistence compatibility (`localStorage` + `study_data.json` + JSON backup export/import) so existing user data never breaks.
3. Before opening a Pull Request, run the verification checks:
   ```bash
   # TypeScript type-check & production Vite bundle
   pnpm run build

   # Rust backend compilation check
   cd src-tauri && cargo check
   ```
4. Commit your changes clearly and open a Pull Request against `main` describing what changed, why, and how you tested it.
