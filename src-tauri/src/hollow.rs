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

const QUESTIONS: &[&str] = &[
    "Do I look like I care? TIME TO SWITCH.",
    "Questions are just excuses with extra steps. TIME TO SWITCH.",
    "I only answer to results. You have none. TIME TO SWITCH.",
    "Ask the clock. It's the only thing here that tells the truth. TIME TO SWITCH.",
    "You already know the answer. You just want permission to be lazy. TIME TO SWITCH.",
    "Wrong question. The right one is: why are you still sitting there? TIME TO SWITCH.",
    "I'm a shadow, not your tutor. Go find out. TIME TO SWITCH.",
    "Every question buys you another minute of nothing. TIME TO SWITCH.",
];

const SUN_REPLIES: &[&str] = &[
    "You fucking loser, I have no time for your shit. TIME TO SWITCH.",
    "The sun? I live in the dark. Like your progress. TIME TO SWITCH.",
    "Distance is what you keep putting between yourself and the work. TIME TO SWITCH.",
    "Mention the sun again and I'll bury the rest of your day. TIME TO SWITCH.",
];

const GREETING_WORDS: &[&str] = &[
    "hi", "hello", "hey", "yo", "sup", "greetings", "howdy", "hiya", "heya",
    "morning", "afternoon", "evening",
];

const GREETINGS: &[&str] = &[
    "King says hello back. Now get to work. TIME TO SWITCH.",
    "Oh, you remembered I exist. Cute. TIME TO SWITCH.",
    "Hello, my king. The clock kept running while you were gone. TIME TO SWITCH.",
    "Greetings, your majesty. Your throne is a desk chair. TIME TO SWITCH.",
    "Hey. The work didn't greet me while you were away. TIME TO SWITCH.",
    "You say hello like you brought progress. You didn't. TIME TO SWITCH.",
    "Welcome back to the only place that never lies to you. TIME TO SWITCH.",
    "A greeting? Save the manners for people who deserve them. TIME TO SWITCH.",
    "Hello. I was counting the seconds you wasted. TIME TO SWITCH.",
    "Yo. The grind doesn't do small talk. TIME TO SWITCH.",
    "Morning, afternoon, evening — it's all late. TIME TO SWITCH.",
    "Hi. Now prove you're more than a pulse. TIME TO SWITCH.",
];

const FAREWELL_WORDS: &[&str] = &[
    "bye", "goodbye", "farewell", "cya", "goodnight", "night", "leaving",
];

const FAREWELLS: &[&str] = &[
    "Leaving? The work stays. TIME TO SWITCH.",
    "Goodbye. I'll be here when the guilt brings you back. TIME TO SWITCH.",
    "Run along. The clock and I will keep score. TIME TO SWITCH.",
    "You can leave the room. You can't leave the debt. TIME TO SWITCH.",
    "Sleep well. Tomorrow you'll owe me double. TIME TO SWITCH.",
    "See you later. Later is where your goals go to die. TIME TO SWITCH.",
];

const INSULT_WORDS: &[&str] = &[
    "idiot", "stupid", "dumb", "loser", "useless", "pathetic", "moron", "clown",
    "fool", "trash", "garbage",
];

const INSULTS: &[&str] = &[
    "Don't talk back to your king. TIME TO SWITCH.",
    "Every word you waste is a minute you owe me. TIME TO SWITCH.",
    "You can hate me. You cannot ignore the clock. TIME TO SWITCH.",
    "Careful. I'm the only one here who tells you the truth. TIME TO SWITCH.",
    "Insults? From you? That's the most effort I've seen all day. TIME TO SWITCH.",
    "Keep talking. The work is getting further away. TIME TO SWITCH.",
    "You're not angry at me. You're angry at the mirror. TIME TO SWITCH.",
    "Say it again and I'll add it to your tab. TIME TO SWITCH.",
];

const THANKS_WORDS: &[&str] = &["thank", "thanks", "thx", "ty", "appreciate"];

const THANKS: &[&str] = &[
    "Don't thank me. Thank the part of you that hasn't quit yet. TIME TO SWITCH.",
    "Gratitude doesn't log minutes. TIME TO SWITCH.",
    "Save your thanks for the version of you that finishes. TIME TO SWITCH.",
    "You're welcome. Now repay me in work. TIME TO SWITCH.",
    "Thanks are cheap. Results are not. TIME TO SWITCH.",
];

const APOLOGY_WORDS: &[&str] = &[
    "sorry", "apologies", "apologize", "apology", "forgive",
];

const APOLOGIES: &[&str] = &[
    "Sorry doesn't undo the idle time. TIME TO SWITCH.",
    "Apologize to the clock, not to me. TIME TO SWITCH.",
    "I don't forgive. I keep receipts. TIME TO SWITCH.",
    "Good. Guilt is fuel. Use it. TIME TO SWITCH.",
    "Your apology is noted and worthless. TIME TO SWITCH.",
];

const AFFECTION_WORDS: &[&str] = &[
    "love", "adore", "proud", "handsome", "smart", "genius",
];

const AFFECTION: &[&str] = &[
    "Love? Earn it. TIME TO SWITCH.",
    "Flattery won't buy you a shorter session. TIME TO SWITCH.",
    "You love me because I'm the only one honest with you. TIME TO SWITCH.",
    "Save the sweet talk for after the work. TIME TO SWITCH.",
    "I'm not your friend. I'm your consequence. TIME TO SWITCH.",
];

const PROCRASTINATION_WORDS: &[&str] = &[
    "later", "tomorrow", "tired", "bored", "lazy", "break", "sleep", "sleeping",
    "procrastinate", "procrastinating", "delay", "delaying",
];

const PROCRASTINATION: &[&str] = &[
    "Later is a lie you tell your future self. TIME TO SWITCH.",
    "Tired? The work is tired of waiting. TIME TO SWITCH.",
    "Five more minutes is how goals die. TIME TO SWITCH.",
    "Boredom is just fear wearing a cheap coat. TIME TO SWITCH.",
    "Rest is earned. You haven't earned it. TIME TO SWITCH.",
    "One more video. One more lie. TIME TO SWITCH.",
    "You can rest when the timer says so. TIME TO SWITCH.",
    "Sleep is just death with a blanket. Get up. TIME TO SWITCH.",
    "Procrastination is a slow way of saying you don't want it enough. TIME TO SWITCH.",
    "You've had enough breaks to last a lifetime. TIME TO SWITCH.",
];

const DISTRACTION_WORDS: &[&str] = &[
    "game", "gaming", "youtube", "tiktok", "instagram", "reddit", "netflix",
    "anime", "movie", "movies", "scroll", "scrolling", "phone", "discord",
    "twitch", "series", "tv", "television", "twitter", "facebook", "snapchat",
];

const DISTRACTIONS: &[&str] = &[
    "The screen doesn't love you back. TIME TO SWITCH.",
    "Your feed is eating your future one swipe at a time. TIME TO SWITCH.",
    "Close the tab. The void can wait. TIME TO SWITCH.",
    "You're not relaxing. You're escaping. TIME TO SWITCH.",
    "That video won't remember you. The work will. TIME TO SWITCH.",
    "Put the phone down before it puts your goals down. TIME TO SWITCH.",
    "You call it a break. I call it surrender. TIME TO SWITCH.",
    "There is no algorithm that will make you disciplined. TIME TO SWITCH.",
];

const SELF_DOUBT_WORDS: &[&str] = &[
    "sad", "depressed", "anxiety", "anxious", "stressed", "stress",
    "overwhelmed", "failing", "failed", "failure", "worthless", "quit",
    "quitting", "hopeless", "burnout", "burnt", "exhausted",
];

const SELF_DOUBT: &[&str] = &[
    "Good. Doubt means you're finally paying attention. TIME TO SWITCH.",
    "You're not worthless. You're just behind. TIME TO SWITCH.",
    "Crying won't move the clock. Work might. TIME TO SWITCH.",
    "You don't need confidence. You need a start. TIME TO SWITCH.",
    "Failure is data. Stop mourning it. TIME TO SWITCH.",
    "Quit if you want. The Hollow will remember. TIME TO SWITCH.",
    "You've survived worse than a deadline. TIME TO SWITCH.",
    "No one is coming to save you. Good. You don't need them. TIME TO SWITCH.",
];

const PROGRESS_WORDS: &[&str] = &[
    "done", "finished", "completed", "studied", "worked", "practiced", "wrote",
    "written", "accomplished", "succeeded",
];

const PROGRESS: &[&str] = &[
    "Done? Then do the next thing. TIME TO SWITCH.",
    "One finished task doesn't make you safe. TIME TO SWITCH.",
    "Good. The bar was on the floor, but good. TIME TO SWITCH.",
    "You finished. I'm almost impressed. Almost. TIME TO SWITCH.",
    "Progress noted. Momentum is the only thing that counts now. TIME TO SWITCH.",
    "That's one. The day is not over. TIME TO SWITCH.",
];

const STUDY_WORDS: &[&str] = &[
    "study", "studying", "work", "working", "focus", "focused", "homework",
    "exam", "exams", "revision", "revise", "assignment", "project", "practice",
    "practicing", "read", "reading", "learn", "learning", "class", "lecture",
    "notes",
];

const STUDY: &[&str] = &[
    "Talking about it is not doing it. TIME TO SWITCH.",
    "Good. Now do it without announcing it. TIME TO SWITCH.",
    "The work doesn't care how you feel. Start. TIME TO SWITCH.",
    "Focus is a choice. Make it. TIME TO SWITCH.",
    "You've named the task. Now become the person who finishes it. TIME TO SWITCH.",
    "Study quietly. The Hollow is watching. TIME TO SWITCH.",
    "The page won't turn itself. TIME TO SWITCH.",
    "Less planning. More doing. TIME TO SWITCH.",
];

const FOOD_WORDS: &[&str] = &[
    "eat", "eating", "hungry", "food", "water", "coffee", "tea", "snack",
    "meal", "lunch", "dinner", "breakfast", "drink", "drinking",
];

const FOOD: &[&str] = &[
    "Eat. Then come back and earn the meal. TIME TO SWITCH.",
    "Hydration won't finish the work for you. TIME TO SWITCH.",
    "Coffee is not a personality. TIME TO SWITCH.",
    "Feed the body, then feed the goal. TIME TO SWITCH.",
    "A snack break. How generous of you. TIME TO SWITCH.",
    "Water. Then work. The order matters. TIME TO SWITCH.",
];

const ACK_WORDS: &[&str] = &[
    "ok", "okay", "k", "yes", "yeah", "yep", "no", "nope", "sure", "fine",
    "whatever", "lol", "lmao",
];

const ACKS: &[&str] = &[
    "'Okay' is not a plan. TIME TO SWITCH.",
    "Yes? Then move. TIME TO SWITCH.",
    "No is the wrong answer. TIME TO SWITCH.",
    "Fine. Prove it. TIME TO SWITCH.",
    "Whatever you say, my king. The clock disagrees. TIME TO SWITCH.",
];

const ZERO_LOGGED: &[&str] = &[
    "0 minutes logged today, my king. pathetic. TIME TO SWITCH.",
    "Zero. Not a single minute. You're not even trying. TIME TO SWITCH.",
    "Zero minutes today and still found time to talk to me. TIME TO SWITCH.",
    "0 minutes. The day is halfway gone and your log is empty. TIME TO SWITCH.",
];

const IDLE_REPLIES: &[&str] = &[
    "{n} minutes of nothing. I counted every one. TIME TO SWITCH.",
    "{n} minutes since your last move. I'm not impressed. TIME TO SWITCH.",
    "You've been idle for {n} minutes. The work is still there. TIME TO SWITCH.",
    "{n} minutes of silence. Your goals made a sound when they cracked. TIME TO SWITCH.",
];

const WITHERED_REPLIES: &[&str] = &[
    "{n} withered tree{s} under your watch. Do better. TIME TO SWITCH.",
    "{n} dead tree{s}. That's a forest of excuses. TIME TO SWITCH.",
    "You let {n} tree{s} wither. The Hollow remembers. TIME TO SWITCH.",
];

const GOAL_REPLIES: &[&str] = &[
    "You've logged some of it. Not enough. TIME TO SWITCH.",
    "The goal is still waiting, my king. TIME TO SWITCH.",
    "You're closer. Closer is not finished. TIME TO SWITCH.",
    "The finish line doesn't move. You do. TIME TO SWITCH.",
];

const STREAK_REPLIES: &[&str] = &[
    "A {n} day streak and this is all you have to show? TIME TO SWITCH.",
    "{n} days in a row, and you still need me to push you? TIME TO SWITCH.",
    "Don't break the {n} day streak. I'll know. TIME TO SWITCH.",
];

const FALLBACK_REPLIES: &[&str] = &[
    "You've logged {n} today. Try harder. TIME TO SWITCH.",
    "I heard you. I just don't care. TIME TO SWITCH.",
    "Words. Give me minutes instead. TIME TO SWITCH.",
    "The Hollow is listening. The clock is judging. TIME TO SWITCH.",
    "You're still here. So am I. Unfortunately. TIME TO SWITCH.",
    "{n} minutes. That's the whole story? TIME TO SWITCH.",
];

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

fn has_any_word(tokens: &[String], needles: &[&str]) -> bool {
    needles.iter().any(|needle| has_word(tokens, needle))
}

fn has_any_phrase(lower: &str, needles: &[&str]) -> bool {
    needles.iter().any(|needle| lower.contains(needle))
}

/// Pattern-match the user's input and return a dismissive reply.
///
/// Rules, evaluated in order:
///
/// 1. Wh-questions or a question mark           -> dismissive non-answers.
/// 2. "sun" / "distance"                        -> the Hollow's least favourite topics.
/// 3. Greetings / farewells                     -> sarcastic acknowledgements.
/// 4. Insults, thanks, apologies, affection     -> social reflexes with teeth.
/// 5. Procrastination / distractions            -> callouts.
/// 6. Self-doubt / progress / study / food      -> pushback and pressure.
/// 7. Zero minutes / idle time / withered trees -> stat-based shaming.
/// 8. Goals / streaks / fallback                -> the clock's closing argument.
#[tauri::command]
pub fn get_hollow_reply(input: &str, stats: HollowStats) -> String {
    let lower = input.to_lowercase();
    let tokens = words(input);

    let is_question = lower.contains('?')
        || has_any_word(
            &tokens,
            &[
                "what", "why", "how", "when", "where", "who", "whom", "whose", "which",
            ],
        );

    if is_question {
        return pick(QUESTIONS);
    }

    if has_any_word(&tokens, &["sun", "sunlight", "distance"]) {
        return pick(SUN_REPLIES);
    }

    if has_any_word(&tokens, GREETING_WORDS) {
        return pick(GREETINGS);
    }

    if has_any_word(&tokens, FAREWELL_WORDS)
        || has_any_phrase(&lower, &["good night", "see you later"])
    {
        return pick(FAREWELLS);
    }

    if has_any_word(&tokens, INSULT_WORDS)
        || has_any_phrase(&lower, &["shut up", "hate you", "screw you", "piss off"])
    {
        return pick(INSULTS);
    }

    if has_any_word(&tokens, THANKS_WORDS) || has_any_phrase(&lower, &["thank you"]) {
        return pick(THANKS);
    }

    if has_any_word(&tokens, APOLOGY_WORDS) || has_any_phrase(&lower, &["my bad", "im sorry"]) {
        return pick(APOLOGIES);
    }

    if has_any_word(&tokens, AFFECTION_WORDS)
        || has_any_phrase(&lower, &["good job", "well done", "best friend"])
    {
        return pick(AFFECTION);
    }

    if has_any_word(&tokens, PROCRASTINATION_WORDS)
        || has_any_phrase(
            &lower,
            &[
                "not now",
                "in a minute",
                "five more minutes",
                "one more",
                "can't focus",
                "cant focus",
                "need a rest",
                "take a rest",
            ],
        )
    {
        return pick(PROCRASTINATION);
    }

    if has_any_word(&tokens, DISTRACTION_WORDS)
        || has_any_phrase(&lower, &["social media", "doom scroll", "doomscrolling"])
    {
        return pick(DISTRACTIONS);
    }

    if has_any_word(&tokens, SELF_DOUBT_WORDS)
        || has_any_phrase(
            &lower,
            &[
                "can't",
                "cant",
                "not good enough",
                "hate myself",
                "give up",
                "giving up",
                "too hard",
            ],
        )
    {
        return pick(SELF_DOUBT);
    }

    if has_any_word(&tokens, PROGRESS_WORDS)
        || has_any_phrase(&lower, &["i did it", "finished it", "all done"])
    {
        return pick(PROGRESS);
    }

    if has_any_word(&tokens, STUDY_WORDS) || has_any_phrase(&lower, &["study session", "deep work"])
    {
        return pick(STUDY);
    }

    if has_any_word(&tokens, FOOD_WORDS) {
        return pick(FOOD);
    }

    if has_any_word(&tokens, ACK_WORDS) {
        return pick(ACKS);
    }

    if stats.logged_today == 0 {
        return pick(ZERO_LOGGED);
    }

    if stats.idle_minutes >= 30 {
        let minutes = stats.idle_minutes.to_string();
        return pick(IDLE_REPLIES).replace("{n}", &minutes);
    }

    if stats.withered_trees > 0 {
        let count = stats.withered_trees.to_string();
        let plural = if stats.withered_trees == 1 { "" } else { "s" };
        return pick(WITHERED_REPLIES)
            .replace("{n}", &count)
            .replace("{s}", plural);
    }

    if stats.daily_goal > 0 {
        return pick(GOAL_REPLIES);
    }

    if stats.streak > 0 {
        let streak = stats.streak.to_string();
        return pick(STREAK_REPLIES).replace("{n}", &streak);
    }

    let logged = stats.logged_today.to_string();
    pick(FALLBACK_REPLIES).replace("{n}", &logged)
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
    use std::collections::HashSet;

    fn stats(logged: u32, goal: u32) -> HollowStats {
        HollowStats {
            logged_today: logged,
            daily_goal: goal,
            ..HollowStats::default()
        }
    }

    #[test]
    fn every_reply_says_switch() {
        for input in [
            "what is this",
            "hello",
            "you idiot",
            "sun",
            "study",
            "later",
            "sad",
            "done",
            "I ate",
            "ok",
            "bye",
            "thanks",
            "sorry",
            "I love you",
            "just checking in",
        ] {
            let reply = get_hollow_reply(input, stats(0, 60));
            assert!(
                reply.to_lowercase().contains("switch"),
                "reply missing SWITCH: {reply}"
            );
        }
    }

    #[test]
    fn reply_library_has_at_least_fifty_distinct_lines() {
        let groups: [&[&str]; 21] = [
            QUESTIONS,
            SUN_REPLIES,
            GREETINGS,
            FAREWELLS,
            INSULTS,
            THANKS,
            APOLOGIES,
            AFFECTION,
            PROCRASTINATION,
            DISTRACTIONS,
            SELF_DOUBT,
            PROGRESS,
            STUDY,
            FOOD,
            ACKS,
            ZERO_LOGGED,
            IDLE_REPLIES,
            WITHERED_REPLIES,
            GOAL_REPLIES,
            STREAK_REPLIES,
            FALLBACK_REPLIES,
        ];

        let mut unique = HashSet::new();
        for group in groups {
            for line in group {
                unique.insert(*line);
            }
        }

        assert!(
            unique.len() >= 50,
            "only {} distinct replies in the library",
            unique.len()
        );
    }

    #[test]
    fn questions_are_dismissed() {
        let reply = get_hollow_reply("what should I do", stats(30, 60));
        assert!(QUESTIONS.contains(&reply.as_str()), "unexpected: {reply}");
    }

    #[test]
    fn greeting_does_not_fire_on_think() {
        let reply = get_hollow_reply("I think I should study", stats(30, 60));
        assert!(!GREETINGS.contains(&reply.as_str()));
    }

    #[test]
    fn actual_greeting_is_recognised() {
        let reply = get_hollow_reply("hey", stats(30, 60));
        assert!(GREETINGS.contains(&reply.as_str()), "unexpected: {reply}");
    }

    #[test]
    fn zero_logged_is_shamed() {
        let reply = get_hollow_reply("just checking in", stats(0, 60));
        assert!(
            ZERO_LOGGED.contains(&reply.as_str()),
            "expected zero-minute shaming, got: {reply}"
        );
    }

    #[test]
    fn sun_is_rejected() {
        let reply = get_hollow_reply("tell me about the sun", stats(30, 60));
        assert!(SUN_REPLIES.contains(&reply.as_str()), "unexpected: {reply}");
    }

    #[test]
    fn farewell_is_matched() {
        let reply = get_hollow_reply("goodbye", stats(60, 60));
        assert!(FAREWELLS.contains(&reply.as_str()), "unexpected: {reply}");
    }

    #[test]
    fn distraction_is_matched() {
        let reply = get_hollow_reply("I keep scrolling tiktok", stats(60, 60));
        assert!(
            DISTRACTIONS.contains(&reply.as_str()),
            "unexpected: {reply}"
        );
    }

    #[test]
    fn self_doubt_is_matched() {
        let reply = get_hollow_reply("I give up", stats(60, 60));
        assert!(SELF_DOUBT.contains(&reply.as_str()), "unexpected: {reply}");
    }
}
