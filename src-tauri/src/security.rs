use std::fs;
use std::net::{IpAddr, ToSocketAddrs};
use std::path::{Component, Path, PathBuf};

use url::Url;

/// Hard ceiling for a single remote media download. Prevents disk-filling and
/// infinite streams from an abused IPC call.
pub const MAX_DOWNLOAD_BYTES: u64 = 100 * 1024 * 1024;
/// Upper bound for workspace JSON written through IPC.
pub const MAX_STATE_BYTES: u64 = 20 * 1024 * 1024;
const MAX_FILENAME_LEN: usize = 120;
const MAX_URL_LEN: usize = 4096;

/// Hosts the app is allowed to fetch music from through the download/proxy
/// bridge. Keep this list intentionally small.
pub const DOWNLOAD_HOSTS: &[&str] = &[
    "audio-ssl.itunes.apple.com",
    "*.itunes.apple.com",
    "archive.org",
    "*.archive.org",
    "*.us.archive.org",
    "*.mzstatic.com",
];

pub const YOUTUBE_HOSTS: &[&str] = &[
    "www.youtube.com",
    "youtube.com",
    "m.youtube.com",
    "music.youtube.com",
    "youtu.be",
];

pub fn home_dir() -> PathBuf {
    std::env::var("HOME")
        .or_else(|_| std::env::var("USERPROFILE"))
        .map(PathBuf::from)
        .unwrap_or_else(|_| PathBuf::from("."))
}

/// Roots that may contain user media and may receive downloads.
/// We intentionally exclude system directories.
pub fn allowed_roots() -> Vec<PathBuf> {
    let mut roots = vec![home_dir()];
    if cfg!(unix) {
        roots.push(PathBuf::from("/media"));
        roots.push(PathBuf::from("/mnt"));
        roots.push(PathBuf::from("/run/media"));
    }
    roots
        .into_iter()
        .filter_map(|root| fs::canonicalize(root).ok())
        .collect()
}

fn component_is_sensitive(component: &str) -> bool {
    component.starts_with('.') || component.eq_ignore_ascii_case("autostart")
}

fn path_is_within_roots(path: &Path, roots: &[PathBuf]) -> bool {
    for root in roots {
        if let Ok(relative) = path.strip_prefix(root) {
            let mut relative_components = relative.components();
            while let Some(component) = relative_components.next() {
                if let Component::Normal(name) = component {
                    if component_is_sensitive(&name.to_string_lossy()) {
                        return false;
                    }
                }
            }
            return true;
        }
    }
    false
}

/// Cache folder for audio files that had to be converted for the built-in
/// player. It lives inside the app config directory, which is normally hidden
/// from media access, so `is_allowed_media_file` explicitly trusts only this
/// one subdirectory.
pub fn transcode_cache_dir() -> PathBuf {
    home_dir()
        .join(".config")
        .join("swiitch-remasterd")
        .join("transcodes")
}

pub fn is_allowed_media_file(path: &Path) -> bool {
    let canonical = match fs::canonicalize(path) {
        Ok(path) => path,
        Err(_) => return false,
    };
    if !canonical.is_file() {
        return false;
    }
    if let Ok(cache) = fs::canonicalize(transcode_cache_dir()) {
        if canonical.starts_with(&cache) {
            return true;
        }
    }
    let extension = canonical
        .extension()
        .and_then(|ext| ext.to_str())
        .unwrap_or("")
        .to_ascii_lowercase();
    if !matches!(
        extension.as_str(),
        "mp3"
            | "m4a"
            | "aac"
            | "wav"
            | "ogg"
            | "flac"
            | "opus"
            | "webm"
            | "wma"
            | "mp4"
            | "m4v"
            | "mkv"
            | "mov"
            | "avi"
            | "ogv"
    ) {
        return false;
    }
    path_is_within_roots(&canonical, &allowed_roots())
}

pub fn is_allowed_media_dir(path: &Path) -> bool {
    let canonical = match fs::canonicalize(path) {
        Ok(path) => path,
        Err(_) => return false,
    };
    canonical.is_dir() && path_is_within_roots(&canonical, &allowed_roots())
}

/// Canonicalize and validate a folder the app is about to write into.
/// Missing folders are created only when their parent is already allowed.
pub fn resolve_write_dir(raw: &str) -> Result<PathBuf, String> {
    let candidate = PathBuf::from(raw.trim());
    if candidate.as_os_str().is_empty() {
        return Err("Empty folder path".to_string());
    }

    let canonical = if candidate.exists() {
        fs::canonicalize(&candidate).map_err(|_| "Invalid folder path".to_string())?
    } else {
        let parent = candidate
            .parent()
            .ok_or_else(|| "Invalid folder path".to_string())?;
        let parent_canonical =
            fs::canonicalize(parent).map_err(|_| "Parent folder does not exist".to_string())?;
        if !path_is_within_roots(&parent_canonical, &allowed_roots()) {
            return Err("Folder is outside the allowed workspace".to_string());
        }
        let folder_name = candidate
            .file_name()
            .ok_or_else(|| "Invalid folder name".to_string())?;
        let created = parent_canonical.join(folder_name);
        fs::create_dir_all(&created).map_err(|_| "Could not create download folder".to_string())?;
        fs::canonicalize(&created).map_err(|_| "Invalid folder path".to_string())?
    };

    if !canonical.is_dir() {
        return Err("Target folder is not a directory".to_string());
    }
    if !path_is_within_roots(&canonical, &allowed_roots()) {
        return Err("Folder is outside the allowed workspace".to_string());
    }
    Ok(canonical)
}

/// Strip path separators, control characters, reserved Windows names, and
/// leading/trailing dots so a title can never escape the destination folder.
pub fn sanitize_filename_component(input: &str) -> String {
    let replaced: String = input
        .chars()
        .map(|c| {
            if c.is_control() || matches!(c, '<' | '>' | ':' | '"' | '/' | '\\' | '|' | '?' | '*' | '%') {
                '_'
            } else {
                c
            }
        })
        .collect();

    let collapsed = replaced.split_whitespace().collect::<Vec<_>>().join(" ");
    let mut safe = collapsed.trim_matches(|c: char| c == '.' || c == ' ').to_string();
    if safe.is_empty() || safe == "." || safe == ".." {
        safe = "Track".to_string();
    }

    let stem = safe
        .split('.')
        .next()
        .unwrap_or("")
        .to_ascii_uppercase();
    if matches!(
        stem.as_str(),
        "CON" | "PRN" | "AUX" | "NUL" | "COM1" | "COM2" | "COM3" | "COM4" | "COM5" | "COM6"
            | "COM7" | "COM8" | "COM9" | "LPT1" | "LPT2" | "LPT3" | "LPT4" | "LPT5" | "LPT6"
            | "LPT7" | "LPT8" | "LPT9"
    ) {
        safe.push('_');
    }

    safe.chars().take(MAX_FILENAME_LEN).collect()
}

pub fn sanitize_display_text(input: &str, max_len: usize) -> String {
    input
        .chars()
        .filter(|c| !c.is_control())
        .take(max_len)
        .collect::<String>()
        .trim()
        .to_string()
}

/// Append " (2)", " (3)" ... when a file already exists so we never silently
/// overwrite an existing track.
pub fn unique_download_path(dir: &Path, filename: &str) -> PathBuf {
    let initial = dir.join(filename);
    if !initial.exists() {
        return initial;
    }

    let stem = Path::new(filename)
        .file_stem()
        .and_then(|s| s.to_str())
        .unwrap_or("track");
    let extension = Path::new(filename)
        .extension()
        .and_then(|s| s.to_str())
        .unwrap_or("");

    for index in 2..1000 {
        let candidate_name = if extension.is_empty() {
            format!("{} ({})", stem, index)
        } else {
            format!("{} ({}).{}", stem, index, extension)
        };
        let candidate = dir.join(candidate_name);
        if !candidate.exists() {
            return candidate;
        }
    }
    dir.join(filename)
}

fn host_matches(host: &str, patterns: &[&str]) -> bool {
    patterns.iter().any(|pattern| {
        if let Some(suffix) = pattern.strip_prefix("*.") {
            host == suffix || host.ends_with(&format!(".{}", suffix))
        } else {
            host == *pattern
        }
    })
}

fn ip_is_blocked(ip: IpAddr) -> bool {
    match ip {
        IpAddr::V4(v4) => {
            v4.is_loopback()
                || v4.is_private()
                || v4.is_link_local()
                || v4.is_broadcast()
                || v4.is_documentation()
                || v4.is_unspecified()
                || v4.is_multicast()
        }
        IpAddr::V6(v6) => {
            let segments = v6.segments();
            v6.is_loopback()
                || v6.is_unspecified()
                || v6.is_multicast()
                || (segments[0] & 0xfe00) == 0xfc00 // fc00::/7 unique local
                || (segments[0] & 0xffc0) == 0xfe80 // fe80::/10 link local
        }
    }
}

pub fn validate_https_url(raw: &str, allowed_hosts: &[&str], label: &str) -> Result<Url, String> {
    let trimmed = raw.trim();
    if trimmed.is_empty() || trimmed.len() > MAX_URL_LEN {
        return Err(format!("Invalid {} URL", label));
    }

    let parsed = Url::parse(trimmed).map_err(|_| format!("Invalid {} URL", label))?;
    if parsed.scheme() != "https" {
        return Err(format!("Only HTTPS {} URLs are allowed", label));
    }
    if !parsed.username().is_empty() || parsed.password().is_some() {
        return Err(format!("Invalid {} URL credentials", label));
    }
    if parsed.port().is_some() && parsed.port() != Some(443) {
        return Err(format!("Non-standard {} URL port", label));
    }

    let host = parsed
        .host_str()
        .ok_or_else(|| format!("Missing {} URL host", label))?
        .to_ascii_lowercase();

    if host == "localhost" || host.ends_with(".localhost") {
        return Err("Localhost URLs are blocked".to_string());
    }
    if host.parse::<IpAddr>().is_ok() {
        return Err("Direct IP URLs are blocked".to_string());
    }
    if !host_matches(&host, allowed_hosts) {
        return Err(format!("{} host is not allowed", label));
    }

    // Best-effort DNS check to reject hosts resolving to internal addresses.
    if let Ok(addresses) = (host.as_str(), 443u16).to_socket_addrs() {
        for address in addresses {
            if ip_is_blocked(address.ip()) {
                return Err(format!("{} host resolves to a blocked address", label));
            }
        }
    }

    Ok(parsed)
}

pub fn validate_youtube_url(raw: &str) -> Result<Url, String> {
    validate_https_url(raw, YOUTUBE_HOSTS, "YouTube")
}

pub fn has_audio_magic(path: &Path) -> bool {
    let mut buffer = [0u8; 12];
    let read = fs::File::open(path)
        .and_then(|mut file| std::io::Read::read(&mut file, &mut buffer))
        .unwrap_or(0);
    if read < 4 {
        return false;
    }
    buffer.starts_with(b"ID3")
        || (read >= 2 && buffer[0] == 0xFF && (buffer[1] & 0xE0) == 0xE0)
        || buffer.starts_with(b"OggS")
        || buffer.starts_with(b"fLaC")
        || buffer.starts_with(b"RIFF")
        || (read >= 8 && &buffer[4..8] == b"ftyp")
}

pub fn has_media_magic(path: &Path) -> bool {
    if has_audio_magic(path) {
        return true;
    }
    let mut buffer = [0u8; 12];
    let read = fs::File::open(path)
        .and_then(|mut file| std::io::Read::read(&mut file, &mut buffer))
        .unwrap_or(0);
    read >= 4
        && (buffer.starts_with(&[0x1A, 0x45, 0xDF, 0xA3])
            || (buffer.starts_with(b"RIFF") && read >= 12 && &buffer[8..12] == b"AVI "))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn strips_path_separators() {
        assert_eq!(
            sanitize_filename_component("../../.config/autostart/evil"),
            "_.._.config_autostart_evil"
        );
    }

    #[test]
    fn strips_leading_dots_and_controls() {
        let value = sanitize_filename_component("...\u{0000}hello...");
        assert!(!value.contains('\u{0000}'));
        assert!(!value.starts_with('.'));
        assert!(!value.ends_with('.'));
    }

    #[test]
    fn escapes_output_template_wildcards() {
        assert_eq!(sanitize_filename_component("100% Love"), "100_ Love");
    }

    #[test]
    fn rejects_non_https_and_ip_hosts() {
        assert!(validate_https_url("http://archive.org/a.mp3", DOWNLOAD_HOSTS, "download").is_err());
        assert!(validate_https_url("https://127.0.0.1/a.mp3", DOWNLOAD_HOSTS, "download").is_err());
        assert!(validate_https_url("https://example.com/a.mp3", DOWNLOAD_HOSTS, "download").is_err());
        assert!(validate_https_url("https://archive.org/a.mp3", DOWNLOAD_HOSTS, "download").is_ok());
    }

    #[test]
    fn host_wildcards_are_suffix_only() {
        assert!(host_matches("ia800.us.archive.org", &["*.archive.org"]));
        assert!(!host_matches("archive.org.evil.com", &["*.archive.org"]));
    }
}
