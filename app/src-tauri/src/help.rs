//! 用預設瀏覽器開啟說明：前端組好完整的 HTML，這裡寫成檔案再交給系統開啟。

use std::{fs, io, path::Path, path::PathBuf};

use tauri::{AppHandle, Manager};

/// 檔名固定，每次覆蓋，不會越積越多。
fn write_help(dir: &Path, html: &str) -> io::Result<PathBuf> {
    fs::create_dir_all(dir)?;
    let path = dir.join("help.html");
    fs::write(&path, html)?;
    Ok(path)
}

/// 放在使用者自己的快取資料夾，不用共用的暫存資料夾，避免被其他帳號換掉內容。
#[tauri::command]
pub async fn open_help(app: AppHandle, html: String) -> Result<(), String> {
    let dir = app.path().app_cache_dir().map_err(|e| e.to_string())?;
    let path = write_help(&dir, &html).map_err(|e| e.to_string())?;
    tauri_plugin_opener::open_path(path, None::<&str>).map_err(|e| e.to_string())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn write_help_creates_folder_and_overwrites() {
        let root = std::env::temp_dir().join(format!("rustsplitter-help-{}", std::process::id()));
        let dir = root.join("sub");
        write_help(&dir, "很長的舊內容").unwrap();
        let path = write_help(&dir, "說明").unwrap();
        let text = fs::read_to_string(&path).unwrap();
        fs::remove_dir_all(&root).unwrap();
        assert_eq!(text, "說明");
        assert_eq!(path.file_name().unwrap(), "help.html");
    }
}
