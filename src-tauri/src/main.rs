// Prevents additional console window on Windows in release, DO NOT REMOVE!!
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use std::sync::Arc;
use tauri::{
    menu::{Menu, MenuItem},
    tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent},
    Emitter, Manager,
};

mod cpu_features;
#[cfg(feature = "native-kokoro")]
mod kokoro;
mod tts;

fn restore_main_window<M: Manager<R>, R: tauri::Runtime>(manager: &M) {
    if let Some(window) = manager.get_webview_window("main") {
        let _ = window.emit("app-restored", ());
        let _ = window.show();
        let _ = window.unminimize();
        let _ = window.set_focus();
    }
}

fn main() {
    let tts_state = Arc::new(tts::TtsState::new());

    tauri::Builder::default()
        .manage(Arc::clone(&tts_state))
        .plugin(
            tauri_plugin_autostart::Builder::new()
                .arg("--autostart")
                .build(),
        )
        .plugin(tauri_plugin_sql::Builder::default().build())
        .plugin(tauri_plugin_fs::init())
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_notification::init())
        .plugin(tauri_plugin_process::init())
        .plugin(tauri_plugin_updater::Builder::new().build())
        .plugin(tauri_plugin_single_instance::init(|app, _args, _cwd| {
            restore_main_window(app);
        }))
        .setup({
            let tts_state = Arc::clone(&tts_state);
            move |app| {
                if let Ok(app_data_dir) = app.path().app_data_dir() {
                    let tts_dir = app_data_dir.join("tts");
                    tauri::async_runtime::block_on(tts_state.set_model_dir(tts_dir));
                }

                let is_autostart = std::env::args().any(|arg| arg == "--autostart");
                if let Some(window) = app.get_webview_window("main") {
                    if !is_autostart {
                        let _ = window.show();
                        let _ = window.set_focus();
                    }
                }

                let open_i =
                    MenuItem::with_id(app, "open", "Abrir Asistente (ELA)", true, None::<&str>)?;
                let quit_i = MenuItem::with_id(app, "quit", "Salir de ELA", true, None::<&str>)?;
                let menu = Menu::with_items(app, &[&open_i, &quit_i])?;

                let mut tray_builder = TrayIconBuilder::new()
                    .menu(&menu)
                    .show_menu_on_left_click(false)
                    .on_menu_event(|app, event| match event.id.as_ref() {
                        "open" => {
                            restore_main_window(app);
                        }
                        "quit" => {
                            app.exit(0);
                        }
                        _ => {}
                    })
                    .on_tray_icon_event(|tray, event| {
                        if let TrayIconEvent::Click {
                            button: MouseButton::Left,
                            button_state: MouseButtonState::Up,
                            ..
                        } = event
                        {
                            restore_main_window(tray.app_handle());
                        }
                    });

                if let Some(icon) = app.default_window_icon() {
                    tray_builder = tray_builder.icon(icon.clone());
                }

                let _ = tray_builder.build(app)?;

                Ok(())
            }
        })
        .on_window_event({
            let tts_state = Arc::clone(&tts_state);
            move |window, event| {
                if let tauri::WindowEvent::CloseRequested { api, .. } = event {
                    let _ = window.emit("app-closed-to-tray", ());
                    let _ = window.hide();
                    api.prevent_close();

                    // Schedule ONNX session unload after 180s idle while hidden in system tray
                    let win_clone = window.clone();
                    let state_clone = Arc::clone(&tts_state);
                    tauri::async_runtime::spawn(async move {
                        tokio::time::sleep(std::time::Duration::from_secs(180)).await;
                        let is_hidden = !win_clone.is_visible().unwrap_or(true);
                        if is_hidden && state_clone.last_used_elapsed_ms() >= 180_000 {
                            state_clone.unload_engine().await;
                        }
                    });
                }
            }
        })
        .invoke_handler(tauri::generate_handler![
            tts::kokoro_is_ready,
            tts::kokoro_init,
            tts::kokoro_stop,
            tts::kokoro_unload,
            tts::kokoro_get_diagnostics,
            tts::kokoro_synthesize_stream,
            tts::kokoro_get_voices,
            tts::get_build_target,
            tts::get_cpu_capabilities,
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
