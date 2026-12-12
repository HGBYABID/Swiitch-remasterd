use std::fs;
use std::io::{BufRead, BufReader, Read, Seek, SeekFrom, Write};
use std::net::{TcpListener, TcpStream};
use std::path::{Path, PathBuf};
use std::process::{Command, Stdio};
#[cfg(not(any(target_os = "android", target_os = "ios")))]
use sha2::{Digest, Sha256};
use tauri::http::{Response, StatusCode};
use tauri::Manager;

#[cfg(not(any(target_os = "android", target_os = "ios")))]
mod ai_webviews;
mod lyrics;
mod security;
mod hollow;
#[cfg(not(any(target_os = "android", target_os = "ios")))]
mod sync_server;

#[cfg(not(any(target_os = "android", target_os = "ios")))]
pub async fn run_standalone_sync_server() -> Result<(), String> {
    sync_server::run_standalone_server().await
}

pub struct MediaServerState {
    pub port: u16,
}

#[derive(serde::Serialize, serde::Deserialize, Clone, Debug)]
pub struct SongItem {
    pub id: String,
    pub title: String,
    pub artist: String,
    pub filename: String,
    pub path: String,
    pub url: String,
    pub size: u64,
    #[serde(rename = "sizeFormatted")]
    pub size_formatted: String,
    pub extension: String,
    pub mtime: u64,
}

#[derive(serde::Serialize, serde::Deserialize, Clone, Debug)]
pub struct VideoItem {
    pub path: String,
    pub url: String,
    pub name: String,
    #[serde(rename = "sizeFormatted")]
    pub size_formatted: Option<String>,
}

#[derive(serde::Serialize, serde::Deserialize, Clone, Debug)]
pub struct VideoStreamProbe {
    #[serde(rename = "isFragmentedMp4")]
    pub is_fragmented_mp4: bool,
    #[serde(rename = "mimeCodec")]
    pub mime_codec: String,
    #[serde(rename = "fileSize")]
    pub file_size: u64,
}

#[derive(serde::Serialize, serde::Deserialize, Clone, Debug)]
pub struct LyricsItem {
    pub text: String,
    pub filename: String,
    pub path: String,
    #[serde(rename = "isLrc")]
    pub is_lrc: bool,
}

#[derive(serde::Serialize, serde::Deserialize, Clone, Debug)]
#[serde(rename_all = "camelCase")]
pub struct NoteExportFile {
    pub filename: String,
    pub content: String,
}

#[derive(serde::Serialize, serde::Deserialize, Clone, Debug)]
#[serde(rename_all = "camelCase")]
pub struct ImportedNoteFile {
    pub name: String,
    pub content: String,
    pub modified: u64,
}

#[derive(serde::Serialize, serde::Deserialize, Clone, Debug)]
pub struct SaveRemixResponse {
    pub success: bool,
    #[serde(rename = "filePath")]
    pub file_path: Option<String>,
    pub filename: Option<String>,
    pub error: Option<String>,
}

#[derive(serde::Serialize, serde::Deserialize, Clone, Debug)]
pub struct DownloadResponse {
    pub success: bool,
    pub filename: Option<String>,
    pub path: Option<String>,
    pub error: Option<String>,
}

fn get_home_dir() -> String {
    std::env::var("HOME")
        .or_else(|_| std::env::var("USERPROFILE"))
        .unwrap_or_else(|_| ".".to_string())
}

fn get_default_songs_dir() -> String {
    let home = get_home_dir();
    let desktop_songs = format!("{}/Desktop/songs", home);
    if Path::new(&desktop_songs).is_dir() {
        return desktop_songs;
    }
    let music_dir = format!("{}/Music", home);
    if Path::new(&music_dir).is_dir() {
        return music_dir;
    }
    music_dir
}

fn read_json_limited(path: &Path) -> Option<serde_json::Value> {
    let meta = fs::metadata(path).ok()?;
    if meta.len() > security::MAX_STATE_BYTES {
        return None;
    }
    let raw = fs::read_to_string(path).ok()?;
    serde_json::from_str(&raw).ok()
}

pub(crate) fn get_user_data_dirs() -> (PathBuf, PathBuf) {
    let home = get_home_dir();
    let new_dir = PathBuf::from(format!("{}/.config/swiitch-remasterd", home));
    let legacy_dir = PathBuf::from(format!("{}/.config/my-switch-app", home));
    (new_dir, legacy_dir)
}

fn get_managed_bin_dir() -> PathBuf {
    get_user_data_dirs().0.join("bin")
}

/// Prefer the yt-dlp binary managed by Switch (auto-updated standalone build),
/// then a user-level install, then whatever is on PATH.
fn resolve_ytdlp_path() -> PathBuf {
    let exe_name = if cfg!(windows) { "yt-dlp.exe" } else { "yt-dlp" };
    let managed = get_managed_bin_dir().join(exe_name);
    if managed.is_file() {
        return managed;
    }
    let user_level = PathBuf::from(format!("{}/.local/bin/{}", get_home_dir(), exe_name));
    if user_level.is_file() {
        return user_level;
    }
    PathBuf::from(exe_name)
}

fn ytdlp_command() -> Command {
    Command::new(resolve_ytdlp_path())
}

/// Returns the directory containing Switch's managed ffmpeg, if present.
/// System ffmpeg is detected separately by yt-dlp itself.
fn managed_ffmpeg_dir() -> Option<PathBuf> {
    let dir = get_managed_bin_dir();
    let exe = if cfg!(windows) { "ffmpeg.exe" } else { "ffmpeg" };
    if dir.join(exe).is_file() {
        Some(dir)
    } else {
        None
    }
}

fn system_ffmpeg_available() -> bool {
    Command::new("ffmpeg")
        .arg("-version")
        .stdout(Stdio::null())
        .stderr(Stdio::null())
        .status()
        .map(|status| status.success())
        .unwrap_or(false)
}

fn has_ffmpeg() -> bool {
    managed_ffmpeg_dir().is_some() || system_ffmpeg_available()
}

/// Path to the ffmpeg binary used for offline media conversion: the managed
/// copy first, then whatever is installed on PATH.
fn resolve_ffmpeg_path() -> Option<PathBuf> {
    if let Some(dir) = managed_ffmpeg_dir() {
        let exe = if cfg!(windows) { "ffmpeg.exe" } else { "ffmpeg" };
        return Some(dir.join(exe));
    }
    if system_ffmpeg_available() {
        return Some(PathBuf::from("ffmpeg"));
    }
    None
}

fn push_ffmpeg_location(args: &mut Vec<String>) {
    if let Some(dir) = managed_ffmpeg_dir() {
        args.push("--ffmpeg-location".to_string());
        args.push(dir.to_string_lossy().to_string());
    }
}

fn is_valid_youtube_url(url: &str) -> bool {
    security::validate_youtube_url(url).is_ok()
}

/// Validate a path produced by yt-dlp before reporting it to the frontend.
fn validate_downloaded_media(path: &str, target_dir: &Path) -> Result<String, String> {
    let canonical_file =
        fs::canonicalize(path).map_err(|_| "Downloaded file was not found".to_string())?;
    let canonical_dir =
        fs::canonicalize(target_dir).map_err(|_| "Download folder is invalid".to_string())?;

    if !canonical_file.starts_with(&canonical_dir) {
        return Err("Downloaded file escaped the target folder".to_string());
    }
    if !canonical_file.is_file() {
        return Err("Downloaded file is not a regular file".to_string());
    }

    let size = fs::metadata(&canonical_file)
        .map(|meta| meta.len())
        .unwrap_or(0);
    if size == 0 || size > security::MAX_DOWNLOAD_BYTES {
        let _ = fs::remove_file(&canonical_file);
        return Err("Downloaded file was empty or too large".to_string());
    }
    if !security::has_media_magic(&canonical_file) {
        let _ = fs::remove_file(&canonical_file);
        return Err("Downloaded file is not a supported media file".to_string());
    }

    Ok(canonical_file.to_string_lossy().to_string())
}

/// Find a downloaded file by its `artist - title.` prefix when yt-dlp's
/// `--print after_move:filepath` output is unavailable.
fn find_newest_matching_file(dir: &str, prefix: &str) -> Option<String> {
    let entries = fs::read_dir(dir).ok()?;
    let mut best: Option<(u64, String)> = None;
    for entry in entries.flatten() {
        let path = entry.path();
        if !path.is_file() {
            continue;
        }
        let name = path.file_name().and_then(|n| n.to_str()).unwrap_or("");
        if !name.starts_with(prefix) {
            continue;
        }
        let mtime = entry
            .metadata()
            .ok()
            .and_then(|m| m.modified().ok())
            .and_then(|t| t.duration_since(std::time::UNIX_EPOCH).ok())
            .map(|d| d.as_millis() as u64)
            .unwrap_or(0);
        if best.as_ref().map(|(m, _)| mtime > *m).unwrap_or(true) {
            best = Some((mtime, path.to_string_lossy().to_string()));
        }
    }
    best.map(|(_, path)| path)
}

fn url_decode(s: &str) -> String {
    let mut res = Vec::new();
    let bytes = s.as_bytes();
    let mut i = 0;
    while i < bytes.len() {
        if bytes[i] == b'%' && i + 2 < bytes.len() {
            if let Ok(b) = u8::from_str_radix(&s[i + 1..i + 3], 16) {
                res.push(b);
                i += 3;
                continue;
            }
        } else if bytes[i] == b'+' {
            res.push(b' ');
            i += 1;
            continue;
        }
        res.push(bytes[i]);
        i += 1;
    }
    String::from_utf8_lossy(&res).to_string()
}

pub(crate) fn url_encode_component(s: &str) -> String {
    let mut res = String::new();
    for b in s.bytes() {
        match b {
            b'a'..=b'z' | b'A'..=b'Z' | b'0'..=b'9' | b'-' | b'_' | b'.' | b'~' => {
                res.push(b as char);
            }
            _ => {
                res.push_str(&format!("%{:02X}", b));
            }
        }
    }
    res
}

fn make_media_http_url(port: u16, full_path: &str) -> String {
    format!(
        "http://127.0.0.1:{}/media?path={}",
        port,
        url_encode_component(full_path)
    )
}

const BASE64_ALPHABET: &[u8; 64] =
    b"ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";

fn base64_encode(data: &[u8]) -> String {
    let mut result = String::with_capacity((data.len() + 2) / 3 * 4);
    for chunk in data.chunks(3) {
        let b0 = chunk[0];
        let b1 = if chunk.len() > 1 { chunk[1] } else { 0 };
        let b2 = if chunk.len() > 2 { chunk[2] } else { 0 };

        result.push(BASE64_ALPHABET[(b0 >> 2) as usize] as char);
        result.push(BASE64_ALPHABET[(((b0 & 0x03) << 4) | (b1 >> 4)) as usize] as char);
        if chunk.len() > 1 {
            result.push(BASE64_ALPHABET[(((b1 & 0x0F) << 2) | (b2 >> 6)) as usize] as char);
        } else {
            result.push('=');
        }
        if chunk.len() > 2 {
            result.push(BASE64_ALPHABET[(b2 & 0x3F) as usize] as char);
        } else {
            result.push('=');
        }
    }
    result
}

fn format_file_size(bytes: u64) -> String {
    if bytes == 0 {
        return "0 B".to_string();
    }
    let k = 1024.0f64;
    let sizes = ["B", "KB", "MB", "GB", "TB"];
    let i = (bytes as f64).log(k).floor() as usize;
    let i = i.min(sizes.len() - 1);
    let val = (bytes as f64) / k.powi(i as i32);
    format!("{:.1} {}", val, sizes[i])
}

fn clean_song_name(filename: &str) -> (String, String) {
    let stem = match filename.rfind('.') {
        Some(idx) => &filename[..idx],
        None => filename,
    };

    let mut raw = stem.trim().to_string();

    let prefixes = ["[NA]", "[na]"];
    for p in prefixes {
        if raw.to_lowercase().starts_with(&p.to_lowercase()) {
            raw = raw[p.len()..].trim().to_string();
        }
    }

    let junk_patterns = [
        "(Official Music Video)",
        "(Official Video)",
        "(Official Audio)",
        "(Lyrics)",
        "[HD]",
        "[Amv]",
        "- Coke Studio Bangla",
        "- Laser Vision Music Station",
        "- Bagdhara Band",
    ];
    for j in junk_patterns {
        let lower_raw = raw.to_lowercase();
        let lower_j = j.to_lowercase();
        if let Some(pos) = lower_raw.find(&lower_j) {
            raw.replace_range(pos..pos + j.len(), "");
            raw = raw.trim().to_string();
        }
    }

    if let Some(pos) = raw.find(" - ") {
        let artist = raw[..pos].trim().to_string();
        let title = raw[pos + 3..].trim().to_string();
        (
            if title.is_empty() {
                raw.clone()
            } else {
                title
            },
            if artist.is_empty() {
                "Unknown Artist".to_string()
            } else {
                artist
            },
        )
    } else {
        (raw, "Unknown Artist".to_string())
    }
}

pub(crate) fn get_mime_type(ext: &str) -> &'static str {
    match ext {
        "mp3" => "audio/mpeg",
        "wav" => "audio/wav",
        "ogg" => "audio/ogg",
        "flac" => "audio/flac",
        "m4a" | "aac" => "audio/mp4",
        "opus" => "audio/opus",
        "webm" => "audio/webm",
        "wma" => "audio/x-ms-wma",
        "mp4" | "m4v" => "video/mp4",
        "mkv" => "video/x-matroska",
        "mov" => "video/quicktime",
        "avi" => "video/x-msvideo",
        "ogv" => "video/ogg",
        _ => "application/octet-stream",
    }
}

fn parse_query_params(query: &str) -> Vec<(String, String)> {
    query
        .split('&')
        .filter(|part| !part.is_empty())
        .map(|part| {
            let mut kv = part.splitn(2, '=');
            let k = url_decode(kv.next().unwrap_or(""));
            let v = url_decode(kv.next().unwrap_or(""));
            (k, v)
        })
        .collect()
}

fn get_query_param(params: &[(String, String)], key: &str) -> Option<String> {
    params
        .iter()
        .find(|(k, _)| k == key)
        .map(|(_, v)| v.clone())
}

fn send_http_error(stream: &mut TcpStream, code: u16, status_text: &str, body: &str) {
    let resp = format!(
        "HTTP/1.1 {} {}\r\nAccess-Control-Allow-Origin: *\r\nContent-Type: text/plain\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{}",
        code,
        status_text,
        body.len(),
        body
    );
    let _ = stream.write_all(resp.as_bytes());
}

fn handle_media_http_request(
    mut stream: TcpStream,
    method: &str,
    params: &[(String, String)],
    range_header: Option<&str>,
) {
    let raw_path = match get_query_param(params, "path") {
        Some(p) if !p.trim().is_empty() => p,
        _ => {
            send_http_error(&mut stream, 400, "Bad Request", "Missing path parameter");
            return;
        }
    };

    let path_obj = Path::new(&raw_path);
    if !security::is_allowed_media_file(path_obj) {
        send_http_error(&mut stream, 403, "Forbidden", "Media path is not allowed");
        return;
    }
    if !path_obj.is_file() {
        send_http_error(&mut stream, 404, "Not Found", "Media file not found");
        return;
    }

    let meta = match fs::metadata(path_obj) {
        Ok(m) => m,
        Err(e) => {
            send_http_error(
                &mut stream,
                500,
                "Internal Server Error",
                &format!("Metadata error: {}", e),
            );
            return;
        }
    };

    let total_len = meta.len();
    let ext = path_obj
        .extension()
        .and_then(|e| e.to_str())
        .unwrap_or("")
        .to_lowercase();
    let mime = get_mime_type(&ext);
    let is_head = method.eq_ignore_ascii_case("HEAD");

    let mut file = match fs::File::open(path_obj) {
        Ok(f) => f,
        Err(e) => {
            send_http_error(
                &mut stream,
                500,
                "Internal Server Error",
                &format!("Open error: {}", e),
            );
            return;
        }
    };

    if total_len > 0 {
        if let Some(range_val) = range_header {
            let trimmed = range_val.trim();
            if let Some(range_spec) = trimmed.strip_prefix("bytes=") {
                // Handle single range (first range if comma-separated)
                let first_range = range_spec.split(',').next().unwrap_or("").trim();
                let mut parts = first_range.splitn(2, '-');
                let start_str = parts.next().unwrap_or("").trim();
                let end_str = parts.next().unwrap_or("").trim();

                let (start, end) = if start_str.is_empty() && !end_str.is_empty() {
                    // Suffix range: bytes=-500
                    let suffix: u64 = end_str.parse().unwrap_or(0);
                    let s = total_len.saturating_sub(suffix);
                    (s, total_len - 1)
                } else {
                    let s: u64 = start_str.parse().unwrap_or(0);
                    let e: u64 = if end_str.is_empty() {
                        total_len - 1
                    } else {
                        end_str.parse().unwrap_or(total_len - 1)
                    };
                    (s, e.min(total_len - 1))
                };

                if start > end || start >= total_len {
                    let resp = format!(
                        "HTTP/1.1 416 Range Not Satisfiable\r\nContent-Range: bytes */{}\r\nAccess-Control-Allow-Origin: *\r\nConnection: close\r\n\r\n",
                        total_len
                    );
                    let _ = stream.write_all(resp.as_bytes());
                    return;
                }

                let chunk_total = end - start + 1;
                let headers = format!(
                    "HTTP/1.1 206 Partial Content\r\nContent-Type: {}\r\nContent-Range: bytes {}-{}/{}\r\nContent-Length: {}\r\nAccept-Ranges: bytes\r\nAccess-Control-Allow-Origin: *\r\nAccess-Control-Expose-Headers: Content-Range, Content-Length, Accept-Ranges\r\nAccess-Control-Allow-Methods: GET, HEAD, POST, OPTIONS\r\nAccess-Control-Allow-Headers: *\r\nCross-Origin-Resource-Policy: cross-origin\r\nConnection: close\r\n\r\n",
                    mime, start, end, total_len, chunk_total
                );

                if stream.write_all(headers.as_bytes()).is_err() {
                    return;
                }

                if !is_head && file.seek(SeekFrom::Start(start)).is_ok() {
                    let mut buf = [0u8; 65536];
                    let mut remaining = chunk_total;
                    while remaining > 0 {
                        let to_read = (remaining as usize).min(buf.len());
                        match file.read(&mut buf[..to_read]) {
                            Ok(0) => break,
                            Ok(n) => {
                                if stream.write_all(&buf[..n]).is_err() {
                                    break;
                                }
                                remaining -= n as u64;
                            }
                            Err(_) => break,
                        }
                    }
                }
                return;
            }
        }
    }

    let headers = format!(
        "HTTP/1.1 200 OK\r\nContent-Type: {}\r\nContent-Length: {}\r\nAccept-Ranges: bytes\r\nAccess-Control-Allow-Origin: *\r\nAccess-Control-Expose-Headers: Content-Range, Content-Length, Accept-Ranges\r\nAccess-Control-Allow-Methods: GET, HEAD, POST, OPTIONS\r\nAccess-Control-Allow-Headers: *\r\nCross-Origin-Resource-Policy: cross-origin\r\nConnection: close\r\n\r\n",
        mime, total_len
    );

    if stream.write_all(headers.as_bytes()).is_err() {
        return;
    }

    if !is_head {
        let mut buf = [0u8; 65536];
        loop {
            match file.read(&mut buf) {
                Ok(0) => break,
                Ok(n) => {
                    if stream.write_all(&buf[..n]).is_err() {
                        break;
                    }
                }
                Err(_) => break,
            }
        }
    }
}

/// Follow redirects with a tiny ranged request and return the final URL, but
/// only if every hop ends up back on an allowlisted host. The actual stream is
/// then fetched from that URL with redirects disabled, so curl can never pull
/// bytes from an unvalidated host.
pub(crate) fn resolve_proxy_redirect_target(target_url: &str) -> Result<String, String> {
    let null_sink = if cfg!(windows) { "NUL" } else { "/dev/null" };
    let output = Command::new("curl")
        .args([
            "-sS",
            "-L",
            "--fail",
            "--proto",
            "=https",
            "--proto-redir",
            "=https",
            "--max-redirs",
            "4",
            "--connect-timeout",
            "10",
            "--max-time",
            "30",
            "--max-filesize",
            "1048576",
            "--range",
            "0-0",
            "-o",
            null_sink,
            "--write-out",
            "%{url_effective}",
            "--",
            target_url,
        ])
        .output();

    match output {
        Ok(out) if out.status.success() => {
            let effective = String::from_utf8_lossy(&out.stdout).trim().to_string();
            security::validate_https_url(&effective, security::DOWNLOAD_HOSTS, "proxy redirect")
                .map(|url| url.to_string())
        }
        _ => Err("Could not resolve the upstream media host".to_string()),
    }
}

fn handle_proxy_http_request(mut stream: TcpStream, params: &[(String, String)]) {
    let target_url = match get_query_param(params, "url") {
        Some(raw) => match security::validate_https_url(&raw, security::DOWNLOAD_HOSTS, "proxy") {
            Ok(url) => url.to_string(),
            Err(message) => {
                send_http_error(&mut stream, 403, "Forbidden", &message);
                return;
            }
        },
        None => {
            send_http_error(&mut stream, 400, "Bad Request", "Invalid URL");
            return;
        }
    };

    let target_url = match resolve_proxy_redirect_target(&target_url) {
        Ok(url) => url,
        Err(message) => {
            send_http_error(&mut stream, 502, "Bad Gateway", &message);
            return;
        }
    };

    let max_bytes_arg = security::MAX_DOWNLOAD_BYTES.to_string();
    let output = Command::new("curl")
        .args([
            "-sS",
            "--fail",
            "--proto",
            "=https",
            "--connect-timeout",
            "10",
            "--max-time",
            "120",
            "--max-filesize",
            &max_bytes_arg,
            &target_url,
        ])
        .stdout(Stdio::piped())
        .spawn();

    match output {
        Ok(mut child) => {
            if let Some(mut stdout) = child.stdout.take() {
                let mut buf = [0u8; 32768];
                // Read first chunk to confirm stream opened cleanly
                match stdout.read(&mut buf) {
                    Ok(n) if n > 0 => {
                        let headers = "HTTP/1.1 200 OK\r\nContent-Type: audio/mpeg\r\nAccess-Control-Allow-Origin: *\r\nAccess-Control-Allow-Methods: GET, HEAD, OPTIONS\r\nAccess-Control-Allow-Headers: *\r\nCross-Origin-Resource-Policy: cross-origin\r\nConnection: close\r\n\r\n";
                        let mut total_bytes = n as u64;
                        if stream.write_all(headers.as_bytes()).is_ok()
                            && stream.write_all(&buf[..n]).is_ok()
                        {
                            while total_bytes <= security::MAX_DOWNLOAD_BYTES {
                                match stdout.read(&mut buf) {
                                    Ok(0) => break,
                                    Ok(read_n) => {
                                        total_bytes += read_n as u64;
                                        if total_bytes > security::MAX_DOWNLOAD_BYTES {
                                            break;
                                        }
                                        if stream.write_all(&buf[..read_n]).is_err() {
                                            break;
                                        }
                                    }
                                    Err(_) => break,
                                }
                            }
                        }
                    }
                    _ => {
                        send_http_error(&mut stream, 502, "Bad Gateway", "Upstream audio stream empty");
                    }
                }
            }
            let _ = child.kill();
            let _ = child.wait();
        }
        Err(e) => {
            send_http_error(
                &mut stream,
                502,
                "Bad Gateway",
                &format!("Curl spawn error: {}", e),
            );
        }
    }
}

fn sanitize_audio_filename(filename: &str) -> String {
    let mut safe_name = security::sanitize_filename_component(filename);

    if safe_name.is_empty() {
        safe_name = format!("Remix_{}.wav", chrono_timestamp_secs());
    }
    if !safe_name.to_lowercase().ends_with(".wav") && !safe_name.to_lowercase().ends_with(".mp3") {
        safe_name.push_str(".wav");
    }
    safe_name
}

fn chrono_timestamp_secs() -> u64 {
    std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map(|d| d.as_secs())
        .unwrap_or(0)
}

fn handle_save_remix_post<R: Read>(
    mut reader: R,
    mut stream: TcpStream,
    params: &[(String, String)],
    content_length: u64,
) {
    let filename = get_query_param(params, "filename").unwrap_or_else(|| "Remix Track".to_string());
    let folder_opt = get_query_param(params, "folder");

    let target_folder = match folder_opt {
        Some(f) if !f.trim().is_empty() => f,
        _ => get_default_songs_dir(),
    };

    let target_path = match security::resolve_write_dir(&target_folder) {
        Ok(path) => path,
        Err(message) => {
            let json = serde_json::to_string(&SaveRemixResponse {
                success: false,
                file_path: None,
                filename: None,
                error: Some(message),
            })
            .unwrap_or_default();
            let resp = format!(
                "HTTP/1.1 403 Forbidden\r\nContent-Type: application/json\r\nAccess-Control-Allow-Origin: *\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{}",
                json.len(),
                json
            );
            let _ = stream.write_all(resp.as_bytes());
            return;
        }
    };

    let safe_name = sanitize_audio_filename(&filename);
    let file_full_path = security::unique_download_path(&target_path, &safe_name);
    let final_filename = file_full_path
        .file_name()
        .and_then(|name| name.to_str())
        .unwrap_or(&safe_name)
        .to_string();

    if content_length == 0 || content_length > security::MAX_DOWNLOAD_BYTES {
        let json = serde_json::to_string(&SaveRemixResponse {
            success: false,
            file_path: None,
            filename: None,
            error: Some("Remix file is empty or too large (max 100 MB)".to_string()),
        })
        .unwrap_or_default();
        let resp = format!(
            "HTTP/1.1 413 Payload Too Large\r\nContent-Type: application/json\r\nAccess-Control-Allow-Origin: *\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{}",
            json.len(),
            json
        );
        let _ = stream.write_all(resp.as_bytes());
        return;
    }

    let write_res: Result<(), String> = (|| {
        let mut out = fs::File::create(&file_full_path).map_err(|e| e.to_string())?;
        let mut limited = reader.by_ref().take(content_length);
        let copied = std::io::copy(&mut limited, &mut out).map_err(|e| e.to_string())?;
        if copied != content_length {
            return Err(format!(
                "Incomplete write: expected {} bytes, got {}",
                content_length, copied
            ));
        }
        Ok(())
    })();

    let payload = match write_res {
        Ok(()) => SaveRemixResponse {
            success: true,
            file_path: Some(file_full_path.to_string_lossy().to_string()),
            filename: Some(final_filename),
            error: None,
        },
        Err(err) => SaveRemixResponse {
            success: false,
            file_path: None,
            filename: None,
            error: Some(err),
        },
    };

    let json = serde_json::to_string(&payload).unwrap_or_default();
    let status = if payload.success {
        "200 OK"
    } else {
        "500 Internal Server Error"
    };
    let resp = format!(
        "HTTP/1.1 {}\r\nContent-Type: application/json\r\nAccess-Control-Allow-Origin: *\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{}",
        status,
        json.len(),
        json
    );
    let _ = stream.write_all(resp.as_bytes());
}

fn handle_http_connection(stream: TcpStream) {
    let _ = stream.set_read_timeout(Some(std::time::Duration::from_secs(30)));
    let _ = stream.set_write_timeout(Some(std::time::Duration::from_secs(30)));

    let mut write_stream = match stream.try_clone() {
        Ok(s) => s,
        Err(_) => return,
    };

    let mut reader = BufReader::new(stream);
    let mut request_line = String::new();
    if reader.read_line(&mut request_line).is_err() || request_line.is_empty() {
        return;
    }

    let parts: Vec<&str> = request_line.trim_end().split_whitespace().collect();
    if parts.len() < 2 {
        return;
    }
    let method = parts[0];
    let raw_target = parts[1];

    let mut range_header: Option<String> = None;
    let mut content_length: u64 = 0;
    let mut origin: Option<String> = None;

    loop {
        let mut header_line = String::new();
        if reader.read_line(&mut header_line).is_err() {
            return;
        }
        let trimmed = header_line.trim_end_matches(&['\r', '\n'][..]);
        if trimmed.is_empty() {
            break;
        }
        if let Some((k, v)) = trimmed.split_once(':') {
            let kl = k.trim().to_ascii_lowercase();
            let vl = v.trim();
            if kl == "range" {
                range_header = Some(vl.to_string());
            } else if kl == "content-length" {
                content_length = vl.parse().unwrap_or(0);
            } else if kl == "origin" {
                origin = Some(vl.to_string());
            }
        }
    }

    // This server is unauthenticated by design (it only binds to loopback),
    // so reject requests initiated by regular web pages. Without this check a
    // website could use /proxy or /save-remix as a local CSRF/SSRF primitive.
    let origin_allowed = match origin.as_deref() {
        None => true,
        Some(value) => {
            let normalized = value.trim().to_ascii_lowercase();
            matches!(
                normalized.as_str(),
                "tauri://localhost"
                    | "http://tauri.localhost"
                    | "https://tauri.localhost"
                    | "http://localhost:1420"
                    | "http://127.0.0.1:1420"
            )
        }
    };
    if !origin_allowed {
        send_http_error(&mut write_stream, 403, "Forbidden", "Origin is not allowed");
        return;
    }

    if method.eq_ignore_ascii_case("OPTIONS") {
        let resp = "HTTP/1.1 204 No Content\r\nAccess-Control-Allow-Origin: *\r\nAccess-Control-Allow-Methods: GET, POST, HEAD, OPTIONS\r\nAccess-Control-Allow-Headers: *\r\nAccess-Control-Max-Age: 86400\r\nConnection: close\r\n\r\n";
        let _ = write_stream.write_all(resp.as_bytes());
        return;
    }

    let (route, query) = match raw_target.split_once('?') {
        Some((r, q)) => (r, q),
        None => (raw_target, ""),
    };
    let params = parse_query_params(query);

    match route {
        "/media" => {
            handle_media_http_request(write_stream, method, &params, range_header.as_deref());
        }
        "/proxy" => {
            handle_proxy_http_request(write_stream, &params);
        }
        "/save-remix" if method.eq_ignore_ascii_case("POST") => {
            handle_save_remix_post(reader, write_stream, &params, content_length);
        }
        _ => {
            send_http_error(&mut write_stream, 404, "Not Found", "Unknown endpoint");
        }
    }
}

fn start_media_http_server() -> u16 {
    let listener = TcpListener::bind("127.0.0.1:0").expect("Failed to bind local media server");
    let port = listener
        .local_addr()
        .expect("Failed to get local media port")
        .port();

    std::thread::spawn(move || {
        for stream_res in listener.incoming() {
            if let Ok(stream) = stream_res {
                std::thread::spawn(move || {
                    handle_http_connection(stream);
                });
            }
        }
    });

    port
}

// Tauri Commands

fn find_subslice(haystack: &[u8], needle: &[u8]) -> Option<usize> {
    if needle.is_empty() || haystack.len() < needle.len() {
        return None;
    }
    haystack.windows(needle.len()).position(|w| w == needle)
}

#[tauri::command]
fn probe_video_stream(path: String) -> Option<VideoStreamProbe> {
    let path_obj = Path::new(&path);
    if !security::is_allowed_media_file(path_obj) {
        return None;
    }
    let meta = fs::metadata(path_obj).ok()?;
    let file_size = meta.len();
    let mut file = fs::File::open(&path).ok()?;

    let mut pos: u64 = 0;
    let mut is_fragmented_mp4 = false;
    let mut codecs: Vec<String> = Vec::new();
    let mut header_buf = [0u8; 16];

    while pos + 8 <= file_size {
        if file.seek(SeekFrom::Start(pos)).is_err() {
            break;
        }
        if file.read_exact(&mut header_buf[..8]).is_err() {
            break;
        }
        let size32 = u32::from_be_bytes([
            header_buf[0],
            header_buf[1],
            header_buf[2],
            header_buf[3],
        ]) as u64;
        let box_type = [header_buf[4], header_buf[5], header_buf[6], header_buf[7]];

        let (box_size, header_len) = if size32 == 1 {
            if pos + 16 > file_size || file.read_exact(&mut header_buf[8..16]).is_err() {
                break;
            }
            let size64 = u64::from_be_bytes([
                header_buf[8],
                header_buf[9],
                header_buf[10],
                header_buf[11],
                header_buf[12],
                header_buf[13],
                header_buf[14],
                header_buf[15],
            ]);
            (size64, 16u64)
        } else if size32 == 0 {
            (file_size - pos, 8u64)
        } else {
            (size32, 8u64)
        };

        if box_size < header_len {
            break;
        }

        if &box_type == b"moof" {
            is_fragmented_mp4 = true;
            if !codecs.is_empty() {
                break;
            }
        } else if &box_type == b"moov" {
            let moov_payload_len = (box_size - header_len).min(4 * 1024 * 1024) as usize;
            let mut moov_bytes = vec![0u8; moov_payload_len];
            if file.read_exact(&mut moov_bytes).is_ok() {
                if find_subslice(&moov_bytes, b"mvex").is_some() {
                    is_fragmented_mp4 = true;
                }
                if let Some(idx) = find_subslice(&moov_bytes, b"avcC") {
                    if idx + 8 < moov_bytes.len() {
                        let prof = moov_bytes[idx + 5];
                        let compat = moov_bytes[idx + 6];
                        let level = moov_bytes[idx + 7];
                        codecs.push(format!("avc1.{:02x}{:02x}{:02x}", prof, compat, level));
                    }
                }
                if find_subslice(&moov_bytes, b"mp4a").is_some() {
                    codecs.push("mp4a.40.2".to_string());
                }
            }
            if is_fragmented_mp4 && !codecs.is_empty() {
                break;
            }
        }

        if pos + box_size >= file_size {
            break;
        }
        pos += box_size;
    }

    let mime_codec = if codecs.is_empty() {
        "video/mp4".to_string()
    } else {
        format!("video/mp4; codecs=\"{}\"", codecs.join(", "))
    };

    Some(VideoStreamProbe {
        is_fragmented_mp4,
        mime_codec,
        file_size,
    })
}

#[tauri::command]
fn get_media_server_port(state: tauri::State<'_, MediaServerState>) -> u16 {
    state.port
}

#[tauri::command]
fn resolve_media_url(state: tauri::State<'_, MediaServerState>, path: String) -> String {
    let clean = if let Some(rest) = path.strip_prefix("media://localhost") {
        url_decode(rest)
    } else if let Some(rest) = path.strip_prefix("media://") {
        url_decode(rest)
    } else if let Some(idx) = path.find("/media?path=") {
        let q = &path[idx + "/media?path=".len()..];
        let encoded = q.split('&').next().unwrap_or("");
        url_decode(encoded)
    } else {
        path
    };
    if !security::is_allowed_media_file(Path::new(&clean)) {
        return String::new();
    }
    make_media_http_url(state.port, &clean)
}

/// Build a stable cache name for a converted track. The original path, size
/// and modification time are part of the key so editing/replacing a file
/// invalidates its cached conversion.
#[cfg(not(any(target_os = "android", target_os = "ios")))]
fn transcode_cache_key(source: &Path, meta: &fs::Metadata) -> String {
    let mtime = meta
        .modified()
        .ok()
        .and_then(|time| time.duration_since(std::time::UNIX_EPOCH).ok())
        .map(|duration| duration.as_millis())
        .unwrap_or(0);
    let mut hasher = Sha256::new();
    hasher.update(source.to_string_lossy().as_bytes());
    hasher.update(b"\0");
    hasher.update(meta.len().to_string().as_bytes());
    hasher.update(b"\0");
    hasher.update(mtime.to_string().as_bytes());
    let digest = hasher.finalize();
    let hex: String = digest.iter().map(|byte| format!("{:02x}", byte)).collect();
    hex[..32].to_string()
}

#[cfg(not(any(target_os = "android", target_os = "ios")))]
fn run_ffmpeg_conversion(
    ffmpeg: &Path,
    source: &Path,
    destination: &Path,
    codec_args: &[&str],
) -> Result<(), String> {
    let mut args = vec![
        "-hide_banner",
        "-loglevel",
        "error",
        "-nostdin",
        "-y",
        "-i",
    ];
    let source_arg = source.to_string_lossy().to_string();
    args.push(&source_arg);
    args.extend_from_slice(&[
        "-map",
        "0:a:0",
        "-vn",
        "-map_metadata",
        "-1",
    ]);
    args.extend_from_slice(codec_args);
    let destination_arg = destination.to_string_lossy().to_string();
    args.push(&destination_arg);

    let output = Command::new(ffmpeg)
        .args(&args)
        .output()
        .map_err(|err| format!("Could not run ffmpeg: {}", err))?;

    if !output.status.success() {
        let stderr = String::from_utf8_lossy(&output.stderr);
        let detail = stderr
            .lines()
            .rev()
            .find(|line| !line.trim().is_empty())
            .unwrap_or("ffmpeg could not decode this file")
            .trim()
            .to_string();
        return Err(detail);
    }

    let size = fs::metadata(destination).map(|meta| meta.len()).unwrap_or(0);
    if size == 0 {
        return Err("ffmpeg produced an empty audio file".to_string());
    }
    Ok(())
}

/// Convert an audio file the system media engine cannot decode into a format
/// WebKitGTK can always play (MP3, with WAV as a fallback). Results are cached
/// under the app config directory so each file is converted only once.
#[cfg(not(any(target_os = "android", target_os = "ios")))]
fn transcode_audio_file(path: &str, port: u16) -> Result<String, String> {
    if port == 0 {
        return Err("The local media server is not ready yet.".to_string());
    }

    let source = Path::new(path);
    if !security::is_allowed_media_file(source) {
        return Err(
            "The audio file is outside the allowed media folders or no longer exists.".to_string(),
        );
    }

    let meta = fs::metadata(source)
        .map_err(|err| format!("Could not read the audio file: {}", err))?;
    let cache_dir = security::transcode_cache_dir();
    fs::create_dir_all(&cache_dir)
        .map_err(|err| format!("Could not create the transcode cache: {}", err))?;

    let key = transcode_cache_key(source, &meta);
    let mp3_path = cache_dir.join(format!("{}.mp3", key));
    let wav_path = cache_dir.join(format!("{}.wav", key));

    for cached in [&mp3_path, &wav_path] {
        if cached.is_file() {
            let size = fs::metadata(cached).map(|m| m.len()).unwrap_or(0);
            if size > 0 {
                return Ok(make_media_http_url(
                    port,
                    &cached.to_string_lossy(),
                ));
            }
        }
    }

    let ffmpeg = resolve_ffmpeg_path().ok_or_else(|| {
        "This track uses a codec the built-in player cannot decode, and ffmpeg is not installed to convert it."
            .to_string()
    })?;

    let mut errors: Vec<String> = Vec::new();
    let pid = std::process::id();

    let mp3_tmp = cache_dir.join(format!(".{}.{}.part.mp3", key, pid));
    match run_ffmpeg_conversion(
        &ffmpeg,
        source,
        &mp3_tmp,
        &["-c:a", "libmp3lame", "-b:a", "192k", "-ar", "44100", "-ac", "2"],
    ) {
        Ok(()) => {
            if fs::rename(&mp3_tmp, &mp3_path).is_err() {
                let _ = fs::remove_file(&mp3_tmp);
                if !mp3_path.is_file() {
                    return Err("Could not store the converted audio file.".to_string());
                }
            }
            return Ok(make_media_http_url(port, &mp3_path.to_string_lossy()));
        }
        Err(err) => {
            let _ = fs::remove_file(&mp3_tmp);
            errors.push(format!("MP3: {}", err));
        }
    }

    let wav_tmp = cache_dir.join(format!(".{}.{}.part.wav", key, pid));
    match run_ffmpeg_conversion(
        &ffmpeg,
        source,
        &wav_tmp,
        &["-c:a", "pcm_s16le", "-ar", "44100", "-ac", "2"],
    ) {
        Ok(()) => {
            if fs::rename(&wav_tmp, &wav_path).is_err() {
                let _ = fs::remove_file(&wav_tmp);
                if !wav_path.is_file() {
                    return Err("Could not store the converted audio file.".to_string());
                }
            }
            Ok(make_media_http_url(port, &wav_path.to_string_lossy()))
        }
        Err(err) => {
            let _ = fs::remove_file(&wav_tmp);
            errors.push(format!("WAV: {}", err));
            Err(format!(
                "This audio file could not be decoded. {}",
                errors.join(" | ")
            ))
        }
    }
}

#[cfg(not(any(target_os = "android", target_os = "ios")))]
#[tauri::command]
async fn prepare_audio_for_playback(
    state: tauri::State<'_, MediaServerState>,
    path: String,
) -> Result<String, String> {
    let port = state.port;
    tauri::async_runtime::spawn_blocking(move || transcode_audio_file(&path, port))
        .await
        .map_err(|err| format!("Audio conversion task failed: {}", err))?
}

#[tauri::command]
fn get_default_folder() -> String {
    get_default_songs_dir()
}

pub(crate) fn scan_songs_in_dir(folder_path: Option<String>, port: u16) -> Vec<SongItem> {
    let target = match folder_path {
        Some(p) if !p.trim().is_empty() => p,
        _ => get_default_songs_dir(),
    };

    let dir_path = Path::new(&target);
    if !security::is_allowed_media_dir(dir_path) {
        return Vec::new();
    }

    let supported = ["mp3", "m4a", "wav", "ogg", "flac", "aac", "opus", "webm", "wma"];
    let mut songs = Vec::new();

    if let Ok(entries) = fs::read_dir(dir_path) {
        for entry in entries.flatten() {
            if entry.file_type().map(|kind| kind.is_symlink()).unwrap_or(true) {
                continue;
            }
            let path = entry.path();
            if path.is_file() {
                let hidden = path
                    .file_name()
                    .and_then(|n| n.to_str())
                    .map(|name| name.starts_with('.'))
                    .unwrap_or(true);
                if hidden {
                    continue;
                }
                if let Some(ext) = path.extension().and_then(|e| e.to_str()) {
                    let ext_lower = ext.to_lowercase();
                    if supported.contains(&ext_lower.as_str()) {
                        let filename = path
                            .file_name()
                            .and_then(|n| n.to_str())
                            .unwrap_or("")
                            .to_string();
                        let full_path = path.to_string_lossy().to_string();
                        let metadata = fs::metadata(&path).ok();
                        let size = metadata.as_ref().map(|m| m.len()).unwrap_or(0);
                        let mtime = metadata
                            .as_ref()
                            .and_then(|m| m.modified().ok())
                            .and_then(|t| t.duration_since(std::time::UNIX_EPOCH).ok())
                            .map(|d| d.as_millis() as u64)
                            .unwrap_or(0);

                        let (title, artist) = clean_song_name(&filename);
                        let url = if port > 0 {
                            make_media_http_url(port, &full_path)
                        } else {
                            String::new()
                        };
                        let song_id = base64_encode(full_path.as_bytes());

                        songs.push(SongItem {
                            id: song_id,
                            title,
                            artist,
                            filename,
                            path: full_path,
                            url,
                            size,
                            size_formatted: format_file_size(size),
                            extension: ext.to_uppercase(),
                            mtime,
                        });
                    }
                }
            }
        }
    }

    songs.sort_by(|a, b| a.title.to_lowercase().cmp(&b.title.to_lowercase()));
    songs
}

#[tauri::command]
fn get_songs(state: tauri::State<'_, MediaServerState>, folder_path: Option<String>) -> Vec<SongItem> {
    scan_songs_in_dir(folder_path, state.port)
}

fn run_picker_command(zenity_args: &[&str], kdialog_args: &[&str]) -> Option<String> {
    if let Ok(output) = Command::new("zenity").args(zenity_args).output() {
        if output.status.success() {
            let path = String::from_utf8_lossy(&output.stdout).trim().to_string();
            if !path.is_empty() {
                return Some(path);
            }
        }
        return None;
    }

    if let Ok(output) = Command::new("kdialog").args(kdialog_args).output() {
        if output.status.success() {
            let path = String::from_utf8_lossy(&output.stdout).trim().to_string();
            if !path.is_empty() {
                return Some(path);
            }
        }
    }
    None
}

#[tauri::command]
async fn select_folder() -> Option<String> {
    tauri::async_runtime::spawn_blocking(move || {
        let default_dir = get_default_songs_dir();
        let initial = if Path::new(&default_dir).exists() {
            format!("{}/", default_dir)
        } else {
            format!("{}/", get_home_dir())
        };
        let filename_arg = format!("--filename={}", initial);

        run_picker_command(
            &[
                "--file-selection",
                "--directory",
                "--title=Select Music Folder",
                &filename_arg,
            ],
            &["--getexistingdirectory", &initial, "--title", "Select Music Folder"],
        )
    })
    .await
    .ok()?
}

#[tauri::command]
fn open_in_folder(file_path: String) {
    let path = Path::new(&file_path);
    let target = if path.is_file() {
        path.parent().unwrap_or(path)
    } else {
        path
    };

    let allowed = if target.is_dir() {
        security::is_allowed_media_dir(target)
    } else {
        security::is_allowed_media_file(target)
    };
    if !allowed {
        return;
    }

    let _ = Command::new("xdg-open").arg(target).spawn();
}

#[tauri::command]
async fn select_video(state: tauri::State<'_, MediaServerState>) -> Result<Option<VideoItem>, ()> {
    let port = state.port;
    let res = tauri::async_runtime::spawn_blocking(move || {
        let videos_dir = format!("{}/Videos", get_home_dir());
        let initial = if Path::new(&videos_dir).exists() {
            format!("{}/", videos_dir)
        } else {
            format!("{}/", get_home_dir())
        };
        let filename_arg = format!("--filename={}", initial);

        let full_path = run_picker_command(
            &[
                "--file-selection",
                "--title=Select Background Video",
                &filename_arg,
                "--file-filter=Video Files | *.mp4 *.MP4 *.webm *.WEBM *.mkv *.MKV *.mov *.MOV *.avi *.AVI *.m4v *.M4V *.ogv *.OGV",
                "--file-filter=All Files | *",
            ],
            &[
                "--getopenfilename",
                &initial,
                "Video Files (*.mp4 *.webm *.mkv *.mov *.avi *.m4v *.ogv)|All Files (*)",
                "--title",
                "Select Background Video",
            ],
        )?;

        if Path::new(&full_path).is_file() {
            let path_obj = Path::new(&full_path);
            let name = path_obj
                .file_name()
                .and_then(|n| n.to_str())
                .unwrap_or("video.mp4")
                .to_string();
            let size = fs::metadata(path_obj).map(|m| format_file_size(m.len())).ok();
            return Some(VideoItem {
                url: make_media_http_url(port, &full_path),
                path: full_path,
                name,
                size_formatted: size,
            });
        }
        None
    })
    .await
    .map_err(|_| ())?;

    Ok(res)
}

pub(crate) fn scan_local_videos(port: u16) -> Vec<VideoItem> {
    let home = get_home_dir();
    let candidate_dirs = [
        format!("{}/Videos", home),
        format!("{}/Downloads", home),
    ];

    let supported = ["mp4", "m4v", "webm", "mkv", "mov", "avi", "ogv"];
    let mut videos = Vec::new();

    for dir_str in candidate_dirs {
        let dir_path = Path::new(&dir_str);
        if !dir_path.exists() || !dir_path.is_dir() {
            continue;
        }
        if let Ok(entries) = fs::read_dir(dir_path) {
            for entry in entries.flatten() {
                let path = entry.path();
                if path.is_file() {
                    let hidden = path
                        .file_name()
                        .and_then(|n| n.to_str())
                        .map(|name| name.starts_with('.'))
                        .unwrap_or(true);
                    if hidden {
                        continue;
                    }
                    if let Some(ext) = path.extension().and_then(|e| e.to_str()) {
                        if supported.contains(&ext.to_lowercase().as_str()) {
                            let name = path
                                .file_name()
                                .and_then(|n| n.to_str())
                                .unwrap_or("video")
                                .to_string();
                            let full_path = path.to_string_lossy().to_string();
                            let size = fs::metadata(&path).map(|m| format_file_size(m.len())).ok();
                            let url = if port > 0 {
                                make_media_http_url(port, &full_path)
                            } else {
                                String::new()
                            };
                            videos.push(VideoItem {
                                url,
                                path: full_path,
                                name,
                                size_formatted: size,
                            });
                        }
                    }
                }
            }
        }
    }

    videos.sort_by(|a, b| a.name.to_lowercase().cmp(&b.name.to_lowercase()));
    videos
}

#[tauri::command]
fn list_local_videos(state: tauri::State<'_, MediaServerState>) -> Vec<VideoItem> {
    scan_local_videos(state.port)
}

#[tauri::command]
fn get_local_lyrics(audio_path: String) -> Option<LyricsItem> {
    let p = Path::new(&audio_path);
    if !security::is_allowed_media_file(p) {
        return None;
    }

    let local = lyrics::read_local_lyrics(p)?;
    let filename = local
        .path
        .file_name()
        .and_then(|name| name.to_str())
        .unwrap_or("lyrics.txt")
        .to_string();

    Some(LyricsItem {
        text: local.text,
        filename,
        path: local.path.to_string_lossy().to_string(),
        is_lrc: local.is_lrc,
    })
}

#[tauri::command]
async fn select_lyrics_file() -> Option<LyricsItem> {
    tauri::async_runtime::spawn_blocking(move || {
        let home = get_home_dir();
        let full_path = run_picker_command(
            &[
                "--file-selection",
                "--title=Select Lyrics File (.lrc or .txt)",
                "--file-filter=Lyrics Files | *.lrc *.LRC *.txt *.TXT",
                "--file-filter=All Files | *",
            ],
            &[
                "--getopenfilename",
                &home,
                "Lyrics Files (*.lrc *.txt)|All Files (*)",
                "--title",
                "Select Lyrics File (.lrc or .txt)",
            ],
        )?;

        let p = Path::new(&full_path);
        if let Ok(text) = fs::read_to_string(p) {
            let filename = p
                .file_name()
                .and_then(|n| n.to_str())
                .unwrap_or("lyrics.lrc")
                .to_string();
            let is_lrc = filename.to_lowercase().ends_with(".lrc");
            return Some(LyricsItem {
                text,
                filename,
                path: full_path,
                is_lrc,
            });
        }
        None
    })
    .await
    .ok()?
}

#[tauri::command]
async fn save_text_file(default_name: String, content: String) -> Option<String> {
    if content.len() as u64 > security::MAX_STATE_BYTES {
        return None;
    }

    tauri::async_runtime::spawn_blocking(move || {
        let home = get_home_dir();
        let desktop = format!("{}/Desktop", home);
        let base_dir = if Path::new(&desktop).is_dir() {
            desktop
        } else {
            home
        };
        let safe_name = security::sanitize_filename_component(
            Path::new(&default_name)
                .file_name()
                .and_then(|name| name.to_str())
                .unwrap_or("switch_export.json"),
        );
        let safe_name = if safe_name.is_empty() {
            "switch_export.json".to_string()
        } else {
            safe_name
        };
        let initial = format!("{}/{}", base_dir, safe_name);
        let filename_arg = format!("--filename={}", initial);

        let target = run_picker_command(
            &[
                "--file-selection",
                "--save",
                "--confirm-overwrite",
                "--title=Save Export File",
                &filename_arg,
            ],
            &["--getsavefilename", &initial, "--title", "Save Export File"],
        )?;

        if fs::write(&target, content.as_bytes()).is_ok() {
            return Some(target);
        }
        None
    })
    .await
    .ok()?
}

const MAX_NOTE_BYTES: usize = 200_000;
const MAX_NOTE_FILES: usize = 2_000;
const MAX_NOTE_TOTAL_BYTES: usize = 30 * 1024 * 1024;

/// Writes Markdown notes into a `Switch Notes` subfolder of a user-selected
/// directory. Existing files are never overwritten: a numeric suffix is added
/// instead, so exporting twice cannot clobber vault content.
#[tauri::command]
async fn export_notes_folder(notes: Vec<NoteExportFile>) -> Option<String> {
    if notes.is_empty() || notes.len() > MAX_NOTE_FILES {
        return None;
    }

    let mut total_bytes = 0usize;
    for note in &notes {
        if note.content.len() > MAX_NOTE_BYTES {
            return None;
        }
        total_bytes = total_bytes.saturating_add(note.content.len());
        if total_bytes > MAX_NOTE_TOTAL_BYTES {
            return None;
        }
    }

    tauri::async_runtime::spawn_blocking(move || {
        let initial = format!("{}/", get_home_dir());
        let filename_arg = format!("--filename={}", initial);

        let target = run_picker_command(
            &[
                "--file-selection",
                "--directory",
                "--title=Select Notes Export Folder",
                &filename_arg,
            ],
            &[
                "--getexistingdirectory",
                &initial,
                "--title",
                "Select Notes Export Folder",
            ],
        )?;

        let target_path = PathBuf::from(&target);
        if !target_path.is_dir() {
            return None;
        }

        let export_dir = target_path.join("Switch Notes");
        fs::create_dir_all(&export_dir).ok()?;
        let mut used_names: Vec<String> = Vec::new();
        let mut written = 0usize;

        for note in notes {
            let base = Path::new(&note.filename)
                .file_name()
                .and_then(|name| name.to_str())
                .unwrap_or("Untitled note.md");
            let safe = security::sanitize_filename_component(base);
            let safe = safe.trim_end_matches(".md").trim();
            let stem = if safe.is_empty() { "Untitled note" } else { safe };

            let mut candidate = format!("{}.md", stem);
            let mut suffix = 2usize;
            while used_names
                .iter()
                .any(|name| name.eq_ignore_ascii_case(&candidate))
                || export_dir.join(&candidate).exists()
            {
                candidate = format!("{} ({}).md", stem, suffix);
                suffix += 1;
                if suffix > 10_000 {
                    break;
                }
            }

            let path = export_dir.join(&candidate);
            if !path.starts_with(&export_dir) {
                continue;
            }
            if fs::write(&path, note.content.as_bytes()).is_ok() {
                used_names.push(candidate);
                written += 1;
            }
        }

        if written == 0 {
            None
        } else {
            Some(export_dir.to_string_lossy().to_string())
        }
    })
    .await
    .ok()?
}

fn collect_markdown_files(
    dir: &Path,
    depth: usize,
    out: &mut Vec<ImportedNoteFile>,
    total_bytes: &mut usize,
) {
    if depth > 4 || out.len() >= MAX_NOTE_FILES || *total_bytes >= MAX_NOTE_TOTAL_BYTES {
        return;
    }

    let entries = match fs::read_dir(dir) {
        Ok(entries) => entries,
        Err(_) => return,
    };

    for entry in entries.flatten() {
        if out.len() >= MAX_NOTE_FILES || *total_bytes >= MAX_NOTE_TOTAL_BYTES {
            return;
        }

        let path = entry.path();
        let metadata = match fs::symlink_metadata(&path) {
            Ok(metadata) => metadata,
            Err(_) => continue,
        };
        if metadata.file_type().is_symlink() {
            continue;
        }

        let name = path
            .file_name()
            .and_then(|name| name.to_str())
            .unwrap_or("")
            .to_string();

        if metadata.is_dir() {
            if name.starts_with('.') || name == "node_modules" {
                continue;
            }
            collect_markdown_files(&path, depth + 1, out, total_bytes);
            continue;
        }

        if !metadata.is_file() || name.starts_with('.') {
            continue;
        }

        let extension = path
            .extension()
            .and_then(|extension| extension.to_str())
            .unwrap_or("")
            .to_ascii_lowercase();
        if !matches!(extension.as_str(), "md" | "markdown" | "txt") {
            continue;
        }
        if metadata.len() > MAX_NOTE_BYTES as u64 {
            continue;
        }
        if *total_bytes + metadata.len() as usize > MAX_NOTE_TOTAL_BYTES {
            return;
        }

        let content = match fs::read_to_string(&path) {
            Ok(content) => content,
            Err(_) => continue,
        };
        *total_bytes = (*total_bytes).saturating_add(content.len());

        let modified = metadata
            .modified()
            .ok()
            .and_then(|time| time.duration_since(std::time::UNIX_EPOCH).ok())
            .map(|duration| duration.as_millis() as u64)
            .unwrap_or(0);

        out.push(ImportedNoteFile {
            name,
            content,
            modified,
        });
    }
}

/// Reads Markdown files from a user-selected folder (bounded depth, count,
/// and size). Hidden folders such as `.obsidian` are skipped.
#[tauri::command]
async fn import_notes_folder() -> Option<Vec<ImportedNoteFile>> {
    tauri::async_runtime::spawn_blocking(move || {
        let initial = format!("{}/", get_home_dir());
        let filename_arg = format!("--filename={}", initial);

        let target = run_picker_command(
            &[
                "--file-selection",
                "--directory",
                "--title=Select Notes Folder to Import",
                &filename_arg,
            ],
            &[
                "--getexistingdirectory",
                &initial,
                "--title",
                "Select Notes Folder to Import",
            ],
        )?;

        let root = PathBuf::from(&target);
        if !root.is_dir() {
            return None;
        }

        let mut notes: Vec<ImportedNoteFile> = Vec::new();
        let mut total_bytes = 0usize;
        collect_markdown_files(&root, 0, &mut notes, &mut total_bytes);
        if notes.is_empty() {
            None
        } else {
            Some(notes)
        }
    })
    .await
    .ok()?
}

#[tauri::command]
fn set_window_title(window: tauri::Window, title: String) {
    let _ = window.set_title(&title);
}

#[tauri::command]
fn send_desktop_notification(title: String, body: String) -> bool {
    #[cfg(target_os = "linux")]
    {
        if Command::new("notify-send")
            .args(["--app-name=Switch", "--", &title, &body])
            .spawn()
            .is_ok()
        {
            return true;
        }
    }

    #[cfg(target_os = "macos")]
    {
        // Pass user text as script arguments instead of interpolating it into
        // AppleScript source, which would allow quote/backslash injection.
        if Command::new("osascript")
            .args([
                "-e",
                "on run argv",
                "-e",
                "display notification (item 2 of argv) with title (item 1 of argv)",
                "-e",
                "end run",
                "--",
                &title,
                &body,
            ])
            .spawn()
            .is_ok()
        {
            return true;
        }
    }

    false
}

#[tauri::command]
fn get_user_profile() -> Option<serde_json::Value> {
    let (new_dir, legacy_dir) = get_user_data_dirs();
    let new_file = new_dir.join("user_profile.json");
    let legacy_file = legacy_dir.join("user_profile.json");

    let file_to_read = if new_file.exists() {
        Some(new_file)
    } else if legacy_file.exists() {
        Some(legacy_file)
    } else {
        None
    };

    file_to_read.and_then(|path| read_json_limited(&path))
}

#[tauri::command]
fn save_user_profile(profile: serde_json::Value) -> bool {
    let content = match serde_json::to_string_pretty(&profile) {
        Ok(c) if c.len() as u64 <= security::MAX_STATE_BYTES => c,
        _ => return false,
    };

    let (new_dir, legacy_dir) = get_user_data_dirs();
    let _ = fs::create_dir_all(&new_dir);
    let new_file = new_dir.join("user_profile.json");

    let saved = fs::write(&new_file, &content).is_ok();
    if legacy_dir.exists() {
        let legacy_file = legacy_dir.join("user_profile.json");
        let _ = fs::write(&legacy_file, &content);
    }
    saved
}

#[tauri::command]
fn get_study_data() -> Option<serde_json::Value> {
    let (new_dir, legacy_dir) = get_user_data_dirs();
    let new_file = new_dir.join("study_data.json");
    let legacy_file = legacy_dir.join("study_data.json");

    let file_to_read = if new_file.exists() {
        Some(new_file)
    } else if legacy_file.exists() {
        Some(legacy_file)
    } else {
        None
    };

    file_to_read.and_then(|path| read_json_limited(&path))
}

#[tauri::command]
fn save_study_data(data: serde_json::Value) -> bool {
    let content = match serde_json::to_string_pretty(&data) {
        Ok(c) if c.len() as u64 <= security::MAX_STATE_BYTES => c,
        _ => return false,
    };

    let (new_dir, legacy_dir) = get_user_data_dirs();
    let _ = fs::create_dir_all(&new_dir);
    let new_file = new_dir.join("study_data.json");

    let saved = fs::write(&new_file, &content).is_ok();
    if legacy_dir.exists() {
        let legacy_file = legacy_dir.join("study_data.json");
        let _ = fs::write(&legacy_file, &content);
    }
    saved
}

#[tauri::command]
async fn save_remix_file(
    filename: String,
    buffer: Vec<u8>,
    folder_path: Option<String>,
) -> SaveRemixResponse {
    tauri::async_runtime::spawn_blocking(move || {
        if buffer.is_empty() || buffer.len() as u64 > security::MAX_DOWNLOAD_BYTES {
            return SaveRemixResponse {
                success: false,
                file_path: None,
                filename: None,
                error: Some("Remix file is empty or too large (max 100 MB)".to_string()),
            };
        }

        let target_folder = match folder_path {
            Some(f) if !f.trim().is_empty() => f,
            _ => get_default_songs_dir(),
        };

        let target_path = match security::resolve_write_dir(&target_folder) {
            Ok(path) => path,
            Err(message) => {
                return SaveRemixResponse {
                    success: false,
                    file_path: None,
                    filename: None,
                    error: Some(message),
                }
            }
        };

        let safe_name = sanitize_audio_filename(&filename);
        let file_full_path = security::unique_download_path(&target_path, &safe_name);
        let final_filename = file_full_path
            .file_name()
            .and_then(|name| name.to_str())
            .unwrap_or(&safe_name)
            .to_string();

        match fs::write(&file_full_path, buffer) {
            Ok(_) => SaveRemixResponse {
                success: true,
                file_path: Some(file_full_path.to_string_lossy().to_string()),
                filename: Some(final_filename),
                error: None,
            },
            Err(e) => SaveRemixResponse {
                success: false,
                file_path: None,
                filename: None,
                error: Some(format!("Failed to write remix file: {}", e)),
            },
        }
    })
    .await
    .unwrap_or(SaveRemixResponse {
        success: false,
        file_path: None,
        filename: None,
        error: Some("Background task panicked".to_string()),
    })
}

#[tauri::command]
async fn download_internet_song(
    url: String,
    title: String,
    artist: String,
    folder_path: Option<String>,
) -> DownloadResponse {
    let parsed_url = match security::validate_https_url(
        &url,
        security::DOWNLOAD_HOSTS,
        "download",
    ) {
        Ok(url) => url,
        Err(message) => {
            return DownloadResponse {
                success: false,
                filename: None,
                path: None,
                error: Some(message),
            }
        }
    };

    let safe_title = security::sanitize_filename_component(&security::sanitize_display_text(
        &title, 200,
    ));
    let safe_artist = security::sanitize_filename_component(&security::sanitize_display_text(
        &artist, 200,
    ));
    let safe_title = if safe_title.is_empty() {
        "Track".to_string()
    } else {
        safe_title
    };
    let safe_artist = if safe_artist.is_empty() {
        "Unknown Artist".to_string()
    } else {
        safe_artist
    };

    let path_lower = parsed_url.path().to_ascii_lowercase();
    let ext = if path_lower.ends_with(".m4a") {
        "m4a"
    } else if path_lower.ends_with(".ogg") {
        "ogg"
    } else if path_lower.ends_with(".flac") {
        "flac"
    } else if path_lower.ends_with(".wav") {
        "wav"
    } else if path_lower.ends_with(".aac") {
        "aac"
    } else {
        "mp3"
    };

    tauri::async_runtime::spawn_blocking(move || {
        let requested_folder = match folder_path {
            Some(f) if !f.trim().is_empty() => f,
            _ => get_default_songs_dir(),
        };

        let target_dir = match security::resolve_write_dir(&requested_folder) {
            Ok(path) => path,
            Err(message) => {
                return DownloadResponse {
                    success: false,
                    filename: None,
                    path: None,
                    error: Some(message),
                }
            }
        };

        let filename = format!("{} - {}.{}", safe_artist, safe_title, ext);
        let full_path = security::unique_download_path(&target_dir, &filename);
        let full_path_string = full_path.to_string_lossy().to_string();
        let part_filename = format!(
            "{}.part",
            full_path
                .file_name()
                .and_then(|name| name.to_str())
                .unwrap_or("track")
        );
        let part_path = target_dir.join(part_filename);
        let part_path_string = part_path.to_string_lossy().to_string();
        let max_bytes = security::MAX_DOWNLOAD_BYTES.to_string();

        let output = Command::new("curl")
            .args([
                "-L",
                "--fail",
                "-sS",
                "--proto",
                "=https",
                "--proto-redir",
                "=https",
                "--max-redirs",
                "4",
                "--connect-timeout",
                "10",
                "--max-time",
                "180",
                "--max-filesize",
                &max_bytes,
                "-o",
                &part_path_string,
                "--write-out",
                "%{url_effective}",
                "--",
                parsed_url.as_str(),
            ])
            .output();

        match output {
            Ok(out) if out.status.success() => {
                // Redirects are followed by curl, so verify the final URL is
                // still on an allowlisted host before accepting the file.
                let effective_url = String::from_utf8_lossy(&out.stdout).trim().to_string();
                let redirect_allowed = security::validate_https_url(
                    &effective_url,
                    security::DOWNLOAD_HOSTS,
                    "download",
                )
                .is_ok();
                let valid_size = fs::metadata(&part_path)
                    .map(|meta| meta.len() > 0 && meta.len() <= security::MAX_DOWNLOAD_BYTES)
                    .unwrap_or(false);
                let valid_content =
                    redirect_allowed && valid_size && security::has_audio_magic(&part_path);

                if valid_content && fs::rename(&part_path, &full_path).is_ok() {
                    DownloadResponse {
                        success: true,
                        filename: full_path
                            .file_name()
                            .and_then(|name| name.to_str())
                            .map(|name| name.to_string()),
                        path: Some(full_path_string),
                        error: None,
                    }
                } else {
                    let _ = fs::remove_file(&part_path);
                    DownloadResponse {
                        success: false,
                        filename: None,
                        path: None,
                        error: Some(
                            "Downloaded file was empty, too large, or not a supported audio file"
                                .to_string(),
                        ),
                    }
                }
            }
            Ok(out) => {
                let _ = fs::remove_file(&part_path);
                let stderr = String::from_utf8_lossy(&out.stderr);
                let detail = security::sanitize_display_text(stderr.trim(), 300);
                DownloadResponse {
                    success: false,
                    filename: None,
                    path: None,
                    error: Some(if detail.is_empty() {
                        "Download failed".to_string()
                    } else {
                        detail
                    }),
                }
            }
            Err(e) => {
                let _ = fs::remove_file(&part_path);
                DownloadResponse {
                    success: false,
                    filename: None,
                    path: None,
                    error: Some(format!("Download execution failed: {}", e)),
                }
            }
        }
    })
    .await
    .unwrap_or(DownloadResponse {
        success: false,
        filename: None,
        path: None,
        error: Some("Download task failed".to_string()),
    })
}

#[derive(serde::Serialize, serde::Deserialize, Clone, Debug)]
pub struct YoutubeVideo {
    pub id: String,
    pub title: String,
    pub channel: String,
    #[serde(rename = "durationSec")]
    pub duration_sec: u64,
    #[serde(rename = "thumbnailUrl")]
    pub thumbnail_url: Option<String>,
    pub url: String,
    #[serde(rename = "viewCount")]
    pub view_count: Option<u64>,
}

fn ytdlp_not_found_message() -> String {
    "yt-dlp is not installed. Install yt-dlp to search and download YouTube audio.".to_string()
}

/// Search YouTube via yt-dlp's `ytsearch` extractor. Uses `--flat-playlist` so
/// there is no per-video format extraction (which keeps the search fast).
#[tauri::command]
async fn search_youtube(
    query: String,
    limit: Option<u32>,
) -> Result<Vec<YoutubeVideo>, String> {
    let trimmed = query.trim().to_string();
    if trimmed.is_empty() {
        return Ok(Vec::new());
    }
    let max_results = limit.unwrap_or(12).clamp(1, 25);

    tauri::async_runtime::spawn_blocking(move || {
        let target = format!("ytsearch{}:{}", max_results, trimmed);
        let output = ytdlp_command()
            .args([
                "--flat-playlist",
                "--dump-json",
                "--no-warnings",
                "--ignore-errors",
                "--socket-timeout",
                "8",
                "--retries",
                "1",
                &target,
            ])
            .output();

        let output = match output {
            Ok(out) => out,
            Err(err) if err.kind() == std::io::ErrorKind::NotFound => {
                return Err(ytdlp_not_found_message());
            }
            Err(err) => return Err(format!("Failed to start yt-dlp: {}", err)),
        };

        let stdout = String::from_utf8_lossy(&output.stdout);
        let mut videos: Vec<YoutubeVideo> = Vec::new();

        for line in stdout.lines() {
            let line = line.trim();
            if line.is_empty() {
                continue;
            }
            let value: serde_json::Value = match serde_json::from_str(line) {
                Ok(v) => v,
                Err(_) => continue,
            };

            let id = value
                .get("id")
                .and_then(|v| v.as_str())
                .unwrap_or("")
                .to_string();
            if id.is_empty() {
                continue;
            }

            let title = value
                .get("title")
                .and_then(|v| v.as_str())
                .unwrap_or("Untitled video")
                .to_string();
            let channel = value
                .get("channel")
                .or_else(|| value.get("uploader"))
                .and_then(|v| v.as_str())
                .unwrap_or("YouTube")
                .to_string();
            let duration_sec = value
                .get("duration")
                .and_then(|v| v.as_f64())
                .unwrap_or(0.0)
                .max(0.0) as u64;
            // Use the stable thumbnail host instead of the signed URLs that
            // yt-dlp returns, so cached results keep working over time.
            let thumbnail_url = Some(format!("https://i.ytimg.com/vi/{}/hqdefault.jpg", id));
            let url = value
                .get("url")
                .and_then(|v| v.as_str())
                .map(|s| s.to_string())
                .unwrap_or_else(|| format!("https://www.youtube.com/watch?v={}", id));
            let view_count = value.get("view_count").and_then(|v| v.as_u64());

            videos.push(YoutubeVideo {
                id,
                title,
                channel,
                duration_sec,
                thumbnail_url,
                url,
                view_count,
            });
        }

        if videos.is_empty() && !output.status.success() {
            let stderr = String::from_utf8_lossy(&output.stderr).trim().to_string();
            return Err(if stderr.is_empty() {
                "YouTube search failed. Check your connection or update yt-dlp.".to_string()
            } else {
                stderr
            });
        }

        Ok(videos)
    })
    .await
    .map_err(|err| format!("YouTube search task failed: {}", err))?
}

/// Download a YouTube video's audio track as MP3 using yt-dlp.
#[tauri::command]
async fn download_youtube_audio(
    url: String,
    title: String,
    artist: String,
    folder_path: Option<String>,
) -> DownloadResponse {
    let target_url = match security::validate_youtube_url(&url) {
        Ok(url) => url.to_string(),
        Err(message) => {
            return DownloadResponse {
                success: false,
                filename: None,
                path: None,
                error: Some(message),
            }
        }
    };

    tauri::async_runtime::spawn_blocking(move || {
        let requested_folder = match folder_path {
            Some(f) if !f.trim().is_empty() => f,
            _ => get_default_songs_dir(),
        };
        let target_dir = match security::resolve_write_dir(&requested_folder) {
            Ok(path) => path,
            Err(message) => {
                return DownloadResponse {
                    success: false,
                    filename: None,
                    path: None,
                    error: Some(message),
                }
            }
        };

        let safe_title = security::sanitize_filename_component(&security::sanitize_display_text(
            &title, 200,
        ));
        let safe_artist = security::sanitize_filename_component(&security::sanitize_display_text(
            &artist, 200,
        ));
        let safe_title = if safe_title.is_empty() {
            "YouTube audio".to_string()
        } else {
            safe_title
        };
        let safe_artist = if safe_artist.is_empty() {
            "YouTube".to_string()
        } else {
            safe_artist
        };

        let output_template = format!(
            "{}/{} - {}.%(ext)s",
            target_dir.to_string_lossy().replace('%', "%%"),
            safe_artist,
            safe_title
        );
        let ffmpeg = has_ffmpeg();
        let mut args: Vec<String> = vec![
            "--no-playlist".to_string(),
            "--no-warnings".to_string(),
            "--ignore-errors".to_string(),
            "--socket-timeout".to_string(),
            "15".to_string(),
            "--retries".to_string(),
            "2".to_string(),
        ];

        if ffmpeg {
            args.extend([
                "--extract-audio".to_string(),
                "--audio-format".to_string(),
                "mp3".to_string(),
                "--audio-quality".to_string(),
                "0".to_string(),
            ]);
            push_ffmpeg_location(&mut args);
        } else {
            // Without ffmpeg we cannot convert, but the best audio stream
            // (usually M4A/WebM) is directly playable by the app.
            args.extend([
                "-f".to_string(),
                "bestaudio[ext=m4a]/bestaudio".to_string(),
            ]);
        }

        args.extend([
            "-o".to_string(),
            output_template.clone(),
            "--print".to_string(),
            "after_move:filepath".to_string(),
            target_url.clone(),
        ]);

        let output = ytdlp_command().args(&args).output();

        match output {
            Ok(out) if out.status.success() => {
                let printed = String::from_utf8_lossy(&out.stdout)
                    .lines()
                    .map(str::trim)
                    .filter(|line| !line.is_empty())
                    .last()
                    .map(|line| line.to_string());

                let prefix = format!("{} - {}.", safe_artist, safe_title);
                let actual = printed
                    .filter(|path| Path::new(path).is_file())
                    .or_else(|| {
                        find_newest_matching_file(&target_dir.to_string_lossy(), &prefix)
                    });

                match actual {
                    Some(path) => match validate_downloaded_media(&path, &target_dir) {
                        Ok(valid_path) => DownloadResponse {
                            success: true,
                            filename: Path::new(&valid_path)
                                .file_name()
                                .and_then(|name| name.to_str())
                                .map(|name| name.to_string()),
                            path: Some(valid_path),
                            error: None,
                        },
                        Err(message) => DownloadResponse {
                            success: false,
                            filename: None,
                            path: None,
                            error: Some(message),
                        },
                    },
                    None => DownloadResponse {
                        success: false,
                        filename: None,
                        path: None,
                        error: Some(
                            "Download finished but the output audio file was not found".to_string(),
                        ),
                    },
                }
            }
            Ok(out) => {
                let stderr = String::from_utf8_lossy(&out.stderr).trim().to_string();
                DownloadResponse {
                    success: false,
                    filename: None,
                    path: None,
                    error: Some(if stderr.is_empty() {
                        "YouTube download failed. Update yt-dlp and try again.".to_string()
                    } else {
                        stderr
                    }),
                }
            }
            Err(err) if err.kind() == std::io::ErrorKind::NotFound => DownloadResponse {
                success: false,
                filename: None,
                path: None,
                error: Some(ytdlp_not_found_message()),
            },
            Err(err) => DownloadResponse {
                success: false,
                filename: None,
                path: None,
                error: Some(format!("Download execution failed: {}", err)),
            },
        }
    })
    .await
    .unwrap_or(DownloadResponse {
        success: false,
        filename: None,
        path: None,
        error: Some("YouTube download task failed".to_string()),
    })
}

#[derive(serde::Serialize, serde::Deserialize, Clone, Debug)]
pub struct YoutubeStream {
    pub url: String,
    #[serde(rename = "audioUrl")]
    pub audio_url: Option<String>,
    #[serde(rename = "formatId")]
    pub format_id: String,
    pub kind: String,
}

/// Resolve direct YouTube stream URLs for in-app playback.
/// `mode` is `"audio"` (default) or `"video"`. For video mode YouTube usually
/// serves video and audio separately, so a second `audioUrl` is returned and
/// the frontend plays them in sync.
#[tauri::command]
async fn resolve_youtube_stream(
    url: String,
    mode: Option<String>,
) -> Result<YoutubeStream, String> {
    let target_url = url.trim().to_string();
    if !is_valid_youtube_url(&target_url) {
        return Err("Invalid YouTube URL".to_string());
    }

    let kind = mode.unwrap_or_else(|| "audio".to_string());
    let selector = if kind == "video" {
        // Prefer H.264/AAC (MP4) so the in-app webview can decode it without
        // extra codecs. Fall back to whatever YouTube offers.
        "best[height<=720][ext=mp4]/bestvideo[height<=720][ext=mp4][vcodec^=avc1]+bestaudio[ext=m4a]/bestvideo[height<=720]+bestaudio/best"
            .to_string()
    } else {
        "bestaudio[ext=m4a]/bestaudio/best".to_string()
    };

    tauri::async_runtime::spawn_blocking(move || {
        let output = ytdlp_command()
            .args([
                "--no-playlist",
                "--no-warnings",
                "--ignore-errors",
                "--socket-timeout",
                "10",
                "--retries",
                "1",
                "-g",
                "-f",
                &selector,
                &target_url,
            ])
            .output();

        let output = match output {
            Ok(out) => out,
            Err(err) if err.kind() == std::io::ErrorKind::NotFound => {
                return Err(ytdlp_not_found_message());
            }
            Err(err) => return Err(format!("Failed to start yt-dlp: {}", err)),
        };

        if !output.status.success() {
            let stderr = String::from_utf8_lossy(&output.stderr).trim().to_string();
            return Err(if stderr.is_empty() {
                "Could not resolve the YouTube stream. Update yt-dlp and try again.".to_string()
            } else {
                stderr
            });
        }

        let stdout = String::from_utf8_lossy(&output.stdout);
        let urls: Vec<&str> = stdout
            .lines()
            .map(str::trim)
            .filter(|line| line.starts_with("https://"))
            .collect();

        if urls.is_empty() {
            return Err("YouTube did not return a playable stream URL".to_string());
        }

        if kind == "video" && urls.len() > 1 {
            // Separate video/audio streams (most common for modern YouTube).
            Ok(YoutubeStream {
                url: urls[0].to_string(),
                audio_url: Some(urls[1].to_string()),
                format_id: String::new(),
                kind,
            })
        } else {
            Ok(YoutubeStream {
                url: urls[0].to_string(),
                audio_url: None,
                format_id: String::new(),
                kind,
            })
        }
    })
    .await
    .map_err(|err| format!("YouTube stream task failed: {}", err))?
}

/// Download a YouTube video as MP4 at (up to) the requested resolution.
#[tauri::command]
async fn download_youtube_video(
    url: String,
    title: String,
    artist: String,
    folder_path: Option<String>,
    max_height: Option<u32>,
) -> DownloadResponse {
    let target_url = match security::validate_youtube_url(&url) {
        Ok(url) => url.to_string(),
        Err(message) => {
            return DownloadResponse {
                success: false,
                filename: None,
                path: None,
                error: Some(message),
            }
        }
    };

    if !has_ffmpeg() {
        return DownloadResponse {
            success: false,
            filename: None,
            path: None,
            error: Some(
                "Video downloads with audio require ffmpeg. Choose Audio only, or install ffmpeg."
                    .to_string(),
            ),
        };
    }

    tauri::async_runtime::spawn_blocking(move || {
        let requested_folder = match folder_path {
            Some(f) if !f.trim().is_empty() => f,
            _ => get_default_songs_dir(),
        };
        let target_dir = match security::resolve_write_dir(&requested_folder) {
            Ok(path) => path,
            Err(message) => {
                return DownloadResponse {
                    success: false,
                    filename: None,
                    path: None,
                    error: Some(message),
                }
            }
        };

        let safe_title = security::sanitize_filename_component(&security::sanitize_display_text(
            &title, 200,
        ));
        let safe_artist = security::sanitize_filename_component(&security::sanitize_display_text(
            &artist, 200,
        ));
        let safe_title = if safe_title.is_empty() {
            "YouTube video".to_string()
        } else {
            safe_title
        };
        let safe_artist = if safe_artist.is_empty() {
            "YouTube".to_string()
        } else {
            safe_artist
        };

        let height = max_height.map(|value| value.clamp(144, 4320));
        let selector = match height {
            Some(h) => format!("bestvideo[height<={}]+bestaudio/best[height<={}]", h, h),
            None => "bestvideo+bestaudio/best".to_string(),
        };
        let label = height
            .map(|h| format!("{}p", h))
            .unwrap_or_else(|| "best".to_string());
        let output_template = format!(
            "{}/{} - {} [{}].%(ext)s",
            target_dir.to_string_lossy().replace('%', "%%"),
            safe_artist,
            safe_title,
            label
        );

        let mut args: Vec<String> = vec![
            "--no-playlist".to_string(),
            "--no-warnings".to_string(),
            "--ignore-errors".to_string(),
            "--socket-timeout".to_string(),
            "20".to_string(),
            "--retries".to_string(),
            "2".to_string(),
            "-f".to_string(),
            selector,
            "--merge-output-format".to_string(),
            "mp4".to_string(),
            "-o".to_string(),
            output_template.clone(),
            "--print".to_string(),
            "after_move:filepath".to_string(),
            target_url.clone(),
        ];
        push_ffmpeg_location(&mut args);

        let output = ytdlp_command().args(&args).output();

        match output {
            Ok(out) if out.status.success() => {
                let printed = String::from_utf8_lossy(&out.stdout)
                    .lines()
                    .map(str::trim)
                    .filter(|line| !line.is_empty())
                    .last()
                    .map(|line| line.to_string());
                let prefix = format!("{} - {} [{}].", safe_artist, safe_title, label);
                let actual = printed
                    .filter(|path| Path::new(path).is_file())
                    .or_else(|| {
                        find_newest_matching_file(&target_dir.to_string_lossy(), &prefix)
                    });

                match actual {
                    Some(path) => match validate_downloaded_media(&path, &target_dir) {
                        Ok(valid_path) => DownloadResponse {
                            success: true,
                            filename: Path::new(&valid_path)
                                .file_name()
                                .and_then(|name| name.to_str())
                                .map(|name| name.to_string()),
                            path: Some(valid_path),
                            error: None,
                        },
                        Err(message) => DownloadResponse {
                            success: false,
                            filename: None,
                            path: None,
                            error: Some(message),
                        },
                    },
                    None => DownloadResponse {
                        success: false,
                        filename: None,
                        path: None,
                        error: Some(
                            "Download finished but the video output file was not found".to_string(),
                        ),
                    },
                }
            }
            Ok(out) => {
                let stderr = String::from_utf8_lossy(&out.stderr).trim().to_string();
                DownloadResponse {
                    success: false,
                    filename: None,
                    path: None,
                    error: Some(if stderr.is_empty() {
                        "YouTube video download failed. Update yt-dlp and try again.".to_string()
                    } else {
                        stderr
                    }),
                }
            }
            Err(err) if err.kind() == std::io::ErrorKind::NotFound => DownloadResponse {
                success: false,
                filename: None,
                path: None,
                error: Some(ytdlp_not_found_message()),
            },
            Err(err) => DownloadResponse {
                success: false,
                filename: None,
                path: None,
                error: Some(format!("Download execution failed: {}", err)),
            },
        }
    })
    .await
    .unwrap_or(DownloadResponse {
        success: false,
        filename: None,
        path: None,
        error: Some("YouTube video download task failed".to_string()),
    })
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let media_port = start_media_http_server();

    let builder = tauri::Builder::default()
        .setup(move |app| {
            app.manage(MediaServerState { port: media_port });
            #[cfg(not(any(target_os = "android", target_os = "ios")))]
            {
                app.manage(ai_webviews::AiPaneManager::default());
                #[cfg(target_os = "linux")]
                if let Err(err) = ai_webviews::setup_pane_layer(app.handle()) {
                    eprintln!("[ai] could not prepare embedded pane layer: {err}");
                }
                app.manage(sync_server::SyncServerManager::init(Some(app.handle().clone())));
            }
            Ok(())
        })
        // Keep legacy media:// handler as fallback for any persisted URLs
        .register_asynchronous_uri_scheme_protocol("media", |_ctx, req, resp| {
            let uri_str = req.uri().to_string();
            let mut raw_path = uri_str.strip_prefix("media://").unwrap_or(&uri_str);
            if raw_path.starts_with("localhost/") {
                raw_path = &raw_path["localhost".len()..];
            }
            let decoded_path = url_decode(raw_path);
            let path_obj = Path::new(&decoded_path);

            if !security::is_allowed_media_file(path_obj) {
                resp.respond(
                    Response::builder()
                        .status(StatusCode::FORBIDDEN)
                        .header("Access-Control-Allow-Origin", "*")
                        .body(b"Media path is not allowed".to_vec())
                        .unwrap(),
                );
                return;
            }

            let meta = match fs::metadata(path_obj) {
                Ok(m) => m,
                Err(_) => {
                    resp.respond(
                        Response::builder()
                            .status(StatusCode::INTERNAL_SERVER_ERROR)
                            .header("Access-Control-Allow-Origin", "*")
                            .body(b"Error reading metadata".to_vec())
                            .unwrap(),
                    );
                    return;
                }
            };

            let total_len = meta.len();
            let ext = path_obj
                .extension()
                .and_then(|e| e.to_str())
                .unwrap_or("")
                .to_lowercase();
            let mime = get_mime_type(&ext);

            let range_header = req.headers().get("range").and_then(|v| v.to_str().ok());
            if let Some(range_val) = range_header {
                if range_val.starts_with("bytes=") {
                    let range_spec = &range_val["bytes=".len()..];
                    let mut parts = range_spec.split('-');
                    let start: u64 = parts.next().and_then(|s| s.parse().ok()).unwrap_or(0);
                    let max_chunk: u64 = 2 * 1024 * 1024;
                    let req_end: u64 = parts
                        .next()
                        .and_then(|s| s.parse().ok())
                        .unwrap_or_else(|| (start + max_chunk - 1).min(total_len.saturating_sub(1)));
                    let end = req_end.min(total_len.saturating_sub(1));

                    if start <= end && total_len > 0 {
                        let chunk_size = (end - start + 1) as usize;
                        if let Ok(mut file) = fs::File::open(path_obj) {
                            if file.seek(SeekFrom::Start(start)).is_ok() {
                                let mut buffer = vec![0u8; chunk_size];
                                if file.read_exact(&mut buffer).is_ok() {
                                    let response = Response::builder()
                                        .status(StatusCode::PARTIAL_CONTENT)
                                        .header("Content-Type", mime)
                                        .header(
                                            "Content-Range",
                                            format!("bytes {}-{}/{}", start, end, total_len),
                                        )
                                        .header("Content-Length", chunk_size.to_string())
                                        .header("Accept-Ranges", "bytes")
                                        .header("Access-Control-Allow-Origin", "*")
                                        .header(
                                            "Access-Control-Allow-Methods",
                                            "GET, HEAD, OPTIONS",
                                        )
                                        .header("Access-Control-Allow-Headers", "*")
                                        .body(buffer)
                                        .unwrap();
                                    resp.respond(response);
                                    return;
                                }
                            }
                        }
                    }
                }
            }

            match fs::read(path_obj) {
                Ok(bytes) => {
                    let response = Response::builder()
                        .status(StatusCode::OK)
                        .header("Content-Type", mime)
                        .header("Content-Length", bytes.len().to_string())
                        .header("Accept-Ranges", "bytes")
                        .header("Access-Control-Allow-Origin", "*")
                        .header("Access-Control-Allow-Methods", "GET, HEAD, OPTIONS")
                        .header("Access-Control-Allow-Headers", "*")
                        .body(bytes)
                        .unwrap();
                    resp.respond(response);
                }
                Err(err) => {
                    resp.respond(
                        Response::builder()
                            .status(StatusCode::INTERNAL_SERVER_ERROR)
                            .header("Access-Control-Allow-Origin", "*")
                            .body(format!("Failed to read file: {}", err).into_bytes())
                            .unwrap(),
                    );
                }
            }
        });

    #[cfg(not(any(target_os = "android", target_os = "ios")))]
    let builder = builder.invoke_handler(tauri::generate_handler![
        get_media_server_port,
        resolve_media_url,
        prepare_audio_for_playback,
        probe_video_stream,
        get_songs,
        get_default_folder,
        select_folder,
        open_in_folder,
        select_video,
        list_local_videos,
        get_local_lyrics,
        lyrics::fetch_lyrics,
        lyrics::search_lyrics,
        hollow::get_hollow_reply,
        hollow::set_hollow_lock,
        hollow::is_hollow_locked,
        select_lyrics_file,
        save_text_file,
        export_notes_folder,
        import_notes_folder,
        set_window_title,
        send_desktop_notification,
        get_user_profile,
        save_user_profile,
        get_study_data,
        save_study_data,
        save_remix_file,
        download_internet_song,
        search_youtube,
        resolve_youtube_stream,
        download_youtube_audio,
        download_youtube_video,
        ai_webviews::ai_pane_sync,
        ai_webviews::ai_pane_reload,
        ai_webviews::ai_pane_clear_session,
        ai_webviews::ai_pane_fill_prompt,
        sync_server::get_sync_server_status,
        sync_server::configure_sync_server,
        sync_server::regenerate_pair_code,
        sync_server::select_sync_data_dir,
        sync_server::sync_desktop_with_vault
    ]);

    #[cfg(any(target_os = "android", target_os = "ios"))]
    let builder = builder.invoke_handler(tauri::generate_handler![
        get_media_server_port,
        resolve_media_url,
        get_user_profile,
        save_user_profile,
        get_study_data,
        save_study_data
    ]);

    builder
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}

#[cfg(test)]
mod note_import_tests {
    use super::*;
    use std::fs;
    use std::path::PathBuf;

    fn temp_root(label: &str) -> PathBuf {
        let stamp = std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .map(|duration| duration.as_nanos())
            .unwrap_or(0);
        let root = std::env::temp_dir().join(format!(
            "switch-notes-test-{}-{}-{}",
            label,
            std::process::id(),
            stamp
        ));
        fs::create_dir_all(&root).unwrap();
        root
    }

    fn names(out: &[ImportedNoteFile]) -> Vec<String> {
        let mut names: Vec<String> = out.iter().map(|note| note.name.clone()).collect();
        names.sort();
        names
    }

    #[test]
    fn collects_supported_files_and_skips_hidden_and_unknown() {
        let root = temp_root("collect");
        fs::write(root.join("Alpha.md"), "# Alpha").unwrap();
        fs::write(root.join("Beta.markdown"), "Beta").unwrap();
        fs::write(root.join("Notes.txt"), "Notes").unwrap();
        fs::write(root.join("image.png"), "png").unwrap();
        fs::write(root.join(".hidden.md"), "hidden").unwrap();
        let hidden_dir = root.join(".obsidian");
        fs::create_dir_all(&hidden_dir).unwrap();
        fs::write(hidden_dir.join("workspace.md"), "hidden dir").unwrap();

        let mut out = Vec::new();
        let mut total = 0usize;
        collect_markdown_files(&root, 0, &mut out, &mut total);

        assert_eq!(names(&out), vec!["Alpha.md", "Beta.markdown", "Notes.txt"]);
        assert_eq!(total, "# Alpha".len() + "Beta".len() + "Notes".len());
        let _ = fs::remove_dir_all(&root);
    }

    #[test]
    fn skips_files_over_the_size_cap() {
        let root = temp_root("size");
        fs::write(root.join("Big.md"), vec![b'a'; MAX_NOTE_BYTES + 1]).unwrap();
        fs::write(root.join("Small.md"), "ok").unwrap();

        let mut out = Vec::new();
        let mut total = 0usize;
        collect_markdown_files(&root, 0, &mut out, &mut total);

        assert_eq!(names(&out), vec!["Small.md"]);
        let _ = fs::remove_dir_all(&root);
    }

    #[test]
    fn stops_beyond_depth_four() {
        let root = temp_root("depth");
        let deep_ok = root.join("a/b/c/d");
        fs::create_dir_all(&deep_ok).unwrap();
        fs::write(deep_ok.join("ok.md"), "ok").unwrap();
        let too_deep = deep_ok.join("e");
        fs::create_dir_all(&too_deep).unwrap();
        fs::write(too_deep.join("deep.md"), "deep").unwrap();

        let mut out = Vec::new();
        let mut total = 0usize;
        collect_markdown_files(&root, 0, &mut out, &mut total);

        assert_eq!(names(&out), vec!["ok.md"]);
        let _ = fs::remove_dir_all(&root);
    }

    #[cfg(unix)]
    #[test]
    fn skips_symlinked_files_and_directories() {
        let root = temp_root("symlink");
        let outside = temp_root("symlink-outside");
        fs::write(outside.join("Outside.md"), "outside").unwrap();
        std::os::unix::fs::symlink(outside.join("Outside.md"), root.join("Link.md")).unwrap();
        std::os::unix::fs::symlink(&outside, root.join("LinkedDir")).unwrap();

        let mut out = Vec::new();
        let mut total = 0usize;
        collect_markdown_files(&root, 0, &mut out, &mut total);

        assert!(out.is_empty());
        assert_eq!(total, 0);
        let _ = fs::remove_dir_all(&root);
        let _ = fs::remove_dir_all(&outside);
    }
}
