mod browser;
mod commands;
mod fonts;
#[cfg(windows)]
mod snap;
mod titlebar;
mod updater;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let builder = tauri::Builder::default()
        .plugin(tauri_plugin_clipboard_manager::init())
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_process::init());

    #[cfg(desktop)]
    let builder = builder.plugin(tauri_plugin_updater::Builder::new().build());

    builder
        .manage(updater::UpdateState::default())
        .invoke_handler(tauri::generate_handler![
            commands::process,
            commands::paste_text,
            commands::append_text,
            commands::split_text,
            commands::build_sql,
            commands::rust_version,
            fonts::list_fonts,
            browser::browser_open,
            browser::browser_set_bounds,
            browser::browser_action,
            browser::browser_url,
            browser::browser_close,
            titlebar::set_compact_title_bar,
            titlebar::set_maximize_button,
            updater::update_size,
            updater::update_download,
            updater::update_cancel,
            updater::update_install,
            updater::update_result
        ])
        .setup(|app| Ok(titlebar::create_main_window(app)?))
        .run(tauri::generate_context!())
        .expect("啟動 RustSplitter 失敗");
}
