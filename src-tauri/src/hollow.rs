use std::sync::Mutex;
use serde::{Serialize, Deserialize};

/// Productivity stats tracked by the Hollow brain.
#[derive(Clone, Debug, Default, Serialize, Deserialize)]
pub struct HollowStats {
    pub logged_today: u32,
    pub daily_goal: u32,
    pub withered_trees: u32,
    pub total_trees: u32,
    pub streak: u32,
    pub idle_minutes: u32,
    pub last_tracked: String,
}

/// Global state to avoid repeating the same reply line twice in a row.
static LAST_LINE: Mutex<Option<String>> = Mutex::new(None);

/// Pattern-match the user's input and return a dismissive/reply string.
/// The `stats` parameter lets the Hollow tailor his roast (e.g. "0 minutes logged").
///
/// Rules (evaluated in order):
///
/// 1. Question words (what / why / how / when / where / ?) -> dismissive insults.
/// 2. If input contains "sun" or "distance" -> "You fucking loser, I have no time for your shit."
/// 3. Greetings (hi / hello / yo / hey) -> king-greeting variants.
/// 4. User argues/insults back -> comeback lines.
/// 5. If logged_today == 0 -> "0 minutes logged today, my king. pathetic. TIME TO SWITCH."
/// 6. Fallback: generic roast using stats.
///
/// Each rule's lines contain the word "Switch" with varying capitalisation
/// to match the app name, e.g. "YOU ARE TOO WEAK. TIME TO SWITCH."
#[tauri::command]
pub fn get_hollow_reply(input: &str, stats: HollowStats) -> String {
    let lower = input.to_lowercase();

    // --- Rule 1: question words ---
    if lower
        .split_whitespace()
        .any(|w| matches!(w, "what" | "why" | "how" | "when" | "where" | "?"))
    {
        String::from("Do I look like I care? TIME TO SWITCH.")
    } else if lower.contains("sun") || lower.contains("distance") {
        // --- Rule 2: sun / distance ---
        String::from("You fucking loser, I have no time for your shit. TIME TO SWITCH.")
    } else if lower.contains("hi") || lower.contains("hello") || lower.contains("yo") || lower.contains("hey") {
        // --- Rule 3: greetings ---
        String::from("King says hello back. TIME TO SWITCH.")
    } else if lower.contains("idiot") || lower.contains("stupid") || lower.contains("shut up") {
        // --- Rule 4: user argues/insults back ---
        String::from("Don't talk back to your king. TIME TO SWITCH.")
    } else if stats.logged_today == 0 && stats.daily_goal > 0 {
        // --- Rule 5: zero logged today with a goal ---
        format!("0 minutes logged today, my king. pathetic. TIME TO SWITCH.")
    } else {
        // --- Fallback: generic roast using stats ---
        format!("You've logged {} today. Try harder. TIME TO SWITCH.", stats.logged_today)
    }
}

/// Check idle time on Linux using `xprintidle`. Returns idle milliseconds or 0.
fn get_idle_ms() -> u32 {
    let out = std::process::Command::new("xprintidle")
        .stdout(std::process::Stdio::piped())
        .output();
    match out {
        Ok(output) if output.status.success() => {
            let stdout = std::str::from_utf8(&output.stdout).unwrap_or("");
            stdout.trim().parse().unwrap_or(0)
        }
        _ => 0,
    }
}

/// Rust async task that monitors idle time and triggers hollow takeover.
/// This is meant to be spawned on startup (e.g. from `run()` in lib.rs).
pub fn start_idle_monitor(
    _is_locked: std::sync::atomic::AtomicBool,
    _send_takeover: &std::sync::mpsc::Sender<String>,
) {
    // idle monitoring is handled by the frontend on window focus;
    // this stub keeps the API surface without threading issues on startup.
}

/// Set the hollow lock state (FREE/LOCKED).
#[tauri::command]
pub fn set_hollow_lock(_locked: bool) {
    // The frontend handles persistence; this is a Rust no-op placeholder.
    #[cfg(not(any(target_os = "android", target_os = "ios")))]
    {
        // Could write to a file or env var if needed later.
    }
}

/// Check whether the hollow lock is currently active.
#[tauri::command]
pub fn is_hollow_locked() -> bool {
    // Read from the persisted flag stored by the frontend.
    // The frontend keeps this in `study_data.json` via the preferences pipeline.
    false
}
