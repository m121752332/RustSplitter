//! 內建瀏覽器：在主視窗裡疊一個子 WebView，工具列與位置由前端決定。
//! 遠端網頁拿不到任何 Tauri 指令（見 capabilities/default.json，只授權 main 這個 webview）。

use serde::{Deserialize, Serialize};
use tauri::{
    AppHandle, Emitter, Manager, PhysicalPosition, PhysicalSize, Rect, Url, Webview, WebviewUrl,
    webview::{NewWindowResponse, PageLoadEvent, WebviewBuilder},
};
use tauri_plugin_opener::OpenerExt;

pub const HOME: &str = "https://github.com/m121752332/RustSplitter";

/// 前端量到的版面位置（實體像素）。
/// 不能用邏輯像素：WebView2 的縮放還包含 Windows 的「文字大小」，和視窗的縮放比例不同。
#[derive(Debug, Clone, Copy, Deserialize)]
pub struct Bounds {
    pub x: i32,
    pub y: i32,
    pub width: u32,
    pub height: u32,
}

#[derive(Debug, Clone, Copy, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum Action {
    Back,
    Forward,
    Home,
    Reload,
}

#[derive(Debug, Clone, Serialize)]
pub struct BrowserState {
    loading: bool,
}

/// 只允許一般網頁；擋掉 file: 之類的協定，以及 Tauri 自己的頁面來源。
pub fn is_web_url(url: &Url) -> bool {
    match url.scheme() {
        "http" | "https" => url
            .host_str()
            .is_some_and(|h| h != "localhost" && !h.ends_with(".localhost")),
        _ => false,
    }
}

/// 子頁框會用到 about: 與 blob:，不能擋。
pub fn can_navigate(url: &Url) -> bool {
    matches!(url.scheme(), "about" | "blob") || is_web_url(url)
}

pub const MAIN: &str = "main";
pub const LABEL: &str = "browser";

fn msg(e: impl std::fmt::Display) -> String {
    e.to_string()
}

fn home() -> Url {
    HOME.parse().expect("HOME 是固定的合法網址")
}

fn current(app: &AppHandle) -> Result<Webview, String> {
    app.get_webview(LABEL)
        .ok_or_else(|| "browser is not open".into())
}

fn place(webview: &Webview, b: Bounds) -> Result<(), String> {
    webview
        .set_bounds(Rect {
            position: PhysicalPosition::new(b.x, b.y).into(),
            size: PhysicalSize::new(b.width, b.height).into(),
        })
        .map_err(msg)
}

fn open(app: &AppHandle, b: Bounds) -> Result<(), String> {
    if let Some(webview) = app.get_webview(LABEL) {
        return place(&webview, b);
    }
    let window = app.get_window(MAIN).ok_or("main window not found")?;
    let opener = app.clone();
    let builder = WebviewBuilder::new(LABEL, WebviewUrl::External(home()))
        .on_navigation(can_navigate)
        // 要求開新視窗的連結交給系統瀏覽器，和 UniGetUI 一致。
        .on_new_window(move |url, _| {
            if is_web_url(&url) {
                let _ = opener.opener().open_url(url.as_str(), None::<&str>);
            }
            NewWindowResponse::Deny
        })
        .on_page_load(|webview, payload| {
            let loading = matches!(payload.event(), PageLoadEvent::Started);
            let _ = webview.emit_to(MAIN, "browser-state", BrowserState { loading });
        });
    window
        .add_child(
            builder,
            PhysicalPosition::new(b.x, b.y),
            PhysicalSize::new(b.width, b.height),
        )
        .map(|_| ())
        .map_err(msg)
}

fn set_bounds(app: &AppHandle, b: Bounds) -> Result<(), String> {
    place(&current(app)?, b)
}

fn act(app: &AppHandle, action: Action) -> Result<(), String> {
    let webview = current(app)?;
    match action {
        Action::Back => webview.eval("history.back()"),
        Action::Forward => webview.eval("history.forward()"),
        Action::Home => webview.navigate(home()),
        Action::Reload => webview.reload(),
    }
    .map_err(msg)
}

fn current_url(app: &AppHandle) -> Result<String, String> {
    let url = current(app)?.url().map_err(msg)?;
    // 還沒載入完成時可能是 about:blank。
    Ok(if is_web_url(&url) {
        url.into()
    } else {
        HOME.into()
    })
}

fn close(app: &AppHandle) -> Result<(), String> {
    app.get_webview(LABEL)
        .map_or(Ok(()), |w| w.close().map_err(msg))
}

// 必須是 async：同步指令在 Windows 上建立 WebView2 會死結。
#[tauri::command]
pub async fn browser_open(app: AppHandle, bounds: Bounds) -> Result<(), String> {
    open(&app, bounds)
}

#[tauri::command]
pub async fn browser_set_bounds(app: AppHandle, bounds: Bounds) -> Result<(), String> {
    set_bounds(&app, bounds)
}

#[tauri::command]
pub async fn browser_action(app: AppHandle, action: Action) -> Result<(), String> {
    act(&app, action)
}

#[tauri::command]
pub async fn browser_url(app: AppHandle) -> Result<String, String> {
    current_url(&app)
}

/// 離開頁面就關閉，釋放 WebView2 的行程。
#[tauri::command]
pub async fn browser_close(app: AppHandle) -> Result<(), String> {
    close(&app)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn parse(s: &str) -> Url {
        s.parse().unwrap()
    }

    #[test]
    fn only_web_pages_are_allowed() {
        assert!(is_web_url(&parse(HOME)));
        assert!(is_web_url(&parse("http://example.com/")));
        for bad in [
            "file:///C:/Windows/win.ini",
            "tauri://localhost/",
            "http://tauri.localhost/",
            "http://localhost:1420/",
            "javascript:alert(1)",
        ] {
            assert!(!can_navigate(&parse(bad)), "{bad}");
        }
    }

    #[test]
    fn subframe_urls_can_navigate_but_never_leave_the_app() {
        assert!(can_navigate(&parse("about:blank")));
        assert!(!is_web_url(&parse("about:blank")));
    }
}
