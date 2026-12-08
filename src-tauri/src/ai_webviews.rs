//! Embedded AI chat panes.
//!
//! Qwen and DeepSeek do not offer a public OAuth flow for third-party desktop
//! apps, so the AI tab hosts their real web apps in child webviews. The user
//! signs in normally and WebKit keeps the session in the app's persistent web
//! context. We never see or store their password.
//!
//! Security notes:
//! - URLs are hard-coded; the frontend can only select a known provider.
//! - Navigation is restricted to HTTPS (plus the initial about:blank).
//! - Popups, permission requests, and downloads are denied.
//! - Bounds are clamped and validated before reaching the windowing layer.

use serde::{Deserialize, Serialize};
use std::fs;
use std::sync::Mutex;
use tauri::{
    AppHandle, LogicalPosition, LogicalSize, Manager, Position, Rect, Size, WebviewUrl,
    webview::{NewWindowResponse, PermissionResponse, WebviewBuilder},
};
use url::Url;

const QWEN_LABEL: &str = "ai-qwen";
const DEEPSEEK_LABEL: &str = "ai-deepseek";
const QWEN_URL: &str = "https://chat.qwen.ai/";
const DEEPSEEK_URL: &str = "https://chat.deepseek.com/";

const MAX_PROMPT_CHARS: usize = 16_000;
const MAX_PANE_DIMENSION: f64 = 12_000.0;

/// Key used to stash the pane layer on the GTK window. GTK objects (and this
/// layer) are main-thread only, so it is not stored in Tauri managed state.
#[cfg(target_os = "linux")]
const PANE_LAYER_DATA: &str = "swiitch-ai-pane-layer";

/// Serializes lazy child-webview creation so two rapid sync calls cannot try to
/// create the same label twice.
#[derive(Default)]
pub struct AiPaneManager {
    creating: Mutex<()>,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AiPaneBounds {
    provider: String,
    x: f64,
    y: f64,
    width: f64,
    height: f64,
    visible: bool,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct AiPaneSyncResult {
    qwen: bool,
    deepseek: bool,
}

fn provider_target(provider: &str) -> Result<(&'static str, Url), String> {
    let (label, raw) = match provider {
        "qwen" => (QWEN_LABEL, QWEN_URL),
        "deepseek" => (DEEPSEEK_LABEL, DEEPSEEK_URL),
        _ => return Err(format!("unknown AI provider: {provider}")),
    };
    let url = raw.parse::<Url>().map_err(|e| e.to_string())?;
    Ok((label, url))
}

fn sanitize_bounds(pane: &AiPaneBounds) -> Result<Rect, String> {
    let values = [pane.x, pane.y, pane.width, pane.height];
    if values.iter().any(|v| !v.is_finite()) {
        return Err("AI pane bounds must be finite".into());
    }
    if pane.width < 1.0 || pane.height < 1.0 {
        return Err("AI pane bounds must be positive".into());
    }
    if pane.width > MAX_PANE_DIMENSION || pane.height > MAX_PANE_DIMENSION {
        return Err("AI pane bounds are too large".into());
    }

    // Keep the child webview inside a generous window-sized region. The
    // frontend sends client-area coordinates, so negative values only happen
    // during teardown or transient layout states.
    let x = pane.x.max(0.0);
    let y = pane.y.max(0.0);
    Ok(Rect {
        position: Position::Logical(LogicalPosition::new(x, y)),
        size: Size::Logical(LogicalSize::new(pane.width, pane.height)),
    })
}

/// Wraps the window's content in a GtkOverlay and adds a full-size GtkFixed
/// pane layer above it.
///
/// Tauri's `Window::add_child` on Linux packs child webviews into the window's
/// default GtkBox, which splits the window vertically between the app UI and
/// each AI pane. The fixed layer positions the panes at exact CSS-pixel bounds
/// without affecting the app layout. Marking the layer pass-through keeps
/// clicks outside the panes going to the main webview.
#[cfg(target_os = "linux")]
pub fn setup_pane_layer(app: &AppHandle) -> Result<(), String> {
    use gtk::prelude::*;

    let window = app
        .get_window("main")
        .ok_or_else(|| "main window not found".to_string())?;

    let (tx, rx) = std::sync::mpsc::channel();
    window
        .clone()
        .run_on_main_thread(move || {
            let result = (|| -> Result<(), String> {
                let gtk_window = window.gtk_window().map_err(|e| e.to_string())?;
                if unsafe { gtk_window.data::<gtk::Fixed>(PANE_LAYER_DATA) }.is_some() {
                    return Ok(());
                }

                let vbox = window.default_vbox().map_err(|e| e.to_string())?;
                if vbox.parent().is_none() {
                    return Err("main window content box is not attached".into());
                }

                let overlay = gtk::Overlay::new();
                gtk_window.remove(&vbox);
                overlay.add(&vbox);

                let layer = gtk::Fixed::new();
                layer.set_halign(gtk::Align::Fill);
                layer.set_valign(gtk::Align::Fill);
                layer.set_hexpand(true);
                layer.set_vexpand(true);
                overlay.add_overlay(&layer);
                // The layer covers the whole window so it can position panes
                // anywhere, but it must not intercept clicks meant for the app.
                // Pass-through applies to the layer itself; the pane widgets
                // keep their own windows and stay interactive.
                overlay.set_overlay_pass_through(&layer, true);

                gtk_window.add(&overlay);
                overlay.show_all();

                unsafe { gtk_window.set_data(PANE_LAYER_DATA, layer) };
                Ok(())
            })();
            let _ = tx.send(result);
        })
        .map_err(|e| e.to_string())?;

    rx.recv_timeout(std::time::Duration::from_secs(10))
        .map_err(|_| "AI pane layer setup did not complete".to_string())?
}

/// Reparents a pane into the pane layer (once) and applies its bounds.
#[cfg(target_os = "linux")]
fn place_pane(webview: &tauri::Webview, rect: Rect, visible: bool) -> Result<(), String> {
    let (x, y) = match rect.position {
        Position::Logical(p) => (
            p.x.round().clamp(0.0, i32::MAX as f64) as i32,
            p.y.round().clamp(0.0, i32::MAX as f64) as i32,
        ),
        Position::Physical(_) => {
            return Err("AI pane bounds must be logical on Linux".into());
        }
    };
    let (width, height) = match rect.size {
        Size::Logical(s) => (
            s.width.round().clamp(1.0, i32::MAX as f64) as i32,
            s.height.round().clamp(1.0, i32::MAX as f64) as i32,
        ),
        Size::Physical(_) => {
            return Err("AI pane size must be logical on Linux".into());
        }
    };

    let (tx, rx) = std::sync::mpsc::channel();
    webview
        .with_webview(move |platform| {
            use gtk::prelude::*;

            let result = (|| -> Result<(), String> {
                let pane = platform.inner();
                let toplevel = pane
                    .toplevel()
                    .and_then(|w| w.downcast::<gtk::Window>().ok())
                    .ok_or_else(|| "AI pane has no parent window".to_string())?;
                let layer = unsafe { toplevel.data::<gtk::Fixed>(PANE_LAYER_DATA) }
                    .ok_or_else(|| "AI pane layer is not ready".to_string())?;
                let layer = unsafe { layer.as_ref() };

                let layer_widget = layer.clone().upcast::<gtk::Widget>();
                if pane.parent().as_ref() != Some(&layer_widget) {
                    if let Some(parent) = pane.parent() {
                        if let Some(container) = parent.downcast_ref::<gtk::Container>() {
                            container.remove(&pane);
                        }
                    }
                    layer.put(&pane, x, y);
                }

                pane.set_size_request(width, height);
                layer.move_(&pane, x, y);

                if visible {
                    pane.show_all();
                } else {
                    pane.hide();
                }
                Ok(())
            })();
            let _ = tx.send(result);
        })
        .map_err(|e| e.to_string())?;

    rx.recv_timeout(std::time::Duration::from_secs(5))
        .map_err(|_| "AI pane placement did not complete".to_string())?
}

fn create_pane(
    app: &AppHandle,
    label: &'static str,
    url: Url,
    rect: Rect,
    visible: bool,
) -> Result<(), String> {
    let main = app
        .get_window("main")
        .ok_or_else(|| "main window not found".to_string())?;

    let mut builder = WebviewBuilder::new(label, WebviewUrl::External(url))
        .focused(false)
        .on_navigation(|url| url.scheme() == "https" || url.as_str() == "about:blank")
        .on_new_window(|_, _| NewWindowResponse::Deny)
        .on_permission_request(|_, _| PermissionResponse::Deny)
        .on_download(|_, _| false);

    // Give the AI sites their own persistent cookie/storage jar. This keeps
    // third-party web storage away from the app's own localStorage and makes
    // the sign-in location predictable for the user.
    if let Ok(base) = app.path().app_local_data_dir() {
        let dir = base.join("ai-webview");
        if fs::create_dir_all(&dir).is_ok() {
            builder = builder.data_directory(dir);
        }
    }

    // The child is created at a 1x1 placeholder, then immediately moved into
    // the window overlay so it never takes space from the app layout.
    let webview = main
        .add_child(
            builder,
            LogicalPosition::new(0.0, 0.0),
            LogicalSize::new(1.0, 1.0),
        )
        .map_err(|e| format!("failed to create {label} webview: {e}"))?;

    #[cfg(target_os = "linux")]
    place_pane(&webview, rect, visible)?;

    #[cfg(not(target_os = "linux"))]
    {
        let _ = (rect, visible);
    }

    Ok(())
}

/// Creates (if needed), positions, and shows/hides the embedded AI panes.
#[tauri::command]
pub async fn ai_pane_sync(
    app: AppHandle,
    manager: tauri::State<'_, AiPaneManager>,
    panes: Vec<AiPaneBounds>,
) -> Result<AiPaneSyncResult, String> {
    if panes.len() > 2 {
        return Err("at most two AI panes are supported".into());
    }

    let mut result = AiPaneSyncResult {
        qwen: false,
        deepseek: false,
    };

    // Hold the creation lock only while creating/looking up handles. Bounds and
    // visibility calls are idempotent and cheap.
    let _guard = manager
        .creating
        .lock()
        .map_err(|_| "AI pane manager lock poisoned".to_string())?;

    for pane in &panes {
        let (label, url) = provider_target(&pane.provider)?;
        let rect = sanitize_bounds(pane)?;

        if app.get_webview(label).is_none() {
            create_pane(&app, label, url, rect, pane.visible)?;
        }

        let webview = app
            .get_webview(label)
            .ok_or_else(|| format!("{label} webview not found after creation"))?;

        #[cfg(target_os = "linux")]
        place_pane(&webview, rect, pane.visible)?;

        #[cfg(not(target_os = "linux"))]
        {
            webview.set_bounds(rect).map_err(|e| e.to_string())?;
            if pane.visible {
                webview.show().map_err(|e| e.to_string())?;
            } else {
                webview.hide().map_err(|e| e.to_string())?;
            }
        }

        match pane.provider.as_str() {
            "qwen" => result.qwen = true,
            "deepseek" => result.deepseek = true,
            _ => {}
        }
    }

    Ok(result)
}

#[tauri::command]
pub async fn ai_pane_reload(app: AppHandle, provider: String) -> Result<(), String> {
    let (label, _) = provider_target(&provider)?;
    let webview = app
        .get_webview(label)
        .ok_or_else(|| "AI pane has not been opened yet".to_string())?;
    webview.reload().map_err(|e| e.to_string())
}

/// Clears the site's cookies and origin storage, then reloads it. Scoped to the
/// pane's own origin; the rest of the app's localStorage is untouched.
#[tauri::command]
pub async fn ai_pane_clear_session(app: AppHandle, provider: String) -> Result<(), String> {
    let (label, url) = provider_target(&provider)?;
    let webview = app
        .get_webview(label)
        .ok_or_else(|| "AI pane has not been opened yet".to_string())?;

    let _ = webview.eval(
        "try { localStorage.clear(); sessionStorage.clear(); \
         if (indexedDB.databases) { indexedDB.databases().then((dbs) => dbs.forEach((db) => db.name && indexedDB.deleteDatabase(db.name))).catch(() => {}); } } catch (e) {}",
    );

    // `cookies()` returns the whole shared cookie store, so only delete the
    // provider's own domains. Otherwise signing out of Qwen would also sign
    // the user out of DeepSeek.
    let root_domain = match provider.as_str() {
        "qwen" => "qwen.ai",
        "deepseek" => "deepseek.com",
        _ => return Err("unknown AI provider".into()),
    };
    if let Ok(cookies) = webview.cookies() {
        for cookie in cookies {
            let domain = cookie.domain().unwrap_or_default().trim_start_matches('.');
            if domain == root_domain || domain.ends_with(&format!(".{root_domain}")) {
                let _ = webview.delete_cookie(cookie);
            }
        }
    }

    webview.navigate(url).map_err(|e| e.to_string())
}

fn fill_script(prompt: &str, send: bool) -> String {
    let prompt_json = serde_json::to_string(prompt).unwrap_or_else(|_| "\"\"".into());
    let send_json = if send { "true" } else { "false" };
    format!(
        r#"(() => {{
  const prompt = {prompt_json};
  const shouldSend = {send_json};
  const visible = (el) => {{
    if (!el) return false;
    const r = el.getBoundingClientRect();
    const s = getComputedStyle(el);
    return r.width > 20 && r.height > 10 && s.visibility !== 'hidden' && s.display !== 'none';
  }};
  const candidates = Array.from(document.querySelectorAll('textarea, [contenteditable="true"], [role="textbox"]')).filter(visible);
  candidates.sort((a, b) => b.getBoundingClientRect().bottom - a.getBoundingClientRect().bottom);
  const el = candidates[0];
  if (!el) return 'no-input';
  el.focus();
  if (el.tagName === 'TEXTAREA' || el.tagName === 'INPUT') {{
    const proto = el.tagName === 'TEXTAREA' ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
    const setter = Object.getOwnPropertyDescriptor(proto, 'value')?.set;
    if (setter) setter.call(el, prompt); else el.value = prompt;
    el.dispatchEvent(new Event('input', {{ bubbles: true }}));
    el.dispatchEvent(new Event('change', {{ bubbles: true }}));
  }} else {{
    const sel = window.getSelection();
    const range = document.createRange();
    range.selectNodeContents(el);
    sel.removeAllRanges();
    sel.addRange(range);
    document.execCommand('insertText', false, prompt);
    el.dispatchEvent(new InputEvent('input', {{ bubbles: true, data: prompt, inputType: 'insertText' }}));
  }}
  if (!shouldSend) return 'filled';
  setTimeout(() => {{
    const buttons = Array.from(document.querySelectorAll('button, [role="button"]')).filter(visible);
    let send = buttons.find((b) => /^(send|发送|提交)$/i.test(((b.getAttribute('aria-label') || '') + ' ' + (b.textContent || '')).trim()));
    if (!send) {{
      const r = el.getBoundingClientRect();
      const near = buttons
        .map((b) => ({{ b, r: b.getBoundingClientRect() }}))
        .filter((x) => x.r.top >= r.top - 80 && x.r.top <= r.bottom + 100 && x.r.left >= r.right - 140)
        .sort((a, b) => a.r.left - b.r.left);
      if (near.length) send = near[near.length - 1].b;
    }}
    if (send && !send.disabled && send.getAttribute('aria-disabled') !== 'true') {{
      send.click();
    }} else {{
      ['keydown', 'keyup'].forEach((type) => el.dispatchEvent(new KeyboardEvent(type, {{ key: 'Enter', code: 'Enter', keyCode: 13, which: 13, bubbles: true }})));
    }}
  }}, 150);
  return 'ok';
}})();"#
    )
}

/// Fills the pane's composer with the prompt. When `send` is true, a
/// best-effort click/Enter is dispatched. Site redesigns can break auto-send;
/// the frontend labels it as experimental and the prompt stays in the box.
#[tauri::command]
pub async fn ai_pane_fill_prompt(
    app: AppHandle,
    provider: String,
    prompt: String,
    send: bool,
) -> Result<(), String> {
    let (label, _) = provider_target(&provider)?;
    if prompt.chars().count() > MAX_PROMPT_CHARS {
        return Err("prompt is too long".into());
    }
    let webview = app
        .get_webview(label)
        .ok_or_else(|| "AI pane has not been opened yet".to_string())?;
    webview
        .eval(fill_script(&prompt, send))
        .map_err(|e| e.to_string())
}

#[cfg(test)]
mod tests {
    use super::*;

    fn pane(provider: &str, width: f64, height: f64) -> AiPaneBounds {
        AiPaneBounds {
            provider: provider.into(),
            x: 10.0,
            y: 20.0,
            width,
            height,
            visible: true,
        }
    }

    #[test]
    fn only_known_providers_are_allowed() {
        assert!(provider_target("qwen").is_ok());
        assert!(provider_target("deepseek").is_ok());
        assert!(provider_target("https://evil.example").is_err());
        assert!(provider_target("").is_err());
    }

    #[test]
    fn bounds_are_clamped_and_validated() {
        let rect = sanitize_bounds(&pane("qwen", 640.0, 480.0)).unwrap();
        assert!(matches!(rect.position, Position::Logical(_)));
        assert!(sanitize_bounds(&pane("qwen", 0.0, 480.0)).is_err());
        assert!(sanitize_bounds(&pane("qwen", 640.0, f64::NAN)).is_err());
        assert!(sanitize_bounds(&pane("qwen", MAX_PANE_DIMENSION + 1.0, 480.0)).is_err());
    }

    #[test]
    fn prompt_is_escaped_as_json() {
        let script = fill_script("hello \"world\"\n</script>", false);
        assert!(script.contains("const shouldSend = false;"));
        assert!(script.contains(r#"hello \"world\"\n</script>"#));
        assert!(!script.contains("\n</script>"));
    }
}
