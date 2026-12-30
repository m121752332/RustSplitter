mod browser;
mod commands;
mod fonts;
mod help;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let builder = tauri::Builder::default()
        .plugin(tauri_plugin_clipboard_manager::init())
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_process::init());

    #[cfg(desktop)]
    let builder = builder.plugin(tauri_plugin_updater::Builder::new().build());

    builder
        .invoke_handler(tauri::generate_handler![
            commands::process,
            commands::paste_text,
            commands::append_text,
            commands::split_text,
            commands::build_sql,
            commands::rust_version,
            fonts::list_fonts,
            help::open_help,
            browser::browser_open,
            browser::browser_set_bounds,
            browser::browser_action,
            browser::browser_url,
            browser::browser_close
        ])
        .run(tauri::generate_context!())
        .expect("啟動 RustSplitter 失敗");
}
