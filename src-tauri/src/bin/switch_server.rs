//! Standalone Sync Vault server binary for always-on VPS / home server deployment.
//!
//! Uses `SWITCH_DATA_DIR` (defaults to `~/.config/swiitch-remasterd/vault`) and
//! `SWITCH_PORT` (defaults to `8787`).

#[cfg(not(any(target_os = "android", target_os = "ios")))]
#[tokio::main]
async fn main() {
    if let Err(err) = swiitch_remasterd_lib::run_standalone_sync_server().await {
        eprintln!("Switch Sync Vault error: {err}");
        std::process::exit(1);
    }
}

#[cfg(any(target_os = "android", target_os = "ios"))]
fn main() {}
