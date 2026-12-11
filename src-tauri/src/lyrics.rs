use std::collections::HashSet;
use std::fs;
use std::path::{Path, PathBuf};
use std::sync::OnceLock;
use std::time::Duration;

use lofty::file::{AudioFile, TaggedFileExt};
use lofty::tag::{Accessor, ItemKey};
use serde::{Deserialize, Serialize};

const LRCLIB_SEARCH: &str = "https://lrclib.net/api/search";
const LYRICS_OVH: &str = "https://api.lyrics.ovh/v1";
const USER_AGENT: &str = "Switch/1.1.0 (desktop music player; lyrics matcher)";

/// Raw lyrics returned by the Rust matcher. `syncedLyrics` is LRC text when
/// LRCLib has a timestamped version, otherwise it is empty.
#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct FetchedLyrics {
    pub plain_lyrics: String,
    pub synced_lyrics: String,
    pub source: String,
    pub track_name: String,
    pub artist_name: String,
    pub album_name: Option<String>,
    pub duration: Option<f64>,
    pub score: f64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct LyricsSearchResult {
    pub id: i64,
    pub track_name: String,
    pub artist_name: String,
    pub album_name: Option<String>,
    pub duration: Option<f64>,
    pub plain_lyrics: Option<String>,
    pub synced_lyrics: Option<String>,
    #[serde(default)]
    pub instrumental: bool,
}

#[derive(Debug, Clone)]
pub struct LocalLyrics {
    pub text: String,
    pub path: PathBuf,
    pub is_lrc: bool,
}

#[derive(Debug, Default, Clone)]
struct TrackInfo {
    title: Option<String>,
    artist: Option<String>,
    album: Option<String>,
    duration: Option<f64>,
    embedded_lyrics: Option<String>,
}

#[derive(Debug, Clone)]
struct QueryCandidate {
    title: String,
    artist: String,
    priority: f64,
}

impl QueryCandidate {
    fn key(&self) -> String {
        format!(
            "{}|{}",
            normalize_for_match(&self.title),
            normalize_for_match(&self.artist)
        )
    }
}

#[derive(Debug, Deserialize)]
struct LyricsOvhResponse {
    lyrics: Option<String>,
}

#[tauri::command]
pub async fn fetch_lyrics(
    title: String,
    artist: String,
    path: Option<String>,
) -> Option<FetchedLyrics> {
    let fallback_title = truncate_chars(title.trim(), 240);
    let fallback_artist = truncate_chars(artist.trim(), 180);
    if fallback_title.is_empty() {
        return None;
    }

    let audio_path = path
        .as_deref()
        .map(Path::new)
        .filter(|path| !path.as_os_str().is_empty())
        .filter(|path| crate::security::is_allowed_media_file(path));

    let info = audio_path.map(read_track_info).unwrap_or_default();

    // A hand-written sidecar file always wins. This also supports files whose
    // embedded metadata is missing or wrong.
    if let Some(audio_path) = audio_path {
        if let Some(local) = read_local_lyrics(audio_path) {
            let plain = local.text.trim().to_string();
            return Some(FetchedLyrics {
                plain_lyrics: if local.is_lrc {
                    String::new()
                } else {
                    plain.clone()
                },
                synced_lyrics: if local.is_lrc { plain } else { String::new() },
                source: "local".to_string(),
                track_name: info
                    .title
                    .clone()
                    .filter(|value| !value.trim().is_empty())
                    .unwrap_or_else(|| fallback_title.clone()),
                artist_name: info
                    .artist
                    .clone()
                    .filter(|value| !value.trim().is_empty())
                    .unwrap_or_else(|| fallback_artist.clone()),
                album_name: info.album.clone(),
                duration: info.duration,
                score: 1.0,
            });
        }
    }

    // Some files (especially phone recordings) carry embedded unsynchronised
    // lyrics. Use them before making a network request.
    if let Some(embedded) = info
        .embedded_lyrics
        .as_deref()
        .map(str::trim)
        .filter(|value| !value.is_empty())
    {
        let is_lrc = looks_like_lrc(embedded);
        return Some(FetchedLyrics {
            plain_lyrics: if is_lrc {
                String::new()
            } else {
                embedded.to_string()
            },
            synced_lyrics: if is_lrc {
                embedded.to_string()
            } else {
                String::new()
            },
            source: "embedded".to_string(),
            track_name: info
                .title
                .clone()
                .filter(|value| !value.trim().is_empty())
                .unwrap_or_else(|| fallback_title.clone()),
            artist_name: info
                .artist
                .clone()
                .filter(|value| !value.trim().is_empty())
                .unwrap_or_else(|| fallback_artist.clone()),
            album_name: info.album.clone(),
            duration: info.duration,
            score: 1.0,
        });
    }

    let candidates = build_candidates(
        &fallback_title,
        &fallback_artist,
        audio_path,
        info.title.as_deref(),
        info.artist.as_deref(),
    );
    let queries = build_queries(&candidates);
    let client = http_client()?;
    let known_artists: Vec<String> = info
        .artist
        .as_deref()
        .map(clean_artist)
        .filter(|artist| !artist.is_empty())
        .into_iter()
        .collect();

    let mut best: Option<(f64, LyricsSearchResult)> = None;
    let mut seen = HashSet::new();

    for query in queries.iter().take(9) {
        for result in search_lrclib(client, query).await {
            if result.instrumental {
                continue;
            }
            if result.plain_lyrics.is_none() && result.synced_lyrics.is_none() {
                continue;
            }
            if !seen.insert(result.id) {
                continue;
            }

            let score = score_result(&result, &candidates, info.duration, &known_artists);
            let is_better = best
                .as_ref()
                .map(|(best_score, _)| score > *best_score + 0.0001)
                .unwrap_or(true);
            if is_better {
                best = Some((score, result));
            }
        }

        // A strong result will not be improved by piling on more searches.
        if best
            .as_ref()
            .map(|(score, _)| *score >= 0.82)
            .unwrap_or(false)
        {
            break;
        }
    }

    if let Some((score, result)) = best {
        if score >= 0.55 {
            let plain = result
                .plain_lyrics
                .as_deref()
                .map(str::trim)
                .unwrap_or_default()
                .to_string();
            let synced = result
                .synced_lyrics
                .as_deref()
                .map(str::trim)
                .unwrap_or_default()
                .to_string();

            if !plain.is_empty() || !synced.is_empty() {
                return Some(FetchedLyrics {
                    plain_lyrics: plain,
                    synced_lyrics: synced,
                    source: "lrclib".to_string(),
                    track_name: result.track_name,
                    artist_name: result.artist_name,
                    album_name: result.album_name,
                    duration: result.duration,
                    score,
                });
            }
        }
    }

    // LRCLib is the best source for synchronized lyrics, but it does not have
    // every track. Lyrics.ovh is a useful plain-text safety net. Only query it
    // with artists we trust (tag or filename fallback): the API returns 200
    // for loose matches, so channel names and sample credits would otherwise
    // produce unrelated lyrics.
    let trusted_artists: Vec<String> = if known_artists.is_empty() {
        let fallback = clean_artist(&fallback_artist);
        if fallback.is_empty() || fallback.eq_ignore_ascii_case("unknown artist") {
            Vec::new()
        } else {
            vec![fallback]
        }
    } else {
        known_artists.clone()
    };

    for candidate in candidates
        .iter()
        .filter(|candidate| {
            !candidate.artist.is_empty()
                && trusted_artists
                    .iter()
                    .any(|artist| artist_similarity(artist, &candidate.artist) >= 0.8)
        })
        .take(4)
    {
        if let Some(text) = fetch_lyrics_ovh(client, &candidate.artist, &candidate.title).await {
            return Some(FetchedLyrics {
                plain_lyrics: text,
                synced_lyrics: String::new(),
                source: "lyrics.ovh".to_string(),
                track_name: candidate.title.clone(),
                artist_name: candidate.artist.clone(),
                album_name: None,
                duration: None,
                score: 0.5,
            });
        }
    }

    None
}

#[tauri::command]
pub async fn search_lyrics(query: String) -> Vec<LyricsSearchResult> {
    let query = truncate_chars(query.trim(), 240);
    if query.is_empty() {
        return Vec::new();
    }
    let Some(client) = http_client() else {
        return Vec::new();
    };
    search_lrclib(client, &query).await
}

/// Reads `<song>.lrc` or `<song>.txt`, case-insensitively, and tolerates
/// non-UTF-8 files by using a lossy conversion.
pub fn read_local_lyrics(audio_path: &Path) -> Option<LocalLyrics> {
    let parent = audio_path.parent()?;
    let stem = audio_path.file_stem()?.to_str()?;

    let mut candidates = Vec::new();
    for extension in ["lrc", "txt"] {
        candidates.push(parent.join(format!("{stem}.{extension}")));
        candidates.push(parent.join(format!("{stem}.{}", extension.to_uppercase())));
    }

    if let Ok(entries) = fs::read_dir(parent) {
        for entry in entries.flatten() {
            let path = entry.path();
            if !path.is_file() {
                continue;
            }
            let extension = path
                .extension()
                .and_then(|value| value.to_str())
                .unwrap_or_default();
            if !extension.eq_ignore_ascii_case("lrc") && !extension.eq_ignore_ascii_case("txt") {
                continue;
            }
            let file_stem = path
                .file_stem()
                .and_then(|value| value.to_str())
                .unwrap_or_default();
            if file_stem.eq_ignore_ascii_case(stem) {
                candidates.push(path);
            }
        }
    }

    candidates.sort();
    candidates.dedup();

    for path in candidates {
        if !path.is_file() {
            continue;
        }
        let Some(text) = read_text_file(&path) else {
            continue;
        };
        if text.trim().is_empty() {
            continue;
        }
        let is_lrc_file = path
            .extension()
            .and_then(|value| value.to_str())
            .map(|value| value.eq_ignore_ascii_case("lrc"))
            .unwrap_or(false);
        let is_lrc = is_lrc_file || looks_like_lrc(&text);
        return Some(LocalLyrics { text, path, is_lrc });
    }

    None
}

fn read_text_file(path: &Path) -> Option<String> {
    let bytes = fs::read(path).ok()?;
    let bytes = bytes.strip_prefix(&[0xEF, 0xBB, 0xBF]).unwrap_or(&bytes);
    let text = String::from_utf8_lossy(bytes).replace("\r\n", "\n");
    if text.trim().is_empty() {
        None
    } else {
        Some(text)
    }
}

fn read_track_info(path: &Path) -> TrackInfo {
    let mut info = TrackInfo::default();

    let Ok(tagged_file) = lofty::read_from_path(path) else {
        return info;
    };

    let duration = tagged_file.properties().duration().as_secs_f64();
    if duration.is_finite() && duration > 0.0 {
        info.duration = Some(duration);
    }

    let Some(tag) = tagged_file
        .primary_tag()
        .or_else(|| tagged_file.first_tag())
    else {
        return info;
    };

    info.title = tag
        .title()
        .map(|value| value.trim().to_string())
        .filter(|value| !value.is_empty());
    info.artist = tag
        .artist()
        .map(|value| value.trim().to_string())
        .filter(|value| !value.is_empty());
    info.album = tag
        .album()
        .map(|value| value.trim().to_string())
        .filter(|value| !value.is_empty());
    info.embedded_lyrics = tag
        .get_string(ItemKey::Lyrics)
        .or_else(|| tag.get_string(ItemKey::UnsyncLyrics))
        .map(|value| value.trim().to_string())
        .filter(|value| !value.is_empty());

    info
}

fn build_candidates(
    fallback_title: &str,
    fallback_artist: &str,
    path: Option<&Path>,
    tag_title: Option<&str>,
    tag_artist: Option<&str>,
) -> Vec<QueryCandidate> {
    let mut candidates = Vec::new();

    let stem = path
        .and_then(|path| path.file_stem())
        .and_then(|value| value.to_str());
    let stem_tokens = stem.map(meaningful_token_set).unwrap_or_default();

    if let Some(tag_title) = tag_title {
        // Some files carry a completely unrelated title tag (for example a
        // source or album name). When the filename has meaningful words and
        // shares none of them with the tag, trust the filename first.
        let tag_tokens = token_set(tag_title);
        let tag_priority = if !stem_tokens.is_empty()
            && !tag_tokens.is_empty()
            && tag_tokens.is_disjoint(&stem_tokens)
        {
            2.5
        } else {
            0.0
        };

        add_text_variants(
            tag_title,
            tag_artist.unwrap_or_default(),
            tag_priority,
            &mut candidates,
        );
    }

    if let Some(stem) = stem {
        add_text_variants(stem, tag_artist.unwrap_or_default(), 1.0, &mut candidates);
    }

    add_text_variants(fallback_title, fallback_artist, 2.0, &mut candidates);

    let known_artists: Vec<String> = tag_artist
        .into_iter()
        .map(clean_artist)
        .filter(|artist| !artist.is_empty())
        .collect();

    // A segment of the video title is often the artist. Searching for that
    // segment as if it were a song title can match an unrelated track by the
    // same artist, so drop those inverted candidates. Also drop modifier-only
    // segments such as "slowed" or "nightcore", which are not artists/titles.
    candidates.retain(|candidate| {
        !is_known_artist(&candidate.title, &known_artists)
            && (candidate.artist.is_empty() || !is_generic_label(&candidate.artist))
            && !is_generic_label(&candidate.title)
    });

    candidates.sort_by(|left, right| {
        left.priority
            .partial_cmp(&right.priority)
            .unwrap_or(std::cmp::Ordering::Equal)
    });

    let mut seen = HashSet::new();
    candidates.retain(|candidate| {
        let key = candidate.key();
        !key.trim_matches('|').is_empty() && seen.insert(key)
    });
    candidates.truncate(36);
    candidates
}

fn strip_leading_artist<'a>(text: &'a str, artist: &str) -> Option<&'a str> {
    let artist = artist.trim();
    if artist.chars().count() < 2
        || artist.split_whitespace().count() > 3
        || artist.len() >= text.len()
        || artist.chars().count() * 3 > text.chars().count()
    {
        return None;
    }

    let matches_prefix = if artist.is_ascii() {
        text.is_char_boundary(artist.len()) && text[..artist.len()].eq_ignore_ascii_case(artist)
    } else {
        text.starts_with(artist)
    };
    if !matches_prefix {
        return None;
    }

    let rest_raw = &text[artist.len()..];
    let rest = rest_raw.trim_start_matches(|character: char| {
        character.is_whitespace() || matches!(character, '-' | '–' | '—' | '|' | ':' | '(' | '[')
    });
    if rest.len() == rest_raw.len() {
        return None;
    }

    let rest = rest.trim();
    if rest.chars().count() < 2 {
        None
    } else {
        Some(rest)
    }
}

fn add_text_variants(
    raw: &str,
    fallback_artist: &str,
    base_priority: f64,
    out: &mut Vec<QueryCandidate>,
) {
    let (text_without_channel, trailing_channel) = strip_trailing_channel(raw);
    let mut text = sanitize_title(&text_without_channel);
    if text.is_empty() {
        return;
    }

    let fallback_artist = clean_artist(fallback_artist);
    let trailing_channel = trailing_channel
        .as_deref()
        .map(clean_artist)
        .filter(|value| !value.is_empty());

    if !fallback_artist.is_empty() {
        if let Some(stripped) = strip_leading_artist(&text, &fallback_artist) {
            text = stripped.to_string();
        }
    }
    if let Some(channel) = trailing_channel.as_deref() {
        if let Some(stripped) = strip_leading_artist(&text, channel) {
            text = stripped.to_string();
        }
    }

    if !fallback_artist.is_empty() {
        push_candidate(out, &text, &fallback_artist, base_priority);
    }
    if let Some(channel) = trailing_channel.as_deref() {
        push_candidate(out, &text, channel, base_priority + 0.05);
    }

    // The full cleaned string is often enough for LRCLib's fuzzy search.
    push_candidate(out, &text, "", base_priority + 0.4);

    // Coke Studio uploads append a long season/artist credit block. Treat the
    // actual song name before the collective as the only useful title.
    if let Some((prefix, collective)) = split_before_collective(&text, "coke studio bangla") {
        push_candidate(out, &prefix, &collective, base_priority + 0.1);
        if !fallback_artist.is_empty() {
            push_candidate(out, &prefix, &fallback_artist, base_priority + 0.15);
        }
        push_candidate(out, &prefix, "", base_priority + 0.55);
        return;
    }

    let segments: Vec<String> = text
        .split(" - ")
        .map(str::trim)
        .filter(|value| !value.is_empty())
        .map(ToOwned::to_owned)
        .collect();

    if segments.len() >= 2 {
        // "artist - title" and "title - channel" layouts.
        push_candidate(
            out,
            &segments[1..].join(" - "),
            &segments[0],
            base_priority + 0.12,
        );
        push_candidate(
            out,
            &segments[..segments.len() - 1].join(" - "),
            &segments[segments.len() - 1],
            base_priority + 0.12,
        );

        // "channel - artist - title" and other adjacent layouts.
        for window in segments.windows(2) {
            push_candidate(out, &window[1], &window[0], base_priority + 0.2);
        }

        for segment in segments.iter().take(3) {
            push_candidate(out, segment, "", base_priority + 0.55);
        }
    }

    // "(The One That Got Away)" style alternate titles are common in YouTube
    // uploads. Also handles quoted titles from lyric/anime channels.
    let artist_guesses: Vec<String> = std::iter::once(fallback_artist.clone())
        .chain(trailing_channel.clone())
        .chain(segments.iter().take(3).cloned())
        .filter(|value| !value.is_empty())
        .collect();

    for alternate in extract_alternate_titles(&text) {
        for artist in &artist_guesses {
            push_candidate(out, &alternate, artist, base_priority + 0.08);
        }
        push_candidate(out, &alternate, "", base_priority + 0.18);
    }

    // Multi-part uploads join alternate titles with `+`, for example
    // "The Jinn Wedding Song | Ya Hala Ya Aroos + English Lyrics by ...".
    if text.contains('+') {
        for chunk in text.split('+') {
            for part in chunk.split(" - ") {
                let title = cut_credit_suffix(part);
                let normalized = normalize_for_match(title);
                if normalized.is_empty() || normalized.split_whitespace().count() > 8 {
                    continue;
                }
                push_candidate(out, title, &fallback_artist, base_priority + 0.14);
                push_candidate(out, title, "", base_priority + 0.6);
            }
        }
    }

    if let Some((credit_title, credit_artist)) = extract_by_credit(&text) {
        push_candidate(out, &credit_title, &credit_artist, base_priority + 0.06);
    }
}

fn push_candidate(out: &mut Vec<QueryCandidate>, title: &str, artist: &str, priority: f64) {
    let title = sanitize_title(title);
    let artist = clean_artist(artist);
    if title.chars().count() < 2 {
        return;
    }
    if title.eq_ignore_ascii_case("unknown artist") {
        return;
    }

    out.push(QueryCandidate {
        title: truncate_chars(&title, 200),
        artist: truncate_chars(&artist, 140),
        priority,
    });
}

fn sanitize_query(input: &str) -> String {
    // Apostrophes join contractions and also wrap quoted titles. Dropping them
    // avoids queries such as `'Good Goodbye' MV`, which LRCLib cannot match.
    let without_apostrophes = input.replace(['\'', '’', '‘'], "");
    normalize_for_match(&without_apostrophes)
}

fn build_queries(candidates: &[QueryCandidate]) -> Vec<String> {
    let mut queries = Vec::new();
    let mut seen = HashSet::new();

    for (index, candidate) in candidates.iter().take(9).enumerate() {
        let title = sanitize_query(&candidate.title);
        let artist = sanitize_query(&candidate.artist);
        let with_artist = format!("{} {}", artist, title).trim().to_string();
        let with_artist = truncate_chars(&with_artist, 220);
        if !with_artist.is_empty() && seen.insert(with_artist.to_ascii_lowercase()) {
            queries.push(with_artist);
        }

        if index < 3 {
            let title_only = truncate_chars(&title, 220);
            let is_tiny =
                title_only.split_whitespace().count() <= 1 && title_only.chars().count() <= 4;
            if !is_tiny && !title_only.is_empty() && seen.insert(title_only.to_ascii_lowercase()) {
                queries.push(title_only);
            }
        }
    }

    queries
}

fn artist_hint_for_title(
    candidates: &[QueryCandidate],
    title: &str,
    result_artist: &str,
) -> Option<f64> {
    let key = normalize_for_match(title);
    let mut found = false;
    let mut best: f64 = 0.0;

    for candidate in candidates {
        if candidate.artist.is_empty() || normalize_for_match(&candidate.title) != key {
            continue;
        }
        found = true;
        best = best.max(artist_similarity(&candidate.artist, result_artist));
    }

    found.then_some(best)
}

fn score_result(
    result: &LyricsSearchResult,
    candidates: &[QueryCandidate],
    local_duration: Option<f64>,
    known_artists: &[String],
) -> f64 {
    let context_artist_score = known_artists
        .iter()
        .map(|artist| artist_similarity(artist, &result.artist_name))
        .fold(0.0, f64::max);
    let has_context_artist = !known_artists.is_empty();

    let result_title_norm = normalize_for_match(&result.track_name);
    let result_title_key = compact_key(&result.track_name);
    let context_artist_in_title = known_artists.iter().any(|artist| {
        let artist_key = compact_key(artist);
        artist_key.chars().count() >= 3 && result_title_key.contains(&artist_key)
    });

    let mut best: f64 = 0.0;

    for candidate in candidates {
        let title_score = title_similarity(&candidate.title, &result.track_name);
        if title_score <= 0.0 {
            continue;
        }

        let candidate_artist_score = if candidate.artist.is_empty() {
            None
        } else {
            Some(artist_similarity(&candidate.artist, &result.artist_name))
        };
        let duration_score = duration_similarity(local_duration, result.duration);
        let candidate_title = normalize_for_match(&candidate.title);
        let title_tokens = candidate_title.split_whitespace().count();

        // Title-only candidates should still use the artist names that were
        // found next to the same title elsewhere in the filename. This keeps
        // "Cassiopeia - Katy Perry - ... (The One That Got Away)" from being
        // matched to an unrelated cover with a closer duration.
        let sibling_artist_score = if candidate_artist_score.is_none() {
            artist_hint_for_title(candidates, &candidate.title, &result.artist_name)
        } else {
            None
        };
        let hint_score = match (sibling_artist_score, has_context_artist) {
            (Some(sibling), true) => Some(sibling.max(context_artist_score)),
            (Some(sibling), false) => Some(sibling),
            (None, true) => Some(context_artist_score),
            (None, false) => None,
        };
        let artist_for_score = candidate_artist_score.or(hint_score);

        // If the file has a trustworthy tag artist, but the result artist is
        // completely different, only accept a title relationship that is
        // strong in the right direction. This rejects partial-word matches
        // such as "Odbhut" -> "Odbhut Shei Cheleti 2". A collective name in
        // the result title (for example "Patar Bashori | Coke Studio Bangla")
        // still counts as the right artist context.
        if has_context_artist && context_artist_score < 0.25 && !context_artist_in_title {
            let candidate_contains_result =
                !result_title_norm.is_empty() && candidate_title.contains(&result_title_norm);
            let result_contains_candidate =
                !candidate_title.is_empty() && result_title_norm.contains(&candidate_title);
            let acceptable = (title_score >= 0.995 && title_tokens >= 2)
                || (candidate_contains_result && title_score >= 0.85)
                || (result_contains_candidate && title_score >= 0.98 && title_tokens >= 3);
            if !acceptable {
                continue;
            }
        }

        let short_clip = local_duration
            .map(|duration| duration > 0.0 && duration < 60.0)
            .unwrap_or(false);

        let (title_weight, artist_weight, duration_weight, artist_for_score) = if short_clip {
            (0.68, 0.27, 0.05, artist_for_score)
        } else if candidate_artist_score.is_some() {
            (0.55, 0.2, 0.2, candidate_artist_score)
        } else if hint_score.is_some() {
            // Title-only candidates have no artist of their own. Use the
            // artist hints found next to this title in the filename, or the
            // file's tag artist, so an unrelated same-title song cannot win.
            (0.62, 0.18, 0.16, hint_score)
        } else {
            (0.76, 0.0, 0.19, None)
        };

        let mut score = title_score * title_weight
            + artist_for_score.unwrap_or(0.0) * artist_weight
            + duration_score * duration_weight;

        if result
            .synced_lyrics
            .as_deref()
            .map(|value| !value.trim().is_empty())
            .unwrap_or(false)
        {
            score += 0.04;
        }

        // A weak title should never win just because its duration is close.
        if title_score < 0.38 {
            score *= 0.45;
        }

        // A short, common title with no artist evidence at all is ambiguous.
        // Returning the wrong lyrics is worse than returning none, so require
        // a real artist hit, a collective name in the result title, or an
        // artist name embedded in the title (covers/remixes). Longer titles
        // are distinctive enough to keep even when the uploader tag is just a
        // channel name.
        let candidate_artist_key = compact_key(&candidate.artist);
        let result_title_tokens = result_title_norm.split_whitespace().count();
        let ambiguous_shape = title_tokens <= 2 || (result_title_tokens == 1 && title_tokens > 1);
        let artist_evidence = artist_for_score.unwrap_or(0.0) >= 0.5
            || context_artist_in_title
            || (candidate_artist_key.chars().count() >= 3
                && result_title_key.contains(&candidate_artist_key));
        if !artist_evidence && ambiguous_shape {
            score *= 0.8;
        }

        if score > best {
            best = score;
        }
    }

    best.min(1.0)
}

fn compact_key(input: &str) -> String {
    let mut key = String::with_capacity(input.len());
    for character in input.chars() {
        if character.is_alphanumeric() {
            key.extend(character.to_lowercase());
        }
    }
    key
}

fn token_set(input: &str) -> HashSet<String> {
    normalize_for_match(input)
        .split_whitespace()
        .map(ToOwned::to_owned)
        .collect()
}

fn is_generic_label(value: &str) -> bool {
    matches!(
        normalize_for_match(value).as_str(),
        "" | "slowed"
            | "slowed down"
            | "speed up"
            | "sped up"
            | "nightcore"
            | "remix"
            | "cover"
            | "audio"
            | "video"
            | "music"
            | "lyrics"
            | "lyric video"
            | "visualizer"
            | "official"
            | "official video"
            | "official audio"
            | "mv"
            | "amv"
    )
}

fn meaningful_token_set(input: &str) -> HashSet<String> {
    token_set(input)
        .into_iter()
        .filter(|token| {
            token.chars().count() >= 3
                && !matches!(
                    token.as_str(),
                    "track"
                        | "audio"
                        | "song"
                        | "music"
                        | "unknown"
                        | "final"
                        | "mix"
                        | "remix"
                        | "new"
                        | "file"
                        | "download"
                        | "untitled"
                        | "copy"
                )
                && !(token.starts_with("track")
                    && token[5..]
                        .chars()
                        .all(|character| character.is_ascii_digit()))
        })
        .collect()
}

fn is_known_artist(value: &str, known_artists: &[String]) -> bool {
    let tokens = token_set(value);
    if tokens.is_empty() {
        return false;
    }
    let key = compact_key(value);
    let key_len = key.chars().count();

    known_artists.iter().any(|artist| {
        let artist_tokens = token_set(artist);
        if artist_tokens.is_empty() {
            return false;
        }
        if tokens == artist_tokens {
            return true;
        }
        if artist_tokens.is_subset(&tokens)
            && artist_tokens.len() <= 3
            && tokens.len() <= artist_tokens.len() + 3
        {
            return true;
        }

        let artist_key = compact_key(artist);
        let artist_len = artist_key.chars().count();
        (artist_len >= 5 && key.contains(&artist_key))
            || (key_len >= 5 && artist_key.contains(&key))
    })
}

fn title_similarity(local: &str, remote: &str) -> f64 {
    similarity(local, remote, true)
}

fn artist_similarity(local: &str, remote: &str) -> f64 {
    similarity(local, remote, false)
}

fn similarity(local: &str, remote: &str, title: bool) -> f64 {
    let local = normalize_for_match(local);
    let remote = normalize_for_match(remote);

    if local.is_empty() || remote.is_empty() {
        return 0.0;
    }
    if local == remote {
        return 1.0;
    }
    if remote.contains(&local) && local.len() > 2 {
        return 0.97;
    }
    if local.contains(&remote) && remote.len() > 2 {
        return 0.9;
    }

    let local_tokens: HashSet<&str> = local.split_whitespace().collect();
    let remote_tokens: HashSet<&str> = remote.split_whitespace().collect();
    if local_tokens.is_empty() || remote_tokens.is_empty() {
        return 0.0;
    }

    let common = local_tokens.intersection(&remote_tokens).count() as f64;
    if common == 0.0 {
        return 0.0;
    }

    let local_coverage = common / local_tokens.len() as f64;
    let remote_coverage = common / remote_tokens.len() as f64;
    let union = local_tokens.union(&remote_tokens).count() as f64;
    let jaccard = common / union;

    if title && local_coverage >= 0.999 {
        return 0.82 + remote_coverage.min(1.0) * 0.16;
    }
    if !title && local_coverage >= 0.999 {
        return 0.7 + remote_coverage.min(1.0) * 0.3;
    }

    (local_coverage * 0.54 + remote_coverage * 0.26 + jaccard * 0.2).min(1.0)
}

fn duration_similarity(local: Option<f64>, remote: Option<f64>) -> f64 {
    let (Some(local), Some(remote)) = (local, remote) else {
        return 0.45;
    };
    if !local.is_finite() || !remote.is_finite() || local <= 0.0 || remote <= 0.0 {
        return 0.45;
    }

    let difference = (local - remote).abs();
    if difference <= 2.5 {
        1.0
    } else if difference <= 6.0 {
        0.9
    } else if difference <= 12.0 {
        0.65
    } else if difference <= 25.0 {
        0.3
    } else if difference <= 60.0 {
        0.08
    } else {
        0.0
    }
}

fn normalize_for_match(input: &str) -> String {
    let mut normalized = String::with_capacity(input.len());
    for character in input.chars() {
        if character.is_alphanumeric() {
            for lower in character.to_lowercase() {
                normalized.push(lower);
            }
        } else if character == '&' {
            normalized.push_str(" and ");
        } else {
            normalized.push(' ');
        }
    }

    normalized
        .split_whitespace()
        .filter(|token| !is_stop_word(token))
        .collect::<Vec<_>>()
        .join(" ")
}

fn is_stop_word(token: &str) -> bool {
    matches!(
        token,
        "a" | "an"
            | "and"
            | "the"
            | "of"
            | "to"
            | "in"
            | "on"
            | "for"
            | "with"
            | "by"
            | "from"
            | "at"
            | "official"
            | "video"
            | "music"
            | "audio"
            | "lyrics"
            | "lyric"
            | "mv"
            | "hd"
            | "hq"
            | "amv"
            | "full"
            | "opening"
            | "version"
            | "remastered"
            | "feat"
            | "ft"
            | "prod"
            | "topic"
            | "vevo"
            | "english"
    )
}

fn cut_credit_suffix(input: &str) -> &str {
    let lower = input.to_ascii_lowercase();
    let mut cut = input.len();
    for marker in [" by ", " + "] {
        if let Some(position) = lower.find(marker) {
            cut = cut.min(position);
        }
    }
    input[..cut].trim()
}

fn strip_underscore_snippets(input: &str) -> String {
    let mut result = input.to_string();

    loop {
        let Some(start) = result.find('_') else {
            break;
        };
        let Some(relative_end) = result[start + 1..].find('_') else {
            break;
        };
        let end = start + 1 + relative_end;
        let snippet = &result[start + 1..end];

        if snippet.chars().any(char::is_whitespace) && snippet.chars().count() >= 8 {
            result.replace_range(start..=end, " ");
        } else {
            // Not a lyric snippet: make progress without removing content.
            result.replace_range(start..=start, " ");
        }
    }

    result
}

fn sanitize_title(input: &str) -> String {
    let mut text = input.trim().to_string();

    // `[NA]` is a common downloader prefix in this library.
    if text
        .get(..4)
        .is_some_and(|prefix| prefix.eq_ignore_ascii_case("[NA]"))
    {
        text = text[4..].trim().to_string();
    }

    // Video titles often use ` _ ` as a segment separator, but also wrap lyric
    // snippets in underscores. Normalize the separators first so they are not
    // mistaken for snippet markers.
    text = text.replace(" _ ", " - ");
    text = strip_underscore_snippets(&text);
    text = text.replace('_', " ");
    text = text.replace('|', " - ");
    text = text.replace(['～', '~'], " - ");
    text = text.replace(['“', '”', '„'], "\"");
    text = text
        .replace(['（', '｟'], "(")
        .replace(['）', '｠'], ")")
        .replace(['［', '【', '〖', '｛'], "[")
        .replace(['］', '】', '〗', '｝'], "]")
        .replace(['「', '」', '『', '』', '《', '》', '〈', '〉'], " ");
    text = strip_noise_groups(&text);
    text = collapse_whitespace(&text);
    text.trim_matches(|character: char| {
        character.is_whitespace() || matches!(character, '-' | '–' | '—' | '_' | '|')
    })
    .to_string()
}

fn clean_artist(input: &str) -> String {
    let mut text = sanitize_title(input);
    if text.is_empty() {
        return text;
    }

    if let Some(stripped) = strip_suffix_ci(&text, " - topic") {
        text = stripped.trim().to_string();
    }
    if let Some(stripped) = strip_suffix_ci(&text, "vevo") {
        // Channels such as "EllieGouldingVEVO" are not useful artist names.
        text = stripped.trim().to_string();
    }
    if text.eq_ignore_ascii_case("unknown artist") || text.eq_ignore_ascii_case("unknown") {
        return String::new();
    }
    text
}

fn strip_noise_groups(input: &str) -> String {
    let mut output = String::with_capacity(input.len());
    let mut characters = input.chars().peekable();

    while let Some(character) = characters.next() {
        if character == '(' || character == '[' {
            let closing = if character == '(' { ')' } else { ']' };
            let mut content = String::new();
            let mut closed = false;

            while let Some(next) = characters.next() {
                if next == closing {
                    closed = true;
                    break;
                }
                content.push(next);
            }

            if closed && (is_noise_group(&content) || is_nested_group(&content)) {
                continue;
            }

            output.push(character);
            output.push_str(&content);
            if closed {
                output.push(closing);
            }
            continue;
        }

        output.push(character);
    }

    output
}

fn is_nested_group(content: &str) -> bool {
    let value = content.trim();
    value.starts_with('(') && value.ends_with(')')
}

fn is_noise_group(content: &str) -> bool {
    let value = content.trim().to_lowercase();
    if value.is_empty() {
        return true;
    }

    if matches!(
        value.as_str(),
        "official"
            | "video"
            | "audio"
            | "lyrics"
            | "lyric"
            | "hd"
            | "hq"
            | "amv"
            | "mv"
            | "full"
            | "opening"
            | "slowed"
            | "reverb"
            | "sped up"
            | "speed up"
            | "nightcore"
            | "remix"
            | "8d"
            | "8d audio"
            | "bass boost"
            | "bass boosted"
            | "karaoke"
            | "original karaoke"
    ) {
        return true;
    }

    [
        "official video",
        "official music video",
        "official audio",
        "official lyric video",
        "lyric video",
        "music video",
        "visualizer",
        "visualiser",
        "clip officiel",
        "video oficial",
        "remastered",
        "remaster",
        "color coded",
        "eng sub",
        "english sub",
        "sub español",
        "full version",
        "short version",
        "short ver",
        "slowed",
        "reverb",
        "sped up",
        "speed up",
        "nightcore",
        "8d audio",
        "bass boosted",
        "tiktok",
        "karaoke",
    ]
    .iter()
    .any(|term| value.contains(term))
}

fn collapse_whitespace(input: &str) -> String {
    input.split_whitespace().collect::<Vec<_>>().join(" ")
}

fn strip_trailing_channel(input: &str) -> (String, Option<String>) {
    let trimmed = input.trim();
    if let Some(position) = trimmed.rfind(" [(") {
        if trimmed.ends_with(")]") {
            let inner_start = position + 3;
            let inner_end = trimmed.len() - 2;
            if inner_start < inner_end {
                let inner = trimmed[inner_start..inner_end].trim();
                if !inner.is_empty() && inner.chars().count() <= 80 {
                    return (
                        trimmed[..position].trim().to_string(),
                        Some(inner.to_string()),
                    );
                }
            }
        }
    }
    (trimmed.to_string(), None)
}

fn extract_alternate_titles(input: &str) -> Vec<String> {
    let mut titles = Vec::new();
    let mut characters = input.chars().peekable();

    while let Some(character) = characters.next() {
        if character != '(' && character != '[' && character != '"' && character != '“' {
            continue;
        }

        let closing = match character {
            '(' => ')',
            '[' => ']',
            '“' => '”',
            _ => '"',
        };
        let mut content = String::new();
        let mut closed = false;
        while let Some(next) = characters.next() {
            if next == closing {
                closed = true;
                break;
            }
            content.push(next);
        }
        if !closed {
            break;
        }

        let value = content.trim();
        let lower = value.to_lowercase();
        if value.chars().count() < 3
            || value.chars().count() > 90
            || is_noise_group(value)
            || is_nested_group(value)
            || lower.starts_with("feat")
            || lower.starts_with("ft.")
            || lower.starts_with("prod")
            || lower.starts_with("with ")
            || lower.starts_with("from ")
            || value.chars().all(|character| {
                character.is_ascii_digit()
                    || character.is_whitespace()
                    || matches!(character, '.' | '-' | '/')
            })
        {
            continue;
        }

        titles.push(value.to_string());
    }

    titles
}

fn extract_by_credit(input: &str) -> Option<(String, String)> {
    let lower = input.to_ascii_lowercase();
    let by_position = lower.rfind(" by ")?;
    let artist = input[by_position + 4..].trim();
    let artist = artist
        .split(['|', '(', '[', ';'])
        .next()
        .unwrap_or_default()
        .trim();
    let artist = strip_credit_noise(artist);
    if artist.is_empty() || artist.chars().count() > 90 {
        return None;
    }

    let before = input[..by_position].trim();
    let quoted = extract_alternate_titles(before)
        .into_iter()
        .last()
        .unwrap_or_else(|| before.to_string());

    let title = strip_credit_noise(&quoted);
    if title.is_empty() {
        return None;
    }

    Some((title, artist))
}

fn strip_credit_noise(input: &str) -> String {
    let lower = input.to_ascii_lowercase();
    let mut end = input.len();
    for term in [
        " music video",
        " official video",
        " official audio",
        " official",
        " video",
        " audio",
        " lyrics",
    ] {
        if let Some(position) = lower.find(term) {
            end = end.min(position);
        }
    }
    input[..end]
        .trim_matches(|character: char| {
            character.is_whitespace() || matches!(character, '-' | '–' | '—' | '|' | ',' | '+')
        })
        .to_string()
}

fn split_before_collective(input: &str, collective: &str) -> Option<(String, String)> {
    let lower = input.to_ascii_lowercase();
    let position = lower.find(collective)?;
    let prefix = input[..position].trim();
    if prefix.is_empty() || prefix.split_whitespace().count() > 12 {
        return None;
    }
    Some((strip_credit_noise(prefix), "Coke Studio Bangla".to_string()))
}

fn strip_suffix_ci<'a>(input: &'a str, suffix: &str) -> Option<&'a str> {
    if input.len() < suffix.len() {
        return None;
    }
    let start = input.len() - suffix.len();
    if input
        .get(start..)
        .is_some_and(|tail| tail.eq_ignore_ascii_case(suffix))
    {
        input.get(..start)
    } else {
        None
    }
}

fn looks_like_lrc(input: &str) -> bool {
    input.lines().any(|line| {
        let line = line.trim();
        if !line.starts_with('[') {
            return false;
        }
        let Some(end) = line.find(']') else {
            return false;
        };
        let tag = &line[1..end];
        tag.contains(':') && tag.chars().any(|character| character.is_ascii_digit())
    })
}

fn truncate_chars(input: &str, max_chars: usize) -> String {
    if input.chars().count() <= max_chars {
        return input.to_string();
    }
    input.chars().take(max_chars).collect()
}

fn http_client() -> Option<&'static reqwest::Client> {
    static CLIENT: OnceLock<Option<reqwest::Client>> = OnceLock::new();
    CLIENT
        .get_or_init(|| {
            reqwest::Client::builder()
                .timeout(Duration::from_secs(9))
                .user_agent(USER_AGENT)
                .build()
                .ok()
        })
        .as_ref()
}

async fn search_lrclib(client: &reqwest::Client, query: &str) -> Vec<LyricsSearchResult> {
    let response = client
        .get(LRCLIB_SEARCH)
        .query(&[("q", query)])
        .send()
        .await;

    let Ok(response) = response else {
        return Vec::new();
    };
    if !response.status().is_success() {
        return Vec::new();
    }

    response
        .json::<Vec<LyricsSearchResult>>()
        .await
        .unwrap_or_default()
}

async fn fetch_lyrics_ovh(client: &reqwest::Client, artist: &str, title: &str) -> Option<String> {
    let mut url = url::Url::parse(LYRICS_OVH).ok()?;
    {
        let mut segments = url.path_segments_mut().ok()?;
        segments.pop_if_empty();
        segments.push(artist);
        segments.push(title);
    }

    let response = client.get(url).send().await.ok()?;
    if !response.status().is_success() {
        return None;
    }

    let payload = response.json::<LyricsOvhResponse>().await.ok()?;
    let lyrics = payload.lyrics?.replace("\r\n", "\n");
    let lyrics = lyrics.trim().to_string();
    if lyrics.is_empty() {
        None
    } else {
        Some(lyrics)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn recognizes_lrc() {
        assert!(looks_like_lrc("[00:12.34] Hello\n[00:15.00] World"));
        assert!(!looks_like_lrc("Hello\nWorld"));
    }

    #[test]
    fn strips_noise_but_keeps_alternate_titles() {
        let title = sanitize_title(
            "Cassiopeia - Katy Perry - In another life (The One That Got Away) (Lyrics) [(7clouds)]",
        );
        assert!(title.contains("The One That Got Away"));
        assert!(!title.contains("Lyrics"));
        assert_eq!(
            extract_alternate_titles(&title),
            vec!["The One That Got Away".to_string()]
        );
    }

    #[test]
    fn parses_channel_and_artist_from_filename() {
        let mut candidates = Vec::new();
        add_text_variants(
            "Lazy Fox - Britney Spears - Criminal (Lyrics) _Mama I'm in love with a CRIMINAL_",
            "",
            0.0,
            &mut candidates,
        );
        assert!(candidates.iter().any(|candidate| {
            candidate.title.eq_ignore_ascii_case("Criminal")
                && candidate.artist.eq_ignore_ascii_case("Britney Spears")
        }));
    }

    #[test]
    fn duration_penalty_works() {
        assert_eq!(duration_similarity(Some(205.5), Some(206.0)), 1.0);
        assert!(duration_similarity(Some(205.5), Some(300.0)) < 0.1);
    }

    #[test]
    fn title_and_artist_matching_handles_prefixes() {
        assert!(title_similarity("The Sign", "Ace of Base - The Sign") > 0.8);
        assert!(artist_similarity("Cult Member", "Cult Member, Mia Martina") > 0.8);
    }

    #[test]
    fn handles_non_ascii_boundaries() {
        assert_eq!(sanitize_title("Ai Đưa Em Về - TIA"), "Ai Đưa Em Về - TIA");
        assert_eq!(strip_suffix_ci("বাস-সহকারী", "vevo"), None);
        assert_eq!(
            strip_suffix_ci("EllieGouldingVEVO", "vevo"),
            Some("EllieGoulding")
        );
    }

    #[test]
    fn ambiguous_common_title_needs_artist_evidence() {
        let candidates = vec![
            QueryCandidate {
                title: "My Destiny".to_string(),
                artist: "TRUE CHAD".to_string(),
                priority: 0.0,
            },
            QueryCandidate {
                title: "My Destiny".to_string(),
                artist: String::new(),
                priority: 0.4,
            },
        ];
        let result = LyricsSearchResult {
            id: 1,
            track_name: "My Destiny".to_string(),
            artist_name: "Lionel Richie".to_string(),
            album_name: None,
            duration: Some(290.0),
            plain_lyrics: Some("You came in".to_string()),
            synced_lyrics: Some("[00:01.00] You came in".to_string()),
            instrumental: false,
        };

        let score = score_result(
            &result,
            &candidates,
            Some(326.712),
            &["TRUE CHAD".to_string()],
        );
        assert!(score < 0.55, "ambiguous match scored {score}");
    }

    #[test]
    fn artist_match_beats_a_closer_duration() {
        let candidates = vec![
            QueryCandidate {
                title: "The One That Got Away".to_string(),
                artist: "Cassiopeia".to_string(),
                priority: 0.0,
            },
            QueryCandidate {
                title: "The One That Got Away".to_string(),
                artist: "Katy Perry".to_string(),
                priority: 0.1,
            },
            QueryCandidate {
                title: "The One That Got Away".to_string(),
                artist: String::new(),
                priority: 0.2,
            },
        ];
        let katy = LyricsSearchResult {
            id: 2,
            track_name: "The One That Got Away".to_string(),
            artist_name: "Katy Perry".to_string(),
            album_name: None,
            duration: Some(227.0),
            plain_lyrics: Some("Summer after high school".to_string()),
            synced_lyrics: Some("[00:01.00] Summer after high school".to_string()),
            instrumental: false,
        };
        let cover = LyricsSearchResult {
            id: 3,
            track_name: "One That Got Away".to_string(),
            artist_name: "MUNA".to_string(),
            album_name: None,
            duration: Some(230.0),
            plain_lyrics: Some("I'm the one who opened up".to_string()),
            synced_lyrics: Some("[00:01.00] I'm the one who opened up".to_string()),
            instrumental: false,
        };

        let katy_score = score_result(&katy, &candidates, Some(230.136), &[]);
        let cover_score = score_result(&cover, &candidates, Some(230.136), &[]);
        assert!(
            katy_score > cover_score,
            "Katy Perry {katy_score} should beat cover {cover_score}"
        );
    }

    #[test]
    fn collective_name_in_result_title_keeps_match() {
        let candidates = vec![QueryCandidate {
            title: "Patar Bashori".to_string(),
            artist: "Coke Studio Bangla".to_string(),
            priority: 0.0,
        }];
        let result = LyricsSearchResult {
            id: 4,
            track_name: "Patar Bashori | Coke Studio Bangla".to_string(),
            artist_name: "Ishaan".to_string(),
            album_name: None,
            duration: Some(209.0),
            plain_lyrics: Some("পাতার বাঁশরি".to_string()),
            synced_lyrics: None,
            instrumental: false,
        };

        let score = score_result(
            &result,
            &candidates,
            Some(234.0),
            &["Coke Studio Bangla".to_string()],
        );
        assert!(score >= 0.55, "collective match scored {score}");
    }

    #[test]
    fn separates_plus_alternate_titles_and_underscore_segments() {
        let mut candidates = Vec::new();
        add_text_variants(
            "The Jinn Wedding Song (Official Music Video) | Ya Hala Ya Aroos + English Lyrics by @StickbaitTV",
            "StickBait",
            0.0,
            &mut candidates,
        );
        assert!(
            candidates
                .iter()
                .any(|candidate| candidate.title.eq_ignore_ascii_case("Ya Hala Ya Aroos"))
        );

        let mut ma_lo_ma = Vec::new();
        add_text_variants(
            "Ma Lo Ma _ Coke Studio Bangla _ Season 3 _ Pritom Hasan X Sagor Dewan X Arif Dewan X Aly Hasan [(Coke Studio Bangla)]",
            "",
            0.0,
            &mut ma_lo_ma,
        );
        assert!(ma_lo_ma.iter().any(|candidate| {
            candidate.title.eq_ignore_ascii_case("Ma Lo Ma")
                && candidate.artist.eq_ignore_ascii_case("Coke Studio Bangla")
        }));
    }

    #[test]
    fn drops_modifier_only_candidates() {
        assert!(is_generic_label("Slowed Down"));
        assert!(is_generic_label("Nightcore"));
        assert!(!is_generic_label("Ice"));

        let candidates = build_candidates("slowed", "ice", None, Some("ice - slowed"), None);
        assert!(
            !candidates
                .iter()
                .any(|candidate| candidate.title.eq_ignore_ascii_case("slowed"))
        );
        assert!(
            candidates
                .iter()
                .any(|candidate| candidate.title.eq_ignore_ascii_case("ice - slowed"))
        );
    }

    #[test]
    fn does_not_treat_the_artist_as_a_song_title() {
        let candidates = build_candidates(
            "Batzorig Vaanchig - Batzorig Vaanchig",
            "Chinggis khaanii Magtaal",
            None,
            Some("Chinggis khaanii Magtaal - Batzorig Vaanchig"),
            Some("Batzorig Vaanchig"),
        );

        assert!(
            !candidates
                .iter()
                .any(|candidate| candidate.title.eq_ignore_ascii_case("Batzorig Vaanchig"))
        );
        assert!(candidates.iter().any(|candidate| {
            candidate
                .title
                .eq_ignore_ascii_case("Chinggis khaanii Magtaal")
                && candidate.artist.eq_ignore_ascii_case("Batzorig Vaanchig")
        }));
    }

    fn print_result(label: &str, result: Option<&FetchedLyrics>) {
        match result {
            Some(result) => {
                let first_line = result
                    .plain_lyrics
                    .lines()
                    .chain(result.synced_lyrics.lines())
                    .find(|line| !line.trim().is_empty())
                    .unwrap_or("")
                    .trim();
                println!(
                    "OK\t{label}\t{}\t{:.2}\t{} — {}\t{} chars\t{}",
                    result.source,
                    result.score,
                    result.artist_name,
                    result.track_name,
                    result.plain_lyrics.chars().count() + result.synced_lyrics.chars().count(),
                    truncate_chars(first_line, 70),
                );
            }
            None => println!("MISS\t{label}"),
        }
    }

    #[ignore]
    #[tokio::test]
    async fn live_fetch_from_env() {
        let path = std::env::var("SWIITCH_TEST_SONG").expect("set SWIITCH_TEST_SONG");
        let file_name = Path::new(&path)
            .file_name()
            .and_then(|value| value.to_str())
            .unwrap_or_default()
            .to_string();
        let (title, artist) = crate::clean_song_name(&file_name);

        let result = fetch_lyrics(title, artist, Some(path)).await;
        print_result(&file_name, result.as_ref());
        assert!(result.is_some(), "no lyrics found");
    }

    #[ignore]
    #[tokio::test]
    async fn debug_fetch_song_from_env() {
        let path = std::env::var("SWIITCH_TEST_SONG").expect("set SWIITCH_TEST_SONG");
        let file_name = Path::new(&path)
            .file_name()
            .and_then(|value| value.to_str())
            .unwrap_or_default()
            .to_string();
        let (title, artist) = crate::clean_song_name(&file_name);
        let result = fetch_lyrics(title, artist, Some(path)).await;
        print_result(&file_name, result.as_ref());
    }

    #[ignore]
    #[tokio::test]
    async fn debug_song_from_env() {
        let path = std::env::var("SWIITCH_TEST_SONG").expect("set SWIITCH_TEST_SONG");
        let file_name = Path::new(&path)
            .file_name()
            .and_then(|value| value.to_str())
            .unwrap_or_default()
            .to_string();
        let (fallback_title, fallback_artist) = crate::clean_song_name(&file_name);
        let path_obj = Path::new(&path);
        let info = read_track_info(path_obj);
        let candidates = build_candidates(
            &fallback_title,
            &fallback_artist,
            Some(path_obj),
            info.title.as_deref(),
            info.artist.as_deref(),
        );

        eprintln!("FILE {file_name}");
        eprintln!("CLEAN title={fallback_title:?} artist={fallback_artist:?}");
        eprintln!(
            "TAG title={:?} artist={:?} dur={:?}",
            info.title, info.artist, info.duration
        );
        for (index, candidate) in candidates.iter().enumerate() {
            eprintln!(
                "C{index:02} p={:.2} title={:?} artist={:?}",
                candidate.priority, candidate.title, candidate.artist
            );
        }

        let Some(client) = http_client() else {
            return;
        };
        let queries = build_queries(&candidates);
        let known_artists: Vec<String> = info
            .artist
            .as_deref()
            .map(clean_artist)
            .filter(|artist| !artist.is_empty())
            .into_iter()
            .collect();
        eprintln!("QUERIES {queries:?} KNOWN {known_artists:?}");
        let mut seen = HashSet::new();
        for (index, query) in queries.iter().enumerate() {
            for result in search_lrclib(client, query).await {
                if !seen.insert(result.id) {
                    continue;
                }
                let score = score_result(&result, &candidates, info.duration, &known_artists);
                if score < 0.4 {
                    continue;
                }
                let mut best = (0.0_f64, String::new());
                for candidate in &candidates {
                    let title_score = title_similarity(&candidate.title, &result.track_name);
                    if title_score > best.0 {
                        best = (title_score, candidate.title.clone());
                    }
                }
                eprintln!(
                    "Q{index} score={score:.3} title={:.3} {:?} => {:?} — {:?} dur={:?}",
                    best.0, best.1, result.track_name, result.artist_name, result.duration
                );
            }
        }
    }

    #[ignore]
    #[tokio::test]
    async fn live_fetch_many_from_env() {
        let dir = std::env::var("SWIITCH_TEST_DIR").expect("set SWIITCH_TEST_DIR");
        let limit: usize = std::env::var("SWIITCH_TEST_LIMIT")
            .ok()
            .and_then(|value| value.parse().ok())
            .unwrap_or(usize::MAX);

        let mut files: Vec<PathBuf> = fs::read_dir(&dir)
            .expect("read test dir")
            .flatten()
            .map(|entry| entry.path())
            .filter(|path| {
                path.extension()
                    .and_then(|value| value.to_str())
                    .map(|extension| {
                        matches!(
                            extension.to_ascii_lowercase().as_str(),
                            "mp3" | "m4a" | "flac" | "ogg" | "opus" | "wav"
                        )
                    })
                    .unwrap_or(false)
            })
            .collect();
        files.sort();
        files.truncate(limit);

        let mut found = 0;
        for path in &files {
            let file_name = path
                .file_name()
                .and_then(|value| value.to_str())
                .unwrap_or_default();
            let (title, artist) = crate::clean_song_name(file_name);
            let result =
                fetch_lyrics(title, artist, Some(path.to_string_lossy().to_string())).await;
            if result.is_some() {
                found += 1;
            }
            print_result(file_name, result.as_ref());
        }

        println!("SUMMARY\t{found}/{}", files.len());
    }
}
