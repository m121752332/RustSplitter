mod browser;
mod commands;
mod devtools;
mod fonts;
mod help;
mod screenshots;
#[cfg(windows)]
mod snap;
mod snapshot;
mod titlebar;
mod tray;
mod updater;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let builder = tauri::Builder::default();

    // 單一實例：重複開啟時叫回原本的視窗，新的那一份自己結束。必須是第一個註冊的外掛。
    // 開發模式不套用，否則安裝版開著時就不能跑 npm run app。
    #[cfg(desktop)]
    let builder = if tauri::is_dev() {
        builder
    } else {
        builder.plugin(tauri_plugin_single_instance::init(|app, _args, _cwd| {
            tray::show_main(app);
        }))
    };

    let builder = builder
        .plugin(tauri_plugin_clipboard_manager::init())
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_process::init());

    #[cfg(desktop)]
    let builder = builder.plugin(tauri_plugin_updater::Builder::new().build());

    builder
        .on_menu_event(tray::on_menu_event)
        .on_window_event(tray::on_window_event)
        .manage(updater::UpdateState::default())
        .invoke_handler(tauri::generate_handler![
            commands::process,
            commands::paste_text,
            commands::append_text,
            commands::split_text,
            commands::build_sql,
            commands::rust_version,
            devtools::devtools_open,
            fonts::list_fonts,
            help::open_help,
            browser::browser_open,
            browser::browser_set_bounds,
            browser::browser_action,
            browser::browser_url,
            browser::browser_close,
            screenshots::screenshot_capture,
            screenshots::screenshot_folder,
            screenshots::screenshot_list,
            screenshots::screenshot_image,
            screenshots::screenshot_copy,
            screenshots::screenshot_open,
            screenshots::screenshot_reveal,
            screenshots::screenshot_open_folder,
            screenshots::screenshot_delete,
            screenshots::screenshot_delete_month,
            screenshots::screenshot_pick_folder,
            titlebar::set_compact_title_bar,
            titlebar::set_maximize_button,
            tray::tray_set,
            updater::update_size,
            updater::update_download,
            updater::update_cancel,
            updater::update_install,
            updater::update_result
        ])
        .setup(|app| Ok(titlebar::create_main_window(app)?))
        .build(tauri::generate_context!())
        .expect("啟動 RustSplitter 失敗")
        .run(|_app, _event| {
            // macOS：視窗藏起來後，按 Dock 圖示要能叫回來。
            #[cfg(target_os = "macos")]
            if let tauri::RunEvent::Reopen { .. } = _event {
                tray::show_main(_app);
            }
        });
}
