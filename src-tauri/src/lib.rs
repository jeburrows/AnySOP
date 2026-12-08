// The Rust side is intentionally thin: it hosts the window and the dialog/fs/opener plugins,
// and hands .anysop files opened from the OS (double-click, "Open with", drop on the app icon)
// to the frontend. Screenshots are taken with the OS's own tools and pasted into the editor.
use std::path::PathBuf;
use std::sync::Mutex;
use tauri::{Emitter, Manager};
use tauri_plugin_fs::FsExt;

/// Project files the OS asked us to open, waiting for the frontend to pick them up.
#[derive(Default)]
struct Opened(Mutex<Vec<String>>);

fn is_project(p: &std::path::Path) -> bool {
    p.extension()
        .and_then(|e| e.to_str())
        .map(|e| matches!(e.to_ascii_lowercase().as_str(), "anysop" | "sopit"))
        .unwrap_or(false)
}

/// Remember project files to open, let the frontend read them, and tell it there is something to pick up.
fn queue_opened(app: &tauri::AppHandle, paths: Vec<PathBuf>) {
    let mut added = false;
    for p in paths.into_iter().filter(|p| is_project(p) && p.is_file()) {
        // the frontend reads (and later saves to) this exact file, so allow it in the fs scope
        if app.fs_scope().allow_file(&p).is_err() {
            continue;
        }
        app.state::<Opened>().0.lock().unwrap().push(p.to_string_lossy().into_owned());
        added = true;
    }
    if added {
        let _ = app.emit("open-file", ());
    }
}

#[tauri::command]
fn take_opened_files(state: tauri::State<Opened>) -> Vec<String> {
    std::mem::take(&mut *state.0.lock().unwrap())
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let app = tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_fs::init())
        .plugin(tauri_plugin_opener::init())
        .manage(Opened::default())
        .invoke_handler(tauri::generate_handler![take_opened_files])
        .setup(|app| {
            // Windows and Linux pass the file as a command-line argument
            queue_opened(app.handle(), std::env::args_os().skip(1).map(PathBuf::from).collect());
            Ok(())
        })
        .build(tauri::generate_context!())
        .expect("error while building AnySOP");

    app.run(|_app, _event| {
        // macOS delivers opened files as an event, including the one that launched the app
        #[cfg(any(target_os = "macos", target_os = "ios"))]
        if let tauri::RunEvent::Opened { urls } = _event {
            queue_opened(_app, urls.into_iter().filter_map(|u| u.to_file_path().ok()).collect());
        }
    });
}
