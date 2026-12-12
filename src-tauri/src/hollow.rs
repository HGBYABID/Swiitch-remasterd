use serde::{Deserialize, Serialize};
use std::sync::atomic::{AtomicBool, AtomicUsize, Ordering};
use std::sync::Mutex;

/// Productivity stats the frontend hands to the Hollow on every message.
#[derive(Clone, Debug, Default, Serialize, Deserialize)]
pub struct HollowStats {
    #[serde(default)]
    pub logged_today: u32,
    #[serde(default)]
    pub daily_goal: u32,
    #[serde(default)]
    pub withered_trees: u32,
    #[serde(default)]
    pub total_trees: u32,
    #[serde(default)]
    pub streak: u32,
    #[serde(default)]
    pub idle_minutes: u32,
    #[serde(default)]
    pub last_tracked: String,
}

/// Current lock state of the Hollow. The frontend persists it; Rust only
/// mirrors it for the lifetime of the process.
static HOLLOW_LOCKED: AtomicBool = AtomicBool::new(false);

/// Rotates through reply variants and prevents the same line twice in a row.
static LINE_CURSOR: AtomicUsize = AtomicUsize::new(0);
static LAST_LINE: Mutex<Option<String>> = Mutex::new(None);

fn pick(candidates: &[&str]) -> String {
    let start = LINE_CURSOR.fetch_add(1, Ordering::Relaxed);
    let mut choice = candidates[start % candidates.len()].to_string();

    if let Ok(mut last) = LAST_LINE.lock() {
        if candidates.len() > 1 && last.as_deref() == Some(choice.as_str()) {
            choice = candidates[(start + 1) % candidates.len()].to_string();
        }
        *last = Some(choice.clone());
    }

    choice
}

fn words(input: &str) -> Vec<String> {
    input
        .to_lowercase()
        .split(|c: char| !c.is_alphanumeric())
        .filter(|word| !word.is_empty())
        .map(str::to_string)
        .collect()
}

fn has_word(tokens: &[String], needle: &str) -> bool {
    tokens.iter().any(|word| word == needle)
}

/// Pattern-match the user's input and return a dismissive reply.
///
/// Rules, evaluated in order:
///
/// 1. Wh-questions or a question mark           -> dismissive non-answers.
/// 2. "sun" / "distance"                        -> the Hollow's least favourite topics.
/// 3. Greetings                                 -> sarcastic greetings.
/// 4. Insults / arguing back                    -> comebacks.
/// 5. Nothing logged today                      -> zero-minute shaming.
/// 6. Long idle time                            -> idle shaming.
/// 7. Withered trees / streaks / progress fallen back on for the roast.
#[tauri::command]
pub fn get_hollow_reply(input: &str, stats: HollowStats) -> String {
    let lower = input.to_lowercase();
    let tokens = words(input);

    let is_question = lower.contains('?')
        || [
            "what", "why", "how", "when", "where", "who", "whom", "whose", "which",
        ]
        .iter()
        .any(|word| has_word(&tokens, word));

    if is_question {
        return pick(&[
            "Do I look like I care? TIME TO SWITCH.",
            "Questions are just excuses with extra steps. TIME TO SWITCH.",
            "I only answer to results. You have none. TIME TO SWITCH.",
        ]);
    }

    if lower.contains("sun") || lower.contains("distance") {
        return String::from("You fucking loser, I have no time for your shit. TIME TO SWITCH.");
    }

    let is_greeting = ["hi", "hello", "hey", "yo", "sup", "greetings"]
        .iter()
        .any(|word| has_word(&tokens, word));

    if is_greeting {
        return pick(&[
            "King says hello back. Now get to work. TIME TO SWITCH.",
            "Oh, you remembered I exist. Cute. TIME TO SWITCH.",
            "Hello, my king. The clock kept running while you were gone. TIME TO SWITCH.",
        ]);
    }

    let is_insult = ["idiot", "stupid", "dumb", "loser", "useless", "pathetic"]
        .iter()
        .any(|word| has_word(&tokens, word))
        || lower.contains("shut up")
        || lower.contains("hate you");

    if is_insult {
        return pick(&[
            "Don't talk back to your king. TIME TO SWITCH.",
            "Every word you waste is a minute you owe me. TIME TO SWITCH.",
            "You can hate me. You cannot ignore the clock. TIME TO SWITCH.",
        ]);
    }

    if stats.logged_today == 0 {
        return String::from("0 minutes logged today, my king. pathetic. TIME TO SWITCH.");
    }

    if stats.idle_minutes >= 30 {
        return format!(
            "{} minutes of nothing. I counted every one. TIME TO SWITCH.",
            stats.idle_minutes
        );
    }

    if stats.withered_trees > 0 {
        return format!(
            "{} withered tree{} under your watch. Do better. TIME TO SWITCH.",
            stats.withered_trees,
            if stats.withered_trees == 1 { "" } else { "s" }
        );
    }

    if stats.daily_goal > 0 {
        return pick(&[
            "You've logged some of it. Not enough. TIME TO SWITCH.",
            "The goal is still waiting, my king. TIME TO SWITCH.",
        ]);
    }

    if stats.streak > 0 {
        return format!(
            "A {} day streak and this is all you have to show? TIME TO SWITCH.",
            stats.streak
        );
    }

    format!(
        "You've logged {} today. Try harder. TIME TO SWITCH.",
        stats.logged_today
    )
}

/// Mirror the frontend's FREE/LOCKED choice for the current session.
#[tauri::command]
pub fn set_hollow_lock(locked: bool) {
    HOLLOW_LOCKED.store(locked, Ordering::Relaxed);
}

#[tauri::command]
pub fn is_hollow_locked() -> bool {
    HOLLOW_LOCKED.load(Ordering::Relaxed)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn stats(logged: u32, goal: u32) -> HollowStats {
        HollowStats {
            logged_today: logged,
            daily_goal: goal,
            ..HollowStats::default()
        }
    }

    #[test]
    fn every_reply_says_switch() {
        for input in ["what is this", "hello", "you idiot", "sun", "study"] {
            let reply = get_hollow_reply(input, stats(0, 60));
            assert!(
                reply.to_lowercase().contains("switch"),
                "reply missing SWITCH: {reply}"
            );
        }
    }

    #[test]
    fn questions_are_dismissed() {
        let reply = get_hollow_reply("what should I do", stats(30, 60));
        assert!(reply.contains("TIME TO SWITCH"));
        assert!(!reply.contains("0 minutes logged"));
    }

    #[test]
    fn greeting_does_not_fire_on_think() {
        let reply = get_hollow_reply("I think I should study", stats(30, 60));
        assert!(!reply.contains("King says hello"));
    }

    #[test]
    fn actual_greeting_is_recognised() {
        let reply = get_hollow_reply("hey", stats(30, 60));
        assert!(reply.to_lowercase().contains("switch"));
    }

    #[test]
    fn zero_logged_is_shamed() {
        let reply = get_hollow_reply("I am working", stats(0, 60));
        assert_eq!(
            reply,
            "0 minutes logged today, my king. pathetic. TIME TO SWITCH."
        );
    }

    #[test]
    fn sun_is_rejected() {
        let reply = get_hollow_reply("tell me about the sun", stats(30, 60));
        assert!(reply.contains("You fucking loser"));
    }
}
