//! 精簡標題列：隱藏系統標題列，按鈕由前端畫（app/src/components/TitleBar.tsx）。
//! 設定存在前端的 localStorage，建立視窗時還讀不到，所以另外留一個檔案記住上次的選擇，
//! 啟動時才不會先閃過系統標題列。

use std::{fs, io, path::Path};

use tauri::{App, AppHandle, Manager, WebviewWindow, WebviewWindowBuilder};

use crate::browser::Bounds;

/// 檔案存在代表開啟。
const MARKER: &str = "compact-title-bar";

fn is_compact(dir: &Path) -> bool {
    dir.join(MARKER).exists()
}

fn remember(dir: &Path, compact: bool) -> io::Result<()> {
    if compact == is_compact(dir) {
        return Ok(());
    }
    if compact {
        fs::create_dir_all(dir)?;
        fs::write(dir.join(MARKER), "")
    } else {
        fs::remove_file(dir.join(MARKER))
    }
}

/// macOS 把內容延伸到標題列底下，保留系統的紅黃綠按鈕；標題文字要另外清掉，否則會疊在畫面上。
#[cfg(target_os = "macos")]
fn apply(window: &WebviewWindow, compact: bool) -> tauri::Result<()> {
    use tauri::TitleBarStyle;

    let config = &window.config().app.windows[0];
    window.set_title(if compact { "" } else { &config.title })?;
    window.set_title_bar_style(if compact {
        TitleBarStyle::Overlay
    } else {
        TitleBarStyle::Visible
    })
}

/// Windows 與 Linux 拿掉整個系統標題列。
/// Windows 的陰影、圓角與邊緣縮放由 Tauri 處理；Linux 的邊緣縮放由前端處理。
#[cfg(not(target_os = "macos"))]
fn apply(window: &WebviewWindow, compact: bool) -> tauri::Result<()> {
    window.set_decorations(!compact)
}

/// 建立主視窗（tauri.conf.json 設為不自動建立）。
pub fn create_main_window(app: &App) -> tauri::Result<()> {
    let compact = app.path().app_config_dir().is_ok_and(|d| is_compact(&d));
    let builder = WebviewWindowBuilder::from_config(app, &app.config().app.windows[0])?;
    // 一開始就不要系統標題列：Wayland 只在建立視窗時決定由誰畫標題列。
    #[cfg(not(target_os = "macos"))]
    let builder = builder.decorations(!compact);
    let window = builder.build()?;
    if compact {
        // Windows 還要再套用一次，Tauri 才會加上邊緣縮放。
        apply(&window, true)?;
    }
    Ok(())
}

#[tauri::command]
pub async fn set_compact_title_bar(
    app: AppHandle,
    window: WebviewWindow,
    compact: bool,
) -> Result<(), String> {
    apply(&window, compact).map_err(|e| e.to_string())?;
    let dir = app.path().app_config_dir().map_err(|e| e.to_string())?;
    remember(&dir, compact).map_err(|e| e.to_string())
}

/// 前端回報最大化按鈕的位置（實體像素）。只有 Windows 需要，見 snap.rs。
#[tauri::command]
pub async fn set_maximize_button(
    window: WebviewWindow,
    bounds: Option<Bounds>,
) -> Result<(), String> {
    #[cfg(windows)]
    {
        use tauri::Emitter;

        let hwnd = window.hwnd().map_err(|e| e.to_string())?.0 as isize;
        let target = window.clone();
        // 子視窗要建立在有訊息迴圈的主執行緒。
        window
            .run_on_main_thread(move || {
                let on_hover = move |hovered: bool| {
                    let _ = target.emit_to(target.label(), "maximize-hover", hovered);
                };
                if let Err(e) = crate::snap::place(hwnd, bounds, on_hover) {
                    eprintln!("無法建立貼齊版面選單的感應區：{e}");
                }
            })
            .map_err(|e| e.to_string())?;
    }
    #[cfg(not(windows))]
    let _ = (window, bounds);
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn 記住上次的選擇() {
        let dir =
            std::env::temp_dir().join(format!("rustsplitter-titlebar-{}", std::process::id()));
        assert!(!is_compact(&dir));
        // 沒開過就關閉，不會留下檔案或出錯。
        remember(&dir, false).unwrap();
        assert!(!dir.exists());
        for compact in [true, true, false, false] {
            remember(&dir, compact).unwrap();
            assert_eq!(is_compact(&dir), compact);
        }
        fs::remove_dir_all(&dir).unwrap();
    }
}
