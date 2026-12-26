#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

//! RAMJet Pro — native Windows WebView2 host.
//!
//! A frameless `tao` window hosts a `wry` WebView2 that renders the
//! single-file React UI embedded from `frontend/dist/index.html`.
//!
//! The page sends JSON with `window.ipc.postMessage(JSON.stringify({ cmd }))`.
//! Rust replies by evaluating `window.__RAMJET_EVENT__(payload)`.

mod core;

use std::sync::{Arc, Mutex};
use std::time::{SystemTime, UNIX_EPOCH};

use serde::Deserialize;
use serde_json::{json, Value};
use tao::{
    dpi::LogicalSize,
    event::{Event, WindowEvent},
    event_loop::{ControlFlow, EventLoopBuilder, EventLoopProxy},
    window::WindowBuilder,
};
use wry::{http::Request, WebView, WebViewBuilder};

use core::bloatware::{close_bloatware_processes, scan_bloatware};
use core::memory::{get_memory_stats, trim_all_working_sets};
use core::types::{AppConfig, BloatCategory, CleanReport};

/// Built frontend. Relative to `host/src/main.rs` this is
/// `ramjet-web/frontend/dist/index.html`.
const FRONTEND_HTML: &str = include_str!("../../frontend/dist/index.html");

#[derive(Debug, Clone, Copy)]
enum UserEvent {
    Drag,
    Minimize,
    Close,
    /// Deliver IPC replies that were queued by the webview handler.
    Flush,
}

#[derive(Debug, Deserialize)]
struct IpcCommand {
    cmd: String,
    #[serde(default, alias = "pids")]
    close_pids: Vec<u32>,
    #[serde(default)]
    trim_working_sets: Option<bool>,
    #[serde(default, alias = "enabled_categories")]
    categories: Option<Vec<BloatCategory>>,
}

struct HostState {
    config: AppConfig,
    clean_count: u32,
}

fn state_payload(state: &HostState) -> Value {
    let stats = get_memory_stats();
    let bloatware = scan_bloatware(&state.config.enabled_categories);
    json!({
        "type": "state",
        "stats": stats,
        "bloatware": bloatware,
        "config": state.config,
    })
}

fn timestamp_label(n: u32) -> String {
    let secs = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_secs())
        .unwrap_or(0);
    let minutes = (secs / 60) % (24 * 60);
    format!("Clean #{n} · {:02}:{:02} UTC", minutes / 60, minutes % 60)
}

fn clean_payload(state: &mut HostState, close_pids: &[u32], trim: bool) -> Value {
    let before = get_memory_stats();

    let (closed_bloat_count, closed_names) = if close_pids.is_empty() {
        (0, Vec::new())
    } else {
        close_bloatware_processes(close_pids)
    };

    let trimmed_processes = if trim { trim_all_working_sets() } else { 0 };

    if trim || closed_bloat_count > 0 {
        std::thread::sleep(std::time::Duration::from_millis(250));
    }

    let after = get_memory_stats();
    let freed_mb = before.used_mb.saturating_sub(after.used_mb);

    state.clean_count = state.clean_count.saturating_add(1);
    let report = CleanReport {
        before_used_mb: before.used_mb,
        after_used_mb: after.used_mb,
        freed_mb,
        trimmed_processes,
        closed_bloat_count,
        closed_names,
        timestamp_label: timestamp_label(state.clean_count),
    };

    let bloatware = scan_bloatware(&state.config.enabled_categories);
    json!({
        "type": "clean_result",
        "report": report,
        "stats": after,
        "bloatware": bloatware,
    })
}

fn emit(webview: &WebView, payload: &Value) {
    let json = payload
        .to_string()
        .replace('\u{2028}', "\\u2028")
        .replace('\u{2029}', "\\u2029");
    let script = format!(
        "(function(){{try{{if(typeof window.__RAMJET_EVENT__==='function'){{window.__RAMJET_EVENT__({json});}}}}catch(e){{console.error(e);}}}})();"
    );
    let _ = webview.evaluate_script(&script);
}

/// Returns a JSON payload to send back to the page, if any.
fn handle_ipc(
    body: &str,
    state: &Arc<Mutex<HostState>>,
    proxy: &EventLoopProxy<UserEvent>,
) -> Option<Value> {
    let parsed: IpcCommand = match serde_json::from_str(body) {
        Ok(cmd) => cmd,
        Err(_) => {
            return Some(json!({
                "type": "error",
                "message": "invalid command",
            }));
        }
    };

    match parsed.cmd.as_str() {
        "get_state" | "refresh" | "init" | "poll" => {
            let guard = state.lock().unwrap_or_else(|e| e.into_inner());
            Some(state_payload(&guard))
        }
        "clean" | "clean_now" | "boost" => {
            let mut guard = state.lock().unwrap_or_else(|e| e.into_inner());
            let trim = parsed
                .trim_working_sets
                .unwrap_or(guard.config.trim_working_sets);
            Some(clean_payload(&mut guard, &parsed.close_pids, trim))
        }
        "rescan" | "scan_bloatware" | "get_bloatware" => {
            let mut guard = state.lock().unwrap_or_else(|e| e.into_inner());
            if let Some(cats) = parsed.categories {
                if !cats.is_empty() {
                    guard.config.enabled_categories = cats;
                }
            }
            let bloatware = scan_bloatware(&guard.config.enabled_categories);
            Some(json!({
                "type": "bloatware",
                "bloatware": bloatware,
            }))
        }
        "window_drag" => {
            let _ = proxy.send_event(UserEvent::Drag);
            None
        }
        "window_minimize" => {
            let _ = proxy.send_event(UserEvent::Minimize);
            None
        }
        "window_close" => {
            let _ = proxy.send_event(UserEvent::Close);
            None
        }
        other => Some(json!({
            "type": "error",
            "message": format!("unknown command: {other}"),
        })),
    }
}

fn main() -> wry::Result<()> {
    let event_loop = EventLoopBuilder::<UserEvent>::with_user_event().build();
    let proxy = event_loop.create_proxy();

    let window = WindowBuilder::new()
        .with_title("RAMJet Pro")
        .with_decorations(false)
        .with_inner_size(LogicalSize::new(1060.0, 690.0))
        .with_min_inner_size(LogicalSize::new(900.0, 600.0))
        .build(&event_loop)
        .expect("failed to create RAMJet Pro window");

    let state = Arc::new(Mutex::new(HostState {
        config: AppConfig::default(),
        clean_count: 0,
    }));
    let pending: Arc<Mutex<Vec<Value>>> = Arc::new(Mutex::new(Vec::new()));

    let ipc_state = Arc::clone(&state);
    let ipc_proxy = proxy.clone();
    let ipc_pending = Arc::clone(&pending);

    let builder = WebViewBuilder::new()
        .with_html(FRONTEND_HTML)
        .with_background_color((11, 15, 23, 255))
        .with_devtools(cfg!(debug_assertions))
        .with_ipc_handler(move |req: Request<String>| {
            if let Some(payload) = handle_ipc(req.body(), &ipc_state, &ipc_proxy) {
                ipc_pending
                    .lock()
                    .unwrap_or_else(|e| e.into_inner())
                    .push(payload);
                let _ = ipc_proxy.send_event(UserEvent::Flush);
            }
        });

    #[cfg(windows)]
    let builder = {
        use wry::WebViewBuilderExtWindows;
        builder.with_browser_accelerator_keys(false)
    };

    let webview = builder.build(&window)?;

    event_loop.run(move |event, _, control_flow| {
        *control_flow = ControlFlow::Wait;

        match event {
            Event::UserEvent(UserEvent::Drag) => {
                let _ = window.drag_window();
            }
            Event::UserEvent(UserEvent::Minimize) => {
                window.set_minimized(true);
            }
            Event::UserEvent(UserEvent::Close) => {
                *control_flow = ControlFlow::Exit;
            }
            Event::WindowEvent {
                event: WindowEvent::CloseRequested,
                ..
            } => {
                *control_flow = ControlFlow::Exit;
            }
            _ => {}
        }

        let queued: Vec<Value> = {
            let mut q = pending.lock().unwrap_or_else(|e| e.into_inner());
            std::mem::take(&mut *q)
        };
        for payload in queued {
            emit(&webview, &payload);
        }
    });
}
