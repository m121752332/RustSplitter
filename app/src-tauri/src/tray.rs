//! 工作列常駐：系統匣圖示與右鍵選單。
//! 有圖示時，按 ✕ 只把主視窗藏起來；沒有圖示時照常結束程式。
//! 要不要常駐和選單文字由前端決定（設定存在前端），啟動後與設定改變時呼叫 tray_set。

use std::panic::{AssertUnwindSafe, catch_unwind};

use serde::Deserialize;
use tauri::{
    AppHandle, Emitter, Manager, Window, WindowEvent,
    menu::{Menu, MenuBuilder, MenuEvent, MenuItem},
    tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent},
};

const MAIN: &str = "main";
const TRAY: &str = "main-tray";
/// 通知前端做一次手動檢查更新。
const CHECK_UPDATE_EVENT: &str = "tray-check-update";

/// 目前語言的選單文字。
#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct TrayLabels {
    show: String,
    version: String,
    check_update: String,
    restart: String,
    quit: String,
    tooltip: String,
}

/// 選單上可以按的項目。
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
enum Item {
    Show,
    CheckUpdate,
    Restart,
    Quit,
}

impl Item {
    const ALL: [Item; 4] = [Item::Show, Item::CheckUpdate, Item::Restart, Item::Quit];

    fn id(self) -> &'static str {
        match self {
            Item::Show => "tray-show",
            Item::CheckUpdate => "tray-check-update",
            Item::Restart => "tray-restart",
            Item::Quit => "tray-quit",
        }
    }

    /// macOS 的系統選單也會送事件進來，不認得的一律略過。
    fn from_id(id: &str) -> Option<Self> {
        Self::ALL.into_iter().find(|i| i.id() == id)
    }
}

/// 把藏起來或最小化的主視窗叫回前景。
pub fn show_main(app: &AppHandle) {
    if let Some(window) = app.get_window(MAIN) {
        let _ = window.show();
        let _ = window.unminimize();
        let _ = window.set_focus();
    }
}

fn build_menu(app: &AppHandle, labels: &TrayLabels) -> tauri::Result<Menu<tauri::Wry>> {
    MenuBuilder::new(app)
        .text(Item::Show.id(), &labels.show)
        .separator()
        // 版本只是顯示用，停用避免被點。
        .item(&MenuItem::new(app, &labels.version, false, None::<&str>)?)
        .text(Item::CheckUpdate.id(), &labels.check_update)
        .separator()
        .text(Item::Restart.id(), &labels.restart)
        .text(Item::Quit.id(), &labels.quit)
        .build()
}

fn show_tray(app: &AppHandle, labels: &TrayLabels) -> tauri::Result<()> {
    let menu = build_menu(app, labels)?;
    if let Some(tray) = app.tray_by_id(TRAY) {
        tray.set_menu(Some(menu))?;
        return tray.set_tooltip(Some(&labels.tooltip));
    }
    let mut builder = TrayIconBuilder::with_id(TRAY)
        .menu(&menu)
        .tooltip(&labels.tooltip)
        // 左鍵叫出視窗，右鍵才是選單。Linux 不送點擊事件，左右鍵都是選單。
        .show_menu_on_left_click(false)
        .on_tray_icon_event(|tray, event| {
            if let TrayIconEvent::Click {
                button: MouseButton::Left,
                button_state: MouseButtonState::Up,
                ..
            } = event
            {
                show_main(tray.app_handle());
            }
        });
    if let Some(icon) = app.default_window_icon() {
        builder = builder.icon(icon.clone());
    }
    builder.build(app).map(|_| ())
}

/// 顯示、更新（換語言）或移除（labels 為 null）系統匣圖示。
/// 必須是同步指令：同步指令在主執行緒執行，系統匣只能在那裡建立，下面的 catch_unwind 也才接得到。
#[tauri::command]
pub fn tray_set(app: AppHandle, labels: Option<TrayLabels>) -> Result<(), String> {
    let Some(labels) = labels else {
        app.remove_tray_by_id(TRAY);
        return Ok(());
    };
    // Linux 缺少 appindicator 函式庫時，底層會 panic 而不是回傳錯誤。
    match catch_unwind(AssertUnwindSafe(|| show_tray(&app, &labels))) {
        Ok(result) => result.map_err(|e| e.to_string()),
        Err(_) => Err("system tray is not available".into()),
    }
}

pub fn on_menu_event(app: &AppHandle, event: MenuEvent) {
    match Item::from_id(event.id().as_ref()) {
        Some(Item::Show) => show_main(app),
        Some(Item::CheckUpdate) => {
            show_main(app);
            let _ = app.emit_to(MAIN, CHECK_UPDATE_EVENT, ());
        }
        Some(Item::Restart) => app.request_restart(),
        Some(Item::Quit) => app.exit(0),
        None => {}
    }
}

/// Alt+F4 是「真的結束」，和 DataSplitter 一致；系統只送來同一個關閉事件，所以看按鍵分辨。
#[cfg(windows)]
fn is_alt_f4() -> bool {
    use windows_sys::Win32::UI::Input::KeyboardAndMouse::{GetAsyncKeyState, VK_F4, VK_MENU};
    // 最高位元是 1（負數）表示正按著。
    let down = |key: u16| unsafe { GetAsyncKeyState(key.into()) } < 0;
    down(VK_MENU) && down(VK_F4)
}

#[cfg(not(windows))]
fn is_alt_f4() -> bool {
    false
}

pub fn on_window_event(window: &Window, event: &WindowEvent) {
    if let WindowEvent::CloseRequested { api, .. } = event
        && window.label() == MAIN
        && window.app_handle().tray_by_id(TRAY).is_some()
        && !is_alt_f4()
        // 藏不起來就照常關閉，免得按 ✕ 沒有反應。
        && window.hide().is_ok()
    {
        api.prevent_close();
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn 選單代號互不重複而且能對應回來() {
        for item in Item::ALL {
            assert_eq!(Item::from_id(item.id()), Some(item));
        }
        assert_eq!(Item::from_id("quit"), None);
    }

    #[test]
    fn 選單文字的欄位是_camel_case() {
        let labels: TrayLabels = serde_json::from_value(serde_json::json!({
            "show": "顯示應用程式", "version": "版本：v1.0.0", "checkUpdate": "檢查更新",
            "restart": "重新啟動", "quit": "關閉", "tooltip": "RustSplitter v1.0.0"
        }))
        .unwrap();
        assert_eq!(labels.check_update, "檢查更新");
    }
}
