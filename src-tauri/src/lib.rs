use std::fs;
use std::io::{BufRead, BufReader, Read, Seek, SeekFrom, Write};
use std::net::{TcpListener, TcpStream};
use std::path::{Path, PathBuf};
use std::process::{Command, Stdio};
use tauri::http::{Response, StatusCode};
use tauri::Manager;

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

fn get_user_data_dirs() -> (PathBuf, PathBuf) {
    let home = get_home_dir();
    let new_dir = PathBuf::from(format!("{}/.config/swiitch-remasterd", home));
    let legacy_dir = PathBuf::from(format!("{}/.config/my-switch-app", home));
    (new_dir, legacy_dir)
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

fn url_encode_component(s: &str) -> String {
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

fn get_mime_type(ext: &str) -> &'static str {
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
    if !path_obj.exists() || !path_obj.is_file() {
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

fn handle_proxy_http_request(mut stream: TcpStream, params: &[(String, String)]) {
    let target_url = match get_query_param(params, "url") {
        Some(u) if u.starts_with("http://") || u.starts_with("https://") => u,
        _ => {
            send_http_error(&mut stream, 400, "Bad Request", "Invalid URL");
            return;
        }
    };

    let output = Command::new("curl")
        .args(["-sSL", "--fail", "--max-time", "25", &target_url])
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
                        if stream.write_all(headers.as_bytes()).is_ok()
                            && stream.write_all(&buf[..n]).is_ok()
                        {
                            while let Ok(read_n) = stdout.read(&mut buf) {
                                if read_n == 0 {
                                    break;
                                }
                                if stream.write_all(&buf[..read_n]).is_err() {
                                    break;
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
    let mut safe_name = filename
        .chars()
        .map(|c| {
            if "<>:\"/\\|?*".contains(c) {
                '_'
            } else {
                c
            }
        })
        .collect::<String>()
        .trim()
        .to_string();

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

    let target_path = Path::new(&target_folder);
    if let Err(e) = fs::create_dir_all(target_path) {
        let json = serde_json::to_string(&SaveRemixResponse {
            success: false,
            file_path: None,
            filename: None,
            error: Some(format!("Failed to create directory: {}", e)),
        })
        .unwrap_or_default();
        let resp = format!(
            "HTTP/1.1 500 Internal Server Error\r\nContent-Type: application/json\r\nAccess-Control-Allow-Origin: *\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{}",
            json.len(),
            json
        );
        let _ = stream.write_all(resp.as_bytes());
        return;
    }

    let safe_name = sanitize_audio_filename(&filename);
    let file_full_path = target_path.join(&safe_name);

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
            filename: Some(safe_name),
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
            }
        }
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
    let meta = fs::metadata(&path).ok()?;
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
    make_media_http_url(state.port, &clean)
}

#[tauri::command]
fn get_default_folder() -> String {
    get_default_songs_dir()
}

#[tauri::command]
fn get_songs(state: tauri::State<'_, MediaServerState>, folder_path: Option<String>) -> Vec<SongItem> {
    let target = match folder_path {
        Some(p) if !p.trim().is_empty() => p,
        _ => get_default_songs_dir(),
    };

    let dir_path = Path::new(&target);
    if !dir_path.exists() || !dir_path.is_dir() {
        return Vec::new();
    }

    let supported = ["mp3", "m4a", "wav", "ogg", "flac", "aac", "opus", "webm", "wma"];
    let mut songs = Vec::new();

    if let Ok(entries) = fs::read_dir(dir_path) {
        for entry in entries.flatten() {
            let path = entry.path();
            if path.is_file() {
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
                        let url = make_media_http_url(state.port, &full_path);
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

#[tauri::command]
fn list_local_videos(state: tauri::State<'_, MediaServerState>) -> Vec<VideoItem> {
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
                    if let Some(ext) = path.extension().and_then(|e| e.to_str()) {
                        if supported.contains(&ext.to_lowercase().as_str()) {
                            let name = path
                                .file_name()
                                .and_then(|n| n.to_str())
                                .unwrap_or("video")
                                .to_string();
                            let full_path = path.to_string_lossy().to_string();
                            let size = fs::metadata(&path).map(|m| format_file_size(m.len())).ok();
                            videos.push(VideoItem {
                                url: make_media_http_url(state.port, &full_path),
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
fn get_local_lyrics(audio_path: String) -> Option<LyricsItem> {
    let p = Path::new(&audio_path);
    if !p.exists() {
        return None;
    }

    let parent = p.parent().unwrap_or(Path::new(""));
    let stem = p.file_stem().and_then(|s| s.to_str()).unwrap_or("");

    let lrc_path = parent.join(format!("{}.lrc", stem));
    if lrc_path.exists() {
        if let Ok(text) = fs::read_to_string(&lrc_path) {
            return Some(LyricsItem {
                text,
                filename: format!("{}.lrc", stem),
                path: lrc_path.to_string_lossy().to_string(),
                is_lrc: true,
            });
        }
    }

    let txt_path = parent.join(format!("{}.txt", stem));
    if txt_path.exists() {
        if let Ok(text) = fs::read_to_string(&txt_path) {
            return Some(LyricsItem {
                text,
                filename: format!("{}.txt", stem),
                path: txt_path.to_string_lossy().to_string(),
                is_lrc: false,
            });
        }
    }

    None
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
    tauri::async_runtime::spawn_blocking(move || {
        let home = get_home_dir();
        let desktop = format!("{}/Desktop", home);
        let base_dir = if Path::new(&desktop).is_dir() {
            desktop
        } else {
            home
        };
        let initial = format!("{}/{}", base_dir, default_name);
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

#[tauri::command]
fn set_window_title(window: tauri::Window, title: String) {
    let _ = window.set_title(&title);
}

#[tauri::command]
fn send_desktop_notification(title: String, body: String) -> bool {
    #[cfg(target_os = "linux")]
    {
        if Command::new("notify-send")
            .args(["--app-name=Switch", &title, &body])
            .spawn()
            .is_ok()
        {
            return true;
        }
    }

    #[cfg(target_os = "macos")]
    {
        let escaped_title = title.replace('"', "\\\"");
        let escaped_body = body.replace('"', "\\\"");
        let script = format!("display notification \"{}\" with title \"{}\"", escaped_body, escaped_title);
        if Command::new("osascript")
            .args(["-e", &script])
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

    if let Some(path) = file_to_read {
        if let Ok(raw) = fs::read_to_string(path) {
            return serde_json::from_str(&raw).ok();
        }
    }
    None
}

#[tauri::command]
fn save_user_profile(profile: serde_json::Value) -> bool {
    let (new_dir, legacy_dir) = get_user_data_dirs();
    let _ = fs::create_dir_all(&new_dir);
    let new_file = new_dir.join("user_profile.json");

    let content = match serde_json::to_string_pretty(&profile) {
        Ok(c) => c,
        Err(_) => return false,
    };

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

    if let Some(path) = file_to_read {
        if let Ok(raw) = fs::read_to_string(path) {
            return serde_json::from_str(&raw).ok();
        }
    }
    None
}

#[tauri::command]
fn save_study_data(data: serde_json::Value) -> bool {
    let (new_dir, legacy_dir) = get_user_data_dirs();
    let _ = fs::create_dir_all(&new_dir);
    let new_file = new_dir.join("study_data.json");

    let content = match serde_json::to_string_pretty(&data) {
        Ok(c) => c,
        Err(_) => return false,
    };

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
        let target_folder = match folder_path {
            Some(f) if !f.trim().is_empty() => f,
            _ => get_default_songs_dir(),
        };

        let target_path = Path::new(&target_folder);
        if let Err(e) = fs::create_dir_all(target_path) {
            return SaveRemixResponse {
                success: false,
                file_path: None,
                filename: None,
                error: Some(format!("Failed to create directory: {}", e)),
            };
        }

        let safe_name = sanitize_audio_filename(&filename);
        let file_full_path = target_path.join(&safe_name);
        match fs::write(&file_full_path, buffer) {
            Ok(_) => SaveRemixResponse {
                success: true,
                file_path: Some(file_full_path.to_string_lossy().to_string()),
                filename: Some(safe_name),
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
    if url.trim().is_empty() {
        return DownloadResponse {
            success: false,
            filename: None,
            path: None,
            error: Some("No URL provided".to_string()),
        };
    }

    tauri::async_runtime::spawn_blocking(move || {
        let target_dir = match folder_path {
            Some(f) if !f.trim().is_empty() => f,
            _ => get_default_songs_dir(),
        };
        let _ = fs::create_dir_all(&target_dir);

        let safe_title = title.replace(['<', '>', ':', '"', '/', '\\', '|', '?', '*'], "_");
        let safe_artist = artist.replace(['<', '>', ':', '"', '/', '\\', '|', '?', '*'], "_");

        // Infer extension from URL when possible (iTunes previews are often .m4a!)
        let url_lower = url.to_lowercase();
        let ext = if url_lower.contains(".m4a") {
            "m4a"
        } else if url_lower.contains(".ogg") {
            "ogg"
        } else if url_lower.contains(".flac") {
            "flac"
        } else if url_lower.contains(".wav") {
            "wav"
        } else {
            "mp3"
        };

        let filename = format!("{} - {}.{}", safe_artist.trim(), safe_title.trim(), ext);
        let full_path = format!("{}/{}", target_dir, filename);

        let output = Command::new("curl")
            .args([
                "-L",
                "--fail",
                "-sS",
                "--max-time",
                "120",
                "-o",
                &full_path,
                &url,
            ])
            .output();

        match output {
            Ok(out) if out.status.success() => {
                let ok_len = fs::metadata(&full_path).map(|m| m.len() > 0).unwrap_or(false);
                if ok_len {
                    DownloadResponse {
                        success: true,
                        filename: Some(filename),
                        path: Some(full_path),
                        error: None,
                    }
                } else {
                    let _ = fs::remove_file(&full_path);
                    DownloadResponse {
                        success: false,
                        filename: None,
                        path: None,
                        error: Some("Downloaded file was empty".to_string()),
                    }
                }
            }
            Ok(out) => {
                let _ = fs::remove_file(&full_path);
                DownloadResponse {
                    success: false,
                    filename: None,
                    path: None,
                    error: Some(String::from_utf8_lossy(&out.stderr).trim().to_string()),
                }
            }
            Err(e) => DownloadResponse {
                success: false,
                filename: None,
                path: None,
                error: Some(format!("Download execution failed: {}", e)),
            },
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

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let media_port = start_media_http_server();

    tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .setup(move |app| {
            app.manage(MediaServerState { port: media_port });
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

            if !path_obj.exists() || !path_obj.is_file() {
                resp.respond(
                    Response::builder()
                        .status(StatusCode::NOT_FOUND)
                        .header("Access-Control-Allow-Origin", "*")
                        .body(b"Media Not Found".to_vec())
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
        })
        .invoke_handler(tauri::generate_handler![
            get_media_server_port,
            resolve_media_url,
            probe_video_stream,
            get_songs,
            get_default_folder,
            select_folder,
            open_in_folder,
            select_video,
            list_local_videos,
            get_local_lyrics,
            select_lyrics_file,
            save_text_file,
            set_window_title,
            send_desktop_notification,
            get_user_profile,
            save_user_profile,
            get_study_data,
            save_study_data,
            save_remix_file,
            download_internet_song
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
