//! Local-first SQLite sync vault and LAN HTTP server.
//!
//! Stores all syncable workspace entities (`switch.db`) inside a single
//! configurable `SWITCH_DATA_DIR` directory (such as a mounted 1TB drive during
//! development, or a VPS volume in production).
//!
//! Security notes:
//! - LAN HTTP endpoints (except `/api/health`, `/api/pair`, and `/api/auth/*`)
//!   require a per-device Bearer token issued after pairing or account sign-in.
//! - Tokens are stored as SHA-256 digests in SQLite.
//! - Payloads and entity counts are bounded to prevent disk/memory abuse.

use axum::{
    Json, Router,
    body::Body,
    extract::{Query, State},
    http::{HeaderMap, StatusCode, header},
    response::{IntoResponse, Response},
    routing::{get, post},
};
use rusqlite::{Connection, OptionalExtension, params};
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use std::collections::{HashMap, HashSet};
use std::fs;
use std::io::{Read, Seek, SeekFrom};
use std::net::SocketAddr;
use std::path::{Component, Path, PathBuf};
use std::process::Command;
use std::sync::{Arc, Mutex};
use std::time::{Duration, SystemTime, UNIX_EPOCH};
use tauri::Emitter;
use tokio::sync::{broadcast, oneshot};
use tower_http::cors::{Any, CorsLayer};

use crate::security;

const DEFAULT_SYNC_PORT: u16 = 8787;
const MAX_CHANGES_PER_SYNC: usize = 5_000;
// Song-play IDs are base64-encoded file paths, so they easily exceed a
// path-length cap once non-ASCII titles are included. Linux paths can reach
// PATH_MAX (4096 bytes), which base64 expands to ~5464 characters. Keep a
// generous but still bounded limit so one long song path cannot block a batch.
const MAX_ENTITY_ID_LEN: usize = 8_192;
const MAX_PAYLOAD_JSON_BYTES: usize = 512 * 1024;
const ALLOWED_KINDS: &[&str] = &[
    "subject",
    "session",
    "tree",
    "task",
    "goal",
    "mindmap",
    "activity",
    "songPlay",
    "customTheme",
    "note",
    "settings",
];

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SyncServerConfig {
    pub enabled: bool,
    pub data_dir: Option<String>,
    pub port: u16,
}

impl Default for SyncServerConfig {
    fn default() -> Self {
        Self {
            enabled: false,
            data_dir: None,
            port: DEFAULT_SYNC_PORT,
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SyncServerStatus {
    pub enabled: bool,
    pub running: bool,
    pub port: u16,
    pub data_dir: String,
    pub default_data_dir: String,
    pub is_custom_data_dir: bool,
    pub db_bytes: u64,
    pub local_urls: Vec<String>,
    pub pair_code: String,
    pub host_name: String,
    pub current_rev: u64,
    pub paired_devices_count: usize,
    pub last_error: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SyncChangeRecord {
    pub kind: String,
    pub id: String,
    pub updated_at: i64,
    pub deleted_at: Option<i64>,
    pub origin_device_id: Option<String>,
    pub rev: Option<u64>,
    pub payload: serde_json::Value,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SyncRequest {
    pub last_pulled_rev: u64,
    #[serde(default)]
    pub changes: Vec<SyncChangeRecord>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SyncResponse {
    pub current_rev: u64,
    pub server_time: i64,
    pub changes: Vec<SyncChangeRecord>,
    /// True when the client's `last_pulled_rev` is ahead of the vault before
    /// applying this request. That means the vault was replaced or reset and
    /// the client must re-upload its full snapshot instead of trusting deltas.
    pub vault_reset: bool,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
struct PairRequest {
    pair_code: String,
    device_id: String,
    device_name: Option<String>,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
struct PairResponse {
    token: String,
    host_name: String,
    user_id: String,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
struct AuthRequest {
    username: String,
    password: String,
    device_id: Option<String>,
    device_name: Option<String>,
}

struct SyncRuntime {
    config: SyncServerConfig,
    running: bool,
    active_port: u16,
    last_error: Option<String>,
    shutdown_tx: Option<oneshot::Sender<()>>,
    events_tx: broadcast::Sender<u64>,
    app_handle: Option<tauri::AppHandle>,
}

#[derive(Clone)]
pub struct SyncServerManager {
    inner: Arc<Mutex<SyncRuntime>>,
}

#[derive(Clone)]
struct HttpState {
    data_dir: PathBuf,
    events_tx: broadcast::Sender<u64>,
    app_handle: Option<tauri::AppHandle>,
    host_name: String,
}

fn now_millis() -> i64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_millis() as i64)
        .unwrap_or(0)
}

fn sha256_hex(input: &[u8]) -> String {
    let mut hasher = Sha256::new();
    hasher.update(input);
    let digest = hasher.finalize();
    digest.iter().map(|b| format!("{:02x}", b)).collect()
}

fn random_bytes<const N: usize>() -> Result<[u8; N], String> {
    let mut buf = [0u8; N];
    getrandom::getrandom(&mut buf).map_err(|e| format!("random error: {e}"))?;
    Ok(buf)
}

fn generate_pair_code() -> String {
    const ALPHABET: &[u8] = b"23456789ABCDEFGHJKLMNPQRSTUVWXYZ";
    let bytes = random_bytes::<6>().unwrap_or([3, 7, 11, 15, 19, 23]);
    let code: String = bytes
        .iter()
        .map(|b| ALPHABET[(*b as usize) % ALPHABET.len()] as char)
        .collect();
    format!("{}-{}", &code[..3], &code[3..])
}

fn generate_bearer_token() -> Result<String, String> {
    let bytes = random_bytes::<32>()?;
    Ok(bytes.iter().map(|b| format!("{:02x}", b)).collect())
}

fn hash_password(password: &str, salt_hex: &str) -> String {
    let mut current = sha256_hex(format!("{salt_hex}:{password}").as_bytes());
    for _ in 0..8_000 {
        current = sha256_hex(format!("{salt_hex}:{current}").as_bytes());
    }
    format!("{salt_hex}${current}")
}

fn verify_password(password: &str, stored: &str) -> bool {
    let Some((salt, _)) = stored.split_once('$') else {
        return false;
    };
    let expected = hash_password(password, salt);
    expected == stored
}

fn host_machine_name() -> String {
    std::env::var("HOSTNAME")
        .or_else(|_| std::env::var("COMPUTERNAME"))
        .ok()
        .filter(|s| !s.trim().is_empty())
        .or_else(|| fs::read_to_string("/etc/hostname").ok())
        .map(|s| s.trim().to_string())
        .filter(|s| !s.is_empty())
        .unwrap_or_else(|| "Switch PC".to_string())
}

fn default_vault_dir() -> PathBuf {
    crate::get_user_data_dirs().0.join("vault")
}

fn sync_config_file_path() -> PathBuf {
    crate::get_user_data_dirs().0.join("sync_config.json")
}

fn load_saved_sync_config() -> SyncServerConfig {
    let path = sync_config_file_path();
    let Ok(raw) = fs::read_to_string(&path) else {
        return SyncServerConfig::default();
    };
    let mut cfg: SyncServerConfig = serde_json::from_str(&raw).unwrap_or_default();
    if cfg.port == 0 {
        cfg.port = DEFAULT_SYNC_PORT;
    }
    cfg
}

fn save_sync_config(cfg: &SyncServerConfig) -> Result<(), String> {
    let path = sync_config_file_path();
    if let Some(parent) = path.parent() {
        fs::create_dir_all(parent).map_err(|e| format!("failed to create config dir: {e}"))?;
    }
    let json = serde_json::to_string_pretty(cfg).map_err(|e| e.to_string())?;
    fs::write(&path, json).map_err(|e| format!("failed to save sync config: {e}"))
}

fn resolve_data_dir(cfg: &SyncServerConfig) -> (PathBuf, bool) {
    if let Ok(env_dir) = std::env::var("SWITCH_DATA_DIR") {
        let trimmed = env_dir.trim();
        if !trimmed.is_empty() {
            return (PathBuf::from(trimmed), true);
        }
    }
    if let Some(ref custom) = cfg.data_dir {
        let trimmed = custom.trim();
        if !trimmed.is_empty() {
            return (PathBuf::from(trimmed), true);
        }
    }
    (default_vault_dir(), false)
}

fn validate_data_dir_path(dir: &Path) -> Result<PathBuf, String> {
    if dir.as_os_str().is_empty() {
        return Err("Data directory path is empty".to_string());
    }
    for comp in dir.components() {
        if matches!(comp, Component::ParentDir) {
            return Err("Data directory path cannot contain '..'".to_string());
        }
    }

    let forbidden_prefixes = ["/etc", "/usr", "/bin", "/sbin", "/boot", "/proc", "/sys", "/dev"];
    let dir_str = dir.to_string_lossy();
    for prefix in forbidden_prefixes {
        if dir_str == prefix || dir_str.starts_with(&format!("{prefix}/")) {
            return Err("Refusing system directory as vault location".to_string());
        }
    }

    // If pointing into removable media (/mnt/drive/..., /media/user/drive/...),
    // require the mount directory itself to exist so unmounted drives report cleanly.
    if !dir.exists() {
        if let Some(parent) = dir.parent() {
            let parent_str = parent.to_string_lossy();
            if (parent_str == "/mnt" || parent_str == "/media" || parent_str == "/run/media")
                && !dir.exists()
            {
                return Err("Target drive mount folder does not exist".to_string());
            }
        }
        fs::create_dir_all(dir)
            .map_err(|e| format!("Could not access vault directory ({}): {e}", dir.display()))?;
    }

    let canonical = fs::canonicalize(dir)
        .map_err(|e| format!("Invalid vault directory ({}): {e}", dir.display()))?;
    if !canonical.is_dir() {
        return Err("Vault path is not a directory".to_string());
    }
    Ok(canonical)
}

pub fn detect_lan_ipv4s() -> Vec<String> {
    let mut ips: Vec<String> = Vec::new();
    let mut seen: HashSet<String> = HashSet::new();

    if let Ok(sock) = std::net::UdpSocket::bind("0.0.0.0:0") {
        if sock.connect("192.0.2.1:80").is_ok() {
            if let Ok(local) = sock.local_addr() {
                if let std::net::IpAddr::V4(v4) = local.ip() {
                    if !v4.is_loopback() && !v4.is_unspecified() {
                        let s = v4.to_string();
                        if seen.insert(s.clone()) {
                            ips.push(s);
                        }
                    }
                }
            }
        }
    }

    if let Ok(output) = Command::new("hostname").arg("-I").output() {
        if output.status.success() {
            let text = String::from_utf8_lossy(&output.stdout);
            for token in text.split_whitespace() {
                if let Ok(std::net::IpAddr::V4(v4)) = token.parse::<std::net::IpAddr>() {
                    if !v4.is_loopback() && !v4.is_unspecified() && !v4.is_link_local() {
                        let s = v4.to_string();
                        if seen.insert(s.clone()) {
                            ips.push(s);
                        }
                    }
                }
            }
        }
    }

    ips
}

fn open_vault_db(data_dir: &Path) -> Result<Connection, String> {
    let valid_dir = validate_data_dir_path(data_dir)?;
    let db_path = valid_dir.join("switch.db");
    let conn = Connection::open(&db_path).map_err(|e| format!("failed to open SQLite DB: {e}"))?;
    conn.pragma_update(None, "journal_mode", "WAL")
        .map_err(|e| format!("SQLite WAL error: {e}"))?;
    conn.pragma_update(None, "synchronous", "NORMAL")
        .map_err(|e| format!("SQLite sync error: {e}"))?;

    conn.execute_batch(
        r#"
        CREATE TABLE IF NOT EXISTS meta (
            key TEXT PRIMARY KEY,
            value TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS users (
            id TEXT PRIMARY KEY,
            username TEXT UNIQUE NOT NULL,
            password_hash TEXT NOT NULL,
            role TEXT NOT NULL,
            quota_bytes INTEGER NOT NULL,
            created_at INTEGER NOT NULL
        );

        CREATE TABLE IF NOT EXISTS devices (
            token_hash TEXT PRIMARY KEY,
            device_id TEXT NOT NULL,
            user_id TEXT NOT NULL,
            device_name TEXT NOT NULL,
            paired_at INTEGER NOT NULL,
            last_seen_at INTEGER NOT NULL
        );

        CREATE TABLE IF NOT EXISTS sync_items (
            user_id TEXT NOT NULL,
            kind TEXT NOT NULL,
            id TEXT NOT NULL,
            updated_at INTEGER NOT NULL,
            deleted_at INTEGER,
            origin_device_id TEXT,
            rev INTEGER NOT NULL,
            payload_json TEXT NOT NULL,
            PRIMARY KEY (user_id, kind, id)
        );

        CREATE INDEX IF NOT EXISTS idx_sync_items_rev ON sync_items(user_id, rev);
        "#,
    )
    .map_err(|e| format!("failed to initialize vault schema: {e}"))?;

    conn.execute(
        "INSERT OR IGNORE INTO users (id, username, password_hash, role, quota_bytes, created_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6)",
        params!["local", "local-owner", "", "owner", 10_737_418_240_i64, now_millis()],
    )
    .map_err(|e| format!("failed to seed default local user: {e}"))?;

    let has_pair: Option<String> = conn
        .query_row(
            "SELECT value FROM meta WHERE key = 'pair_code'",
            [],
            |row| row.get(0),
        )
        .optional()
        .map_err(|e| e.to_string())?;
    if has_pair.is_none() {
        let code = generate_pair_code();
        conn.execute(
            "INSERT OR REPLACE INTO meta (key, value) VALUES ('pair_code', ?1)",
            params![code],
        )
        .map_err(|e| e.to_string())?;
    }

    Ok(conn)
}

fn get_meta_value(conn: &Connection, key: &str) -> Result<Option<String>, String> {
    conn.query_row(
        "SELECT value FROM meta WHERE key = ?1",
        params![key],
        |row| row.get(0),
    )
    .optional()
    .map_err(|e| e.to_string())
}

fn get_user_rev(conn: &Connection, user_id: &str) -> Result<u64, String> {
    let key = format!("rev:{user_id}");
    let raw = get_meta_value(conn, &key)?;
    Ok(raw.and_then(|v| v.parse::<u64>().ok()).unwrap_or(0))
}

fn merge_goal_milestones_json(
    existing: &serde_json::Value,
    incoming: &serde_json::Value,
    fallback_at: i64,
) -> serde_json::Value {
    let mut merged = incoming.clone();
    let Some(local_ms) = existing.get("milestones").and_then(|v| v.as_array()) else {
        return merged;
    };
    let Some(remote_ms) = incoming.get("milestones").and_then(|v| v.as_array()) else {
        if let Some(obj) = merged.as_object_mut() {
            obj.insert(
                "milestones".to_string(),
                serde_json::Value::Array(local_ms.clone()),
            );
        }
        return merged;
    };

    let mut by_id: HashMap<String, serde_json::Value> = HashMap::new();
    let mut order: Vec<String> = Vec::new();

    for m in local_ms {
        if let Some(id) = m.get("id").and_then(|v| v.as_str()) {
            order.push(id.to_string());
            by_id.insert(id.to_string(), m.clone());
        }
    }
    for m in remote_ms {
        if let Some(id) = m.get("id").and_then(|v| v.as_str()) {
            let incoming_at = m
                .get("updatedAt")
                .and_then(|v| v.as_i64())
                .unwrap_or(fallback_at);
            if let Some(prev) = by_id.get(id) {
                let prev_at = prev
                    .get("updatedAt")
                    .and_then(|v| v.as_i64())
                    .unwrap_or(fallback_at);
                if incoming_at >= prev_at {
                    by_id.insert(id.to_string(), m.clone());
                }
            } else {
                order.push(id.to_string());
                by_id.insert(id.to_string(), m.clone());
            }
        }
    }

    let final_list: Vec<serde_json::Value> = order
        .into_iter()
        .filter_map(|id| by_id.remove(&id))
        .filter(|m| m.get("deletedAt").and_then(|v| v.as_i64()).is_none())
        .collect();

    if let Some(obj) = merged.as_object_mut() {
        obj.insert("milestones".to_string(), serde_json::Value::Array(final_list));
    }
    merged
}

fn merge_song_play_json(
    existing: &serde_json::Value,
    incoming: &serde_json::Value,
) -> serde_json::Value {
    let mut merged = incoming.clone();
    let play_count = existing
        .get("playCount")
        .and_then(|v| v.as_u64())
        .unwrap_or(0)
        .max(
            incoming
                .get("playCount")
                .and_then(|v| v.as_u64())
                .unwrap_or(0),
        );
    let total_secs = existing
        .get("totalListenSeconds")
        .and_then(|v| v.as_u64())
        .unwrap_or(0)
        .max(
            incoming
                .get("totalListenSeconds")
                .and_then(|v| v.as_u64())
                .unwrap_or(0),
        );
    let last_played = existing
        .get("lastPlayed")
        .and_then(|v| v.as_i64())
        .unwrap_or(0)
        .max(
            incoming
                .get("lastPlayed")
                .and_then(|v| v.as_i64())
                .unwrap_or(0),
        );
    if let Some(obj) = merged.as_object_mut() {
        obj.insert("playCount".to_string(), serde_json::json!(play_count));
        obj.insert(
            "totalListenSeconds".to_string(),
            serde_json::json!(total_secs),
        );
        obj.insert("lastPlayed".to_string(), serde_json::json!(last_played));
    }
    merged
}

pub fn merge_sync_request(
    data_dir: &Path,
    user_id: &str,
    req: SyncRequest,
) -> Result<(SyncResponse, bool), String> {
    if req.changes.len() > MAX_CHANGES_PER_SYNC {
        return Err("too many sync records in single request".to_string());
    }

    let mut conn = open_vault_db(data_dir)?;
    let tx = conn.transaction().map_err(|e| e.to_string())?;
    let rev_key = format!("rev:{user_id}");
    let mut current_rev: u64 = tx
        .query_row(
            "SELECT value FROM meta WHERE key = ?1",
            params![&rev_key],
            |row| row.get::<_, String>(0),
        )
        .optional()
        .map_err(|e| e.to_string())?
        .and_then(|s| s.parse::<u64>().ok())
        .unwrap_or(0);

    // A client rev ahead of the vault can only mean the vault was reset,
    // replaced, or restored from an older backup. Those clients must push a
    // full snapshot; deltas from the new vault would otherwise leave the
    // desktop/phone silently out of date while still reporting success.
    let vault_reset = req.last_pulled_rev > current_rev;

    let mut mutated = false;

    for change in req.changes {
        if !ALLOWED_KINDS.contains(&change.kind.as_str()) {
            return Err(format!("unsupported sync kind: {}", change.kind));
        }
        if change.id.trim().is_empty() || change.id.len() > MAX_ENTITY_ID_LEN {
            return Err(format!(
                "invalid sync entity id for {} (length {}, max {})",
                change.kind,
                change.id.len(),
                MAX_ENTITY_ID_LEN
            ));
        }

        let incoming_at = change.deleted_at.unwrap_or(0).max(change.updated_at);
        let existing_row: Option<(i64, Option<i64>, String)> = tx
            .query_row(
                "SELECT updated_at, deleted_at, payload_json FROM sync_items WHERE user_id = ?1 AND kind = ?2 AND id = ?3",
                params![user_id, &change.kind, &change.id],
                |row| Ok((row.get(0)?, row.get(1)?, row.get(2)?)),
            )
            .optional()
            .map_err(|e| e.to_string())?;

        let should_apply = match existing_row {
            None => true,
            Some((ex_updated, ex_deleted, _)) => {
                let ex_at = ex_deleted.unwrap_or(0).max(ex_updated);
                incoming_at >= ex_at
            }
        };

        if !should_apply {
            continue;
        }

        let final_payload = if change.deleted_at.is_some() {
            serde_json::Value::Null
        } else if let Some((_, None, existing_json)) = existing_row {
            if let Ok(existing_val) = serde_json::from_str::<serde_json::Value>(&existing_json) {
                match change.kind.as_str() {
                    "goal" => merge_goal_milestones_json(
                        &existing_val,
                        &change.payload,
                        change.updated_at,
                    ),
                    "songPlay" => merge_song_play_json(&existing_val, &change.payload),
                    _ => change.payload.clone(),
                }
            } else {
                change.payload.clone()
            }
        } else {
            change.payload.clone()
        };

        let payload_json = serde_json::to_string(&final_payload).map_err(|e| e.to_string())?;
        if payload_json.len() > MAX_PAYLOAD_JSON_BYTES {
            return Err(format!("sync entity {} exceeds size limit", change.id));
        }

        current_rev += 1;
        mutated = true;

        tx.execute(
            r#"
            INSERT INTO sync_items (user_id, kind, id, updated_at, deleted_at, origin_device_id, rev, payload_json)
            VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8)
            ON CONFLICT(user_id, kind, id) DO UPDATE SET
                updated_at = excluded.updated_at,
                deleted_at = excluded.deleted_at,
                origin_device_id = excluded.origin_device_id,
                rev = excluded.rev,
                payload_json = excluded.payload_json
            "#,
            params![
                user_id,
                &change.kind,
                &change.id,
                change.updated_at,
                change.deleted_at,
                change.origin_device_id,
                current_rev as i64,
                payload_json,
            ],
        )
        .map_err(|e| e.to_string())?;
    }

    if mutated {
        tx.execute(
            "INSERT OR REPLACE INTO meta (key, value) VALUES (?1, ?2)",
            params![&rev_key, current_rev.to_string()],
        )
        .map_err(|e| e.to_string())?;
    }

    let mut stmt = tx
        .prepare(
            "SELECT kind, id, updated_at, deleted_at, origin_device_id, rev, payload_json
             FROM sync_items
             WHERE user_id = ?1 AND rev > ?2
             ORDER BY rev ASC",
        )
        .map_err(|e| e.to_string())?;

    let rows = stmt
        .query_map(params![user_id, req.last_pulled_rev as i64], |row| {
            let payload_raw: String = row.get(6)?;
            let payload: serde_json::Value =
                serde_json::from_str(&payload_raw).unwrap_or(serde_json::Value::Null);
            Ok(SyncChangeRecord {
                kind: row.get(0)?,
                id: row.get(1)?,
                updated_at: row.get(2)?,
                deleted_at: row.get(3)?,
                origin_device_id: row.get(4)?,
                rev: Some(row.get::<_, i64>(5)? as u64),
                payload,
            })
        })
        .map_err(|e| e.to_string())?;

    let mut changes_out = Vec::new();
    for item in rows {
        changes_out.push(item.map_err(|e| e.to_string())?);
    }
    drop(stmt);
    tx.commit().map_err(|e| e.to_string())?;

    Ok((
        SyncResponse {
            current_rev,
            server_time: now_millis(),
            changes: changes_out,
            vault_reset,
        },
        mutated,
    ))
}

fn verify_pair_and_issue_token(
    data_dir: &Path,
    pair_code: &str,
    device_id: &str,
    device_name: &str,
) -> Result<String, String> {
    let conn = open_vault_db(data_dir)?;
    let stored_code = get_meta_value(&conn, "pair_code")?.unwrap_or_default();
    if stored_code.is_empty()
        || stored_code.replace('-', "").to_uppercase()
            != pair_code.trim().replace('-', "").to_uppercase()
    {
        return Err("Invalid pairing code".to_string());
    }

    let token = generate_bearer_token()?;
    let token_hash = sha256_hex(token.as_bytes());
    let now = now_millis();

    conn.execute(
        "INSERT OR REPLACE INTO devices (token_hash, device_id, user_id, device_name, paired_at, last_seen_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6)",
        params![token_hash, device_id, "local", device_name, now, now],
    )
    .map_err(|e| e.to_string())?;

    Ok(token)
}

fn register_user_and_issue_token(
    data_dir: &Path,
    username: &str,
    password: &str,
    device_id: &str,
    device_name: &str,
) -> Result<(String, String), String> {
    let clean_user = username.trim().to_lowercase();
    if clean_user.len() < 3 || clean_user.len() > 40 {
        return Err("Username must be 3–40 characters".to_string());
    }
    if password.len() < 6 {
        return Err("Password must be at least 6 characters".to_string());
    }
    let conn = open_vault_db(data_dir)?;
    let exists: Option<String> = conn
        .query_row(
            "SELECT id FROM users WHERE username = ?1",
            params![&clean_user],
            |row| row.get(0),
        )
        .optional()
        .map_err(|e| e.to_string())?;
    if exists.is_some() {
        return Err("Account already exists".to_string());
    }

    let salt_bytes = random_bytes::<16>()?;
    let salt_hex: String = salt_bytes.iter().map(|b| format!("{:02x}", b)).collect();
    let pw_hash = hash_password(password, &salt_hex);
    let user_id = format!("usr_{}", &sha256_hex(clean_user.as_bytes())[..16]);
    let now = now_millis();

    conn.execute(
        "INSERT INTO users (id, username, password_hash, role, quota_bytes, created_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6)",
        params![&user_id, &clean_user, pw_hash, "member", 536_870_912_i64, now],
    )
    .map_err(|e| e.to_string())?;

    let token = generate_bearer_token()?;
    let token_hash = sha256_hex(token.as_bytes());
    conn.execute(
        "INSERT OR REPLACE INTO devices (token_hash, device_id, user_id, device_name, paired_at, last_seen_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6)",
        params![token_hash, device_id, &user_id, device_name, now, now],
    )
    .map_err(|e| e.to_string())?;

    Ok((user_id, token))
}

fn login_user_and_issue_token(
    data_dir: &Path,
    username: &str,
    password: &str,
    device_id: &str,
    device_name: &str,
) -> Result<(String, String), String> {
    let clean_user = username.trim().to_lowercase();
    let conn = open_vault_db(data_dir)?;
    let row: Option<(String, String)> = conn
        .query_row(
            "SELECT id, password_hash FROM users WHERE username = ?1",
            params![&clean_user],
            |row| Ok((row.get(0)?, row.get(1)?)),
        )
        .optional()
        .map_err(|e| e.to_string())?;

    let Some((user_id, stored_hash)) = row else {
        return Err("Invalid username or password".to_string());
    };
    if stored_hash.is_empty() || !verify_password(password, &stored_hash) {
        return Err("Invalid username or password".to_string());
    }

    let token = generate_bearer_token()?;
    let token_hash = sha256_hex(token.as_bytes());
    let now = now_millis();
    conn.execute(
        "INSERT OR REPLACE INTO devices (token_hash, device_id, user_id, device_name, paired_at, last_seen_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6)",
        params![token_hash, device_id, &user_id, device_name, now, now],
    )
    .map_err(|e| e.to_string())?;

    Ok((user_id, token))
}

fn authenticate_request(
    data_dir: &Path,
    headers: &HeaderMap,
    query_token: Option<&str>,
) -> Option<String> {
    let header_token = headers
        .get(header::AUTHORIZATION)
        .and_then(|v| v.to_str().ok())
        .and_then(|v| v.strip_prefix("Bearer "))
        .map(str::trim);
    let raw_token = header_token.or(query_token)?;
    if raw_token.is_empty() {
        return None;
    }

    let token_hash = sha256_hex(raw_token.as_bytes());
    let conn = open_vault_db(data_dir).ok()?;
    let user_id: Option<String> = conn
        .query_row(
            "SELECT user_id FROM devices WHERE token_hash = ?1",
            params![&token_hash],
            |row| row.get(0),
        )
        .optional()
        .ok()
        .flatten();
    if user_id.is_some() {
        let _ = conn.execute(
            "UPDATE devices SET last_seen_at = ?1 WHERE token_hash = ?2",
            params![now_millis(), &token_hash],
        );
    }
    user_id
}

fn error_json(status: StatusCode, msg: &str) -> Response {
    (status, Json(serde_json::json!({ "error": msg }))).into_response()
}

async fn route_health(State(state): State<HttpState>) -> impl IntoResponse {
    Json(serde_json::json!({
        "ok": true,
        "name": "Switch Sync Vault",
        "hostName": state.host_name,
        "authRequired": true
    }))
}

async fn route_pair(
    State(state): State<HttpState>,
    Json(payload): Json<PairRequest>,
) -> Response {
    let device_id = payload.device_id.trim();
    if device_id.is_empty() || device_id.len() > MAX_ENTITY_ID_LEN {
        return error_json(StatusCode::BAD_REQUEST, "Invalid device ID");
    }
    let device_name = payload
        .device_name
        .as_deref()
        .unwrap_or("Mobile Device")
        .trim()
        .chars()
        .take(80)
        .collect::<String>();

    match verify_pair_and_issue_token(&state.data_dir, &payload.pair_code, device_id, &device_name) {
        Ok(token) => Json(PairResponse {
            token,
            host_name: state.host_name,
            user_id: "local".to_string(),
        })
        .into_response(),
        Err(err) => error_json(StatusCode::UNAUTHORIZED, &err),
    }
}

async fn route_register(
    State(state): State<HttpState>,
    Json(payload): Json<AuthRequest>,
) -> Response {
    let device_id = payload.device_id.as_deref().unwrap_or("web_client");
    let device_name = payload.device_name.as_deref().unwrap_or("Client Device");
    match register_user_and_issue_token(
        &state.data_dir,
        &payload.username,
        &payload.password,
        device_id,
        device_name,
    ) {
        Ok((user_id, token)) => Json(PairResponse {
            token,
            host_name: state.host_name,
            user_id,
        })
        .into_response(),
        Err(err) => error_json(StatusCode::BAD_REQUEST, &err),
    }
}

async fn route_login(
    State(state): State<HttpState>,
    Json(payload): Json<AuthRequest>,
) -> Response {
    let device_id = payload.device_id.as_deref().unwrap_or("web_client");
    let device_name = payload.device_name.as_deref().unwrap_or("Client Device");
    match login_user_and_issue_token(
        &state.data_dir,
        &payload.username,
        &payload.password,
        device_id,
        device_name,
    ) {
        Ok((user_id, token)) => Json(PairResponse {
            token,
            host_name: state.host_name,
            user_id,
        })
        .into_response(),
        Err(err) => error_json(StatusCode::UNAUTHORIZED, &err),
    }
}

async fn route_sync(
    State(state): State<HttpState>,
    headers: HeaderMap,
    Json(payload): Json<SyncRequest>,
) -> Response {
    let Some(user_id) = authenticate_request(&state.data_dir, &headers, None) else {
        return error_json(StatusCode::UNAUTHORIZED, "Missing or invalid device token");
    };

    match merge_sync_request(&state.data_dir, &user_id, payload) {
        Ok((resp, mutated)) => {
            if mutated {
                let _ = state.events_tx.send(resp.current_rev);
                if let Some(ref handle) = state.app_handle {
                    let _ = handle.emit("sync-vault-updated", resp.current_rev);
                }
            }
            Json(resp).into_response()
        }
        Err(err) => error_json(StatusCode::BAD_REQUEST, &err),
    }
}

#[derive(Deserialize)]
struct PollEventsQuery {
    rev: Option<u64>,
    token: Option<String>,
}

async fn route_poll_events(
    State(state): State<HttpState>,
    headers: HeaderMap,
    Query(query): Query<PollEventsQuery>,
) -> Response {
    let Some(user_id) = authenticate_request(&state.data_dir, &headers, query.token.as_deref()) else {
        return error_json(StatusCode::UNAUTHORIZED, "Unauthorized");
    };

    let current = open_vault_db(&state.data_dir)
        .ok()
        .and_then(|conn| get_user_rev(&conn, &user_id).ok())
        .unwrap_or(0);
    let since_rev = query.rev.unwrap_or(current);

    if current > since_rev {
        return Json(serde_json::json!({ "currentRev": current, "changed": true })).into_response();
    }

    let mut rx = state.events_tx.subscribe();
    let timeout = tokio::time::sleep(Duration::from_secs(20));
    tokio::pin!(timeout);

    tokio::select! {
        res = rx.recv() => {
            let next_rev = res.unwrap_or(current);
            Json(serde_json::json!({ "currentRev": next_rev, "changed": next_rev > since_rev })).into_response()
        }
        _ = &mut timeout => {
            Json(serde_json::json!({ "currentRev": current, "changed": false })).into_response()
        }
    }
}

async fn route_media_songs(
    State(state): State<HttpState>,
    headers: HeaderMap,
) -> Response {
    if authenticate_request(&state.data_dir, &headers, None).is_none() {
        return error_json(StatusCode::UNAUTHORIZED, "Unauthorized");
    }
    let mut songs = crate::scan_songs_in_dir(None, 0);
    for song in &mut songs {
        song.url = format!(
            "/api/media/stream?path={}",
            crate::url_encode_component(&song.path)
        );
    }
    Json(songs).into_response()
}

async fn route_media_videos(
    State(state): State<HttpState>,
    headers: HeaderMap,
) -> Response {
    if authenticate_request(&state.data_dir, &headers, None).is_none() {
        return error_json(StatusCode::UNAUTHORIZED, "Unauthorized");
    }
    let mut videos = crate::scan_local_videos(0);
    for video in &mut videos {
        video.url = format!(
            "/api/media/stream?path={}",
            crate::url_encode_component(&video.path)
        );
    }
    Json(videos).into_response()
}

#[derive(Deserialize)]
struct MediaStreamQuery {
    path: Option<String>,
    token: Option<String>,
}

async fn route_media_stream(
    State(state): State<HttpState>,
    headers: HeaderMap,
    Query(query): Query<MediaStreamQuery>,
) -> Response {
    if authenticate_request(&state.data_dir, &headers, query.token.as_deref()).is_none() {
        return error_json(StatusCode::UNAUTHORIZED, "Unauthorized");
    }
    let Some(raw_path) = query.path.filter(|p| !p.trim().is_empty()) else {
        return error_json(StatusCode::BAD_REQUEST, "Missing media path");
    };
    let path_obj = Path::new(&raw_path);
    if !security::is_allowed_media_file(path_obj) || !path_obj.is_file() {
        return error_json(StatusCode::FORBIDDEN, "Media file is not accessible");
    }

    let Ok(meta) = fs::metadata(path_obj) else {
        return error_json(StatusCode::NOT_FOUND, "File metadata unavailable");
    };
    let total_len = meta.len();
    let ext = path_obj
        .extension()
        .and_then(|e| e.to_str())
        .unwrap_or("")
        .to_lowercase();
    let mime = crate::get_mime_type(&ext);

    let range_header = headers
        .get(header::RANGE)
        .and_then(|v| v.to_str().ok())
        .unwrap_or("");

    let (start, end, is_partial) = if let Some(spec) = range_header.strip_prefix("bytes=") {
        let first = spec.split(',').next().unwrap_or("").trim();
        let mut parts = first.splitn(2, '-');
        let s_str = parts.next().unwrap_or("").trim();
        let e_str = parts.next().unwrap_or("").trim();
        let s = s_str.parse::<u64>().unwrap_or(0);
        let max_chunk = 4 * 1024 * 1024_u64;
        let requested_end = e_str
            .parse::<u64>()
            .unwrap_or_else(|_| (s + max_chunk - 1).min(total_len.saturating_sub(1)));
        let e = requested_end.min(total_len.saturating_sub(1));
        if s > e || s >= total_len {
            return (
                StatusCode::RANGE_NOT_SATISFIABLE,
                [(header::CONTENT_RANGE, format!("bytes */{total_len}"))],
                Body::empty(),
            )
                .into_response();
        }
        (s, e, true)
    } else {
        let cap = total_len.min(32 * 1024 * 1024);
        (0, cap.saturating_sub(1), false)
    };

    if total_len == 0 {
        return Response::builder()
            .status(StatusCode::OK)
            .header(header::CONTENT_TYPE, mime)
            .body(Body::empty())
            .unwrap();
    }

    let len = (end - start + 1) as usize;
    let Ok(mut file) = fs::File::open(path_obj) else {
        return error_json(StatusCode::INTERNAL_SERVER_ERROR, "Could not open media file");
    };
    if file.seek(SeekFrom::Start(start)).is_err() {
        return error_json(StatusCode::INTERNAL_SERVER_ERROR, "Could not seek media file");
    }
    let mut buf = vec![0u8; len];
    if file.read_exact(&mut buf).is_err() {
        return error_json(StatusCode::INTERNAL_SERVER_ERROR, "Could not read media file");
    }

    let mut builder = Response::builder()
        .status(if is_partial {
            StatusCode::PARTIAL_CONTENT
        } else {
            StatusCode::OK
        })
        .header(header::CONTENT_TYPE, mime)
        .header(header::CONTENT_LENGTH, len.to_string())
        .header(header::ACCEPT_RANGES, "bytes");

    if is_partial {
        builder = builder.header(
            header::CONTENT_RANGE,
            format!("bytes {start}-{end}/{total_len}"),
        );
    }

    builder.body(Body::from(buf)).unwrap()
}

#[derive(Deserialize)]
struct ProxyQuery {
    url: String,
    token: Option<String>,
}

async fn route_media_proxy(
    State(state): State<HttpState>,
    headers: HeaderMap,
    Query(query): Query<ProxyQuery>,
) -> Response {
    if authenticate_request(&state.data_dir, &headers, query.token.as_deref()).is_none() {
        return error_json(StatusCode::UNAUTHORIZED, "Unauthorized");
    }
    let Ok(valid_url) = security::validate_https_url(&query.url, security::DOWNLOAD_HOSTS, "proxy") else {
        return error_json(StatusCode::FORBIDDEN, "Blocked proxy URL");
    };
    let Ok(resolved_url) = crate::resolve_proxy_redirect_target(valid_url.as_str()) else {
        return error_json(StatusCode::FORBIDDEN, "Blocked proxy redirect");
    };
    let output = Command::new("curl")
        .args([
            "-sS",
            "--proto",
            "=https",
            "--max-redirs",
            "0",
            "--max-time",
            "25",
            "--",
            &resolved_url,
        ])
        .output();
    match output {
        Ok(out) if out.status.success() && out.stdout.len() as u64 <= security::MAX_DOWNLOAD_BYTES => {
            Response::builder()
                .status(StatusCode::OK)
                .header(header::CONTENT_TYPE, "audio/mpeg")
                .body(Body::from(out.stdout))
                .unwrap()
        }
        _ => error_json(StatusCode::BAD_GATEWAY, "Failed to proxy audio"),
    }
}

#[derive(Deserialize)]
struct YtSearchQuery {
    q: String,
    limit: Option<u32>,
}

async fn route_yt_search(
    State(state): State<HttpState>,
    headers: HeaderMap,
    Query(query): Query<YtSearchQuery>,
) -> Response {
    if authenticate_request(&state.data_dir, &headers, None).is_none() {
        return error_json(StatusCode::UNAUTHORIZED, "Unauthorized");
    }
    match crate::search_youtube(query.q, query.limit).await {
        Ok(videos) => Json(videos).into_response(),
        Err(err) => error_json(StatusCode::BAD_REQUEST, &err),
    }
}

#[derive(Deserialize)]
struct YtStreamQuery {
    url: String,
    mode: Option<String>,
}

async fn route_yt_stream(
    State(state): State<HttpState>,
    headers: HeaderMap,
    Query(query): Query<YtStreamQuery>,
) -> Response {
    if authenticate_request(&state.data_dir, &headers, None).is_none() {
        return error_json(StatusCode::UNAUTHORIZED, "Unauthorized");
    }
    match crate::resolve_youtube_stream(query.url, query.mode).await {
        Ok(stream) => Json(stream).into_response(),
        Err(err) => error_json(StatusCode::BAD_REQUEST, &err),
    }
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct YtDownloadBody {
    url: String,
    title: String,
    artist: String,
    folder_path: Option<String>,
    max_height: Option<u32>,
}

async fn route_yt_download_audio(
    State(state): State<HttpState>,
    headers: HeaderMap,
    Json(body): Json<YtDownloadBody>,
) -> Response {
    if authenticate_request(&state.data_dir, &headers, None).is_none() {
        return error_json(StatusCode::UNAUTHORIZED, "Unauthorized");
    }
    let res = crate::download_youtube_audio(body.url, body.title, body.artist, body.folder_path).await;
    Json(res).into_response()
}

async fn route_yt_download_video(
    State(state): State<HttpState>,
    headers: HeaderMap,
    Json(body): Json<YtDownloadBody>,
) -> Response {
    if authenticate_request(&state.data_dir, &headers, None).is_none() {
        return error_json(StatusCode::UNAUTHORIZED, "Unauthorized");
    }
    let res = crate::download_youtube_video(
        body.url,
        body.title,
        body.artist,
        body.folder_path,
        body.max_height,
    )
    .await;
    Json(res).into_response()
}

fn build_router(state: HttpState) -> Router {
    let cors = CorsLayer::new()
        .allow_origin(Any)
        .allow_methods(Any)
        .allow_headers(Any);

    Router::new()
        .route("/api/health", get(route_health))
        .route("/api/pair", post(route_pair))
        .route("/api/auth/register", post(route_register))
        .route("/api/auth/login", post(route_login))
        .route("/api/sync", post(route_sync))
        .route("/api/events/poll", get(route_poll_events))
        .route("/api/media/songs", get(route_media_songs))
        .route("/api/media/videos", get(route_media_videos))
        .route("/api/media/stream", get(route_media_stream))
        .route("/api/media/proxy", get(route_media_proxy))
        .route("/api/youtube/search", get(route_yt_search))
        .route("/api/youtube/stream", get(route_yt_stream))
        .route("/api/youtube/download-audio", post(route_yt_download_audio))
        .route("/api/youtube/download-video", post(route_yt_download_video))
        .layer(cors)
        .with_state(state)
}

async fn spawn_http_server(
    data_dir: PathBuf,
    port: u16,
    events_tx: broadcast::Sender<u64>,
    app_handle: Option<tauri::AppHandle>,
) -> Result<(u16, oneshot::Sender<()>), String> {
    let _ = open_vault_db(&data_dir)?;
    let addr = SocketAddr::from(([0, 0, 0, 0], port));
    let listener = tokio::net::TcpListener::bind(addr)
        .await
        .map_err(|e| format!("Failed to bind sync server on port {port}: {e}"))?;
    let actual_port = listener.local_addr().map(|a| a.port()).unwrap_or(port);

    let (shutdown_tx, shutdown_rx) = oneshot::channel::<()>();
    let state = HttpState {
        data_dir,
        events_tx,
        app_handle,
        host_name: host_machine_name(),
    };
    let app = build_router(state);

    tokio::spawn(async move {
        let _ = axum::serve(listener, app)
            .with_graceful_shutdown(async {
                let _ = shutdown_rx.await;
            })
            .await;
    });

    Ok((actual_port, shutdown_tx))
}

pub async fn run_standalone_server() -> Result<(), String> {
    let cfg = load_saved_sync_config();
    let (data_dir, _) = resolve_data_dir(&cfg);
    let port = std::env::var("SWITCH_PORT")
        .ok()
        .and_then(|s| s.parse::<u16>().ok())
        .unwrap_or(DEFAULT_SYNC_PORT);
    let (events_tx, _) = broadcast::channel(64);
    let _ = open_vault_db(&data_dir)?;
    let addr = SocketAddr::from(([0, 0, 0, 0], port));
    let listener = tokio::net::TcpListener::bind(addr)
        .await
        .map_err(|e| format!("Failed to bind standalone sync server on port {port}: {e}"))?;
    println!(
        "Switch Sync Vault listening on http://0.0.0.0:{} (data dir: {})",
        port,
        data_dir.display()
    );
    let app = build_router(HttpState {
        data_dir,
        events_tx,
        app_handle: None,
        host_name: host_machine_name(),
    });
    axum::serve(listener, app).await.map_err(|e| e.to_string())
}

impl SyncServerManager {
    pub fn init(app_handle: Option<tauri::AppHandle>) -> Self {
        let cfg = load_saved_sync_config();
        let (events_tx, _) = broadcast::channel(64);
        let manager = Self {
            inner: Arc::new(Mutex::new(SyncRuntime {
                config: cfg.clone(),
                running: false,
                active_port: cfg.port,
                last_error: None,
                shutdown_tx: None,
                events_tx,
                app_handle,
            })),
        };

        if cfg.enabled {
            let mgr_clone = manager.clone();
            tauri::async_runtime::spawn(async move {
                let _ = mgr_clone.apply_config(cfg).await;
            });
        }

        manager
    }

    pub async fn apply_config(&self, next_cfg: SyncServerConfig) -> SyncServerStatus {
        let old_shutdown = {
            let mut guard = self.inner.lock().unwrap();
            guard.config = next_cfg.clone();
            guard.running = false;
            guard.last_error = None;
            guard.shutdown_tx.take()
        };

        if let Some(tx) = old_shutdown {
            let _ = tx.send(());
        }

        if let Err(err) = save_sync_config(&next_cfg) {
            let mut guard = self.inner.lock().unwrap();
            guard.last_error = Some(err);
            return self.build_status_locked(&guard);
        }

        let (data_dir, _) = resolve_data_dir(&next_cfg);
        if next_cfg.enabled {
            let (events_tx, app_handle) = {
                let guard = self.inner.lock().unwrap();
                (guard.events_tx.clone(), guard.app_handle.clone())
            };
            match spawn_http_server(data_dir, next_cfg.port, events_tx, app_handle).await {
                Ok((actual_port, tx)) => {
                    let mut guard = self.inner.lock().unwrap();
                    guard.running = true;
                    guard.active_port = actual_port;
                    guard.shutdown_tx = Some(tx);
                    guard.last_error = None;
                }
                Err(err) => {
                    let mut guard = self.inner.lock().unwrap();
                    guard.running = false;
                    guard.last_error = Some(err);
                }
            }
        }

        let guard = self.inner.lock().unwrap();
        self.build_status_locked(&guard)
    }

    pub fn status(&self) -> SyncServerStatus {
        let guard = self.inner.lock().unwrap();
        self.build_status_locked(&guard)
    }

    pub fn regenerate_pair_code(&self) -> Result<SyncServerStatus, String> {
        let (data_dir, _) = {
            let guard = self.inner.lock().unwrap();
            resolve_data_dir(&guard.config)
        };
        let conn = open_vault_db(&data_dir)?;
        let code = generate_pair_code();
        conn.execute(
            "INSERT OR REPLACE INTO meta (key, value) VALUES ('pair_code', ?1)",
            params![code],
        )
        .map_err(|e| e.to_string())?;
        Ok(self.status())
    }

    pub fn sync_local_desktop(&self, req: SyncRequest) -> Result<SyncResponse, String> {
        let (data_dir, events_tx) = {
            let guard = self.inner.lock().unwrap();
            (resolve_data_dir(&guard.config).0, guard.events_tx.clone())
        };
        let (resp, mutated) = merge_sync_request(&data_dir, "local", req)?;
        if mutated {
            let _ = events_tx.send(resp.current_rev);
        }
        Ok(resp)
    }

    fn build_status_locked(&self, guard: &SyncRuntime) -> SyncServerStatus {
        let (data_dir, is_custom) = resolve_data_dir(&guard.config);
        let default_dir = default_vault_dir().to_string_lossy().to_string();
        let data_dir_str = data_dir.to_string_lossy().to_string();
        let db_path = data_dir.join("switch.db");
        let db_bytes = fs::metadata(&db_path).map(|m| m.len()).unwrap_or(0);

        let (pair_code, current_rev, paired_devices_count) = match open_vault_db(&data_dir) {
            Ok(conn) => {
                let code = get_meta_value(&conn, "pair_code")
                    .ok()
                    .flatten()
                    .unwrap_or_else(|| "---".to_string());
                let rev = get_user_rev(&conn, "local").unwrap_or(0);
                let count: usize = conn
                    .query_row(
                        "SELECT COUNT(*) FROM devices WHERE user_id = 'local'",
                        [],
                        |row| row.get::<_, i64>(0),
                    )
                    .unwrap_or(0) as usize;
                (code, rev, count)
            }
            Err(_) => ("---".to_string(), 0, 0),
        };

        let port = if guard.running {
            guard.active_port
        } else {
            guard.config.port
        };
        let local_urls = detect_lan_ipv4s()
            .into_iter()
            .map(|ip| format!("http://{ip}:{port}"))
            .collect();

        SyncServerStatus {
            enabled: guard.config.enabled,
            running: guard.running,
            port,
            data_dir: data_dir_str,
            default_data_dir: default_dir,
            is_custom_data_dir: is_custom,
            db_bytes,
            local_urls,
            pair_code,
            host_name: host_machine_name(),
            current_rev,
            paired_devices_count,
            last_error: guard.last_error.clone(),
        }
    }
}

#[tauri::command]
pub fn get_sync_server_status(state: tauri::State<'_, SyncServerManager>) -> SyncServerStatus {
    state.status()
}

#[tauri::command]
pub async fn configure_sync_server(
    state: tauri::State<'_, SyncServerManager>,
    enabled: bool,
    data_dir: Option<String>,
    port: Option<u16>,
) -> Result<SyncServerStatus, String> {
    let current = {
        let guard = state.inner.lock().unwrap();
        guard.config.clone()
    };
    let next_cfg = SyncServerConfig {
        enabled,
        data_dir: match data_dir {
            Some(ref d) if d.trim().is_empty() => None,
            Some(d) => Some(d),
            None => current.data_dir,
        },
        port: port.filter(|p| *p >= 1024).unwrap_or(current.port),
    };
    Ok(state.apply_config(next_cfg).await)
}

#[tauri::command]
pub fn regenerate_pair_code(
    state: tauri::State<'_, SyncServerManager>,
) -> Result<SyncServerStatus, String> {
    state.regenerate_pair_code()
}

#[tauri::command]
pub async fn select_sync_data_dir() -> Option<String> {
    crate::select_folder().await
}

#[tauri::command]
pub fn sync_desktop_with_vault(
    state: tauri::State<'_, SyncServerManager>,
    request: SyncRequest,
) -> Result<SyncResponse, String> {
    state.sync_local_desktop(request)
}

#[cfg(test)]
mod tests {
    use super::*;
    use axum::http::HeaderValue;

    fn temp_vault_dir(name: &str) -> PathBuf {
        let base = std::env::temp_dir().join(format!("switch_sync_test_{name}_{}", now_millis()));
        let _ = fs::create_dir_all(&base);
        base
    }

    #[test]
    fn pair_and_delta_sync_with_tombstones() {
        let dir = temp_vault_dir("pair_sync");
        let conn = open_vault_db(&dir).unwrap();
        let code = get_meta_value(&conn, "pair_code").unwrap().unwrap();
        drop(conn);

        let token = verify_pair_and_issue_token(&dir, &code, "phone_1", "Pixel").unwrap();
        let mut headers = HeaderMap::new();
        headers.insert(
            header::AUTHORIZATION,
            HeaderValue::from_str(&format!("Bearer {token}")).unwrap(),
        );
        assert_eq!(
            authenticate_request(&dir, &headers, None).as_deref(),
            Some("local")
        );

        // Phone logs a task offline on the roof
        let (res1, mutated1) = merge_sync_request(
            &dir,
            "local",
            SyncRequest {
                last_pulled_rev: 0,
                changes: vec![SyncChangeRecord {
                    kind: "task".into(),
                    id: "t1".into(),
                    updated_at: 1000,
                    deleted_at: None,
                    origin_device_id: Some("phone_1".into()),
                    rev: None,
                    payload: serde_json::json!({ "id": "t1", "title": "Roof Workout", "completed": false }),
                }],
            },
        )
        .unwrap();
        assert!(mutated1);
        assert_eq!(res1.current_rev, 1);
        assert_eq!(res1.changes.len(), 1);

        // PC marks task done later (updated_at = 2000), phone tries stale edit (1500)
        let (res2, mutated2) = merge_sync_request(
            &dir,
            "local",
            SyncRequest {
                last_pulled_rev: 1,
                changes: vec![SyncChangeRecord {
                    kind: "task".into(),
                    id: "t1".into(),
                    updated_at: 2000,
                    deleted_at: None,
                    origin_device_id: Some("pc_1".into()),
                    rev: None,
                    payload: serde_json::json!({ "id": "t1", "title": "Roof Workout", "completed": true }),
                }],
            },
        )
        .unwrap();
        assert!(mutated2);
        assert_eq!(res2.current_rev, 2);

        let (res3, mutated3) = merge_sync_request(
            &dir,
            "local",
            SyncRequest {
                last_pulled_rev: 1,
                changes: vec![SyncChangeRecord {
                    kind: "task".into(),
                    id: "t1".into(),
                    updated_at: 1500,
                    deleted_at: None,
                    origin_device_id: Some("phone_1".into()),
                    rev: None,
                    payload: serde_json::json!({ "id": "t1", "title": "Stale Edit", "completed": false }),
                }],
            },
        )
        .unwrap();
        assert!(!mutated3);
        assert_eq!(res3.current_rev, 2);
        assert_eq!(res3.changes[0].payload["completed"], serde_json::json!(true));

        // Tombstone propagation deletes task
        let (res4, mutated4) = merge_sync_request(
            &dir,
            "local",
            SyncRequest {
                last_pulled_rev: 2,
                changes: vec![SyncChangeRecord {
                    kind: "task".into(),
                    id: "t1".into(),
                    updated_at: 3000,
                    deleted_at: Some(3000),
                    origin_device_id: Some("phone_1".into()),
                    rev: None,
                    payload: serde_json::Value::Null,
                }],
            },
        )
        .unwrap();
        assert!(mutated4);
        assert_eq!(res4.changes[0].deleted_at, Some(3000));

        let _ = fs::remove_dir_all(&dir);
    }

    #[test]
    fn accepts_long_song_play_ids_but_still_rejects_oversized_ones() {
        let dir = temp_vault_dir("long_song_id");
        let long_id = format!("song_{}", "a".repeat(300));

        let (resp, mutated) = merge_sync_request(
            &dir,
            "local",
            SyncRequest {
                last_pulled_rev: 0,
                changes: vec![SyncChangeRecord {
                    kind: "songPlay".into(),
                    id: long_id.clone(),
                    updated_at: 1000,
                    deleted_at: None,
                    origin_device_id: Some("pc_1".into()),
                    rev: None,
                    payload: serde_json::json!({ "songId": long_id, "playCount": 1 }),
                }],
            },
        )
        .unwrap();
        assert!(mutated);
        assert_eq!(resp.current_rev, 1);
        assert_eq!(resp.changes.len(), 1);
        assert_eq!(resp.changes[0].id, long_id);

        let oversized = "x".repeat(MAX_ENTITY_ID_LEN + 1);
        let err = merge_sync_request(
            &dir,
            "local",
            SyncRequest {
                last_pulled_rev: 1,
                changes: vec![SyncChangeRecord {
                    kind: "songPlay".into(),
                    id: oversized,
                    updated_at: 2000,
                    deleted_at: None,
                    origin_device_id: Some("pc_1".into()),
                    rev: None,
                    payload: serde_json::json!({ "playCount": 1 }),
                }],
            },
        )
        .unwrap_err();
        assert!(err.contains("invalid sync entity id"));

        let _ = fs::remove_dir_all(&dir);
    }

    #[test]
    fn flags_clients_ahead_of_a_reset_vault() {
        let dir = temp_vault_dir("vault_reset");
        let (first, mutated) = merge_sync_request(
            &dir,
            "local",
            SyncRequest {
                last_pulled_rev: 0,
                changes: vec![SyncChangeRecord {
                    kind: "subject".into(),
                    id: "s1".into(),
                    updated_at: 1000,
                    deleted_at: None,
                    origin_device_id: Some("pc_1".into()),
                    rev: None,
                    payload: serde_json::json!({ "id": "s1", "name": "Physics" }),
                }],
            },
        )
        .unwrap();
        assert!(mutated);
        assert_eq!(first.current_rev, 1);
        assert!(!first.vault_reset);

        let (stale, mutated) = merge_sync_request(
            &dir,
            "local",
            SyncRequest {
                last_pulled_rev: 50,
                changes: vec![],
            },
        )
        .unwrap();
        assert!(!mutated);
        assert_eq!(stale.current_rev, 1);
        assert!(stale.vault_reset);

        let (current, _) = merge_sync_request(
            &dir,
            "local",
            SyncRequest {
                last_pulled_rev: 1,
                changes: vec![],
            },
        )
        .unwrap();
        assert!(!current.vault_reset);

        let _ = fs::remove_dir_all(&dir);
    }

    #[test]
    fn accounts_isolate_users() {
        let dir = temp_vault_dir("accounts");
        let (u1, _) = register_user_and_issue_token(&dir, "abid", "secret123", "d1", "Phone").unwrap();
        let (u2, _) = register_user_and_issue_token(&dir, "alice", "secret456", "d2", "Laptop").unwrap();
        assert_ne!(u1, u2);

        merge_sync_request(
            &dir,
            &u1,
            SyncRequest {
                last_pulled_rev: 0,
                changes: vec![SyncChangeRecord {
                    kind: "task".into(),
                    id: "private_1".into(),
                    updated_at: 100,
                    deleted_at: None,
                    origin_device_id: Some("d1".into()),
                    rev: None,
                    payload: serde_json::json!({ "id": "private_1", "title": "Abid only" }),
                }],
            },
        )
        .unwrap();

        let (u2_res, _) = merge_sync_request(
            &dir,
            &u2,
            SyncRequest {
                last_pulled_rev: 0,
                changes: vec![],
            },
        )
        .unwrap();
        assert!(u2_res.changes.is_empty());

        let (login_u1, _) =
            login_user_and_issue_token(&dir, "abid", "secret123", "d3", "PC").unwrap();
        assert_eq!(login_u1, u1);
        assert!(login_user_and_issue_token(&dir, "abid", "wrong", "d3", "PC").is_err());

        let _ = fs::remove_dir_all(&dir);
    }
}
