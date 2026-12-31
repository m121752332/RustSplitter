//! 開啟 WebView 內建的開發者工具（獨立視窗）。
//! 不開 Tauri 的 `devtools` feature：那會讓正式版一直能從右鍵選單或快捷鍵開啟，
//! 這裡只在使用者開了開發者模式並按快捷鍵時才開。

use std::sync::mpsc::channel;

use tauri::{AppHandle, Manager, webview::PlatformWebview};

use crate::browser;

#[tauri::command]
pub async fn devtools_open(app: AppHandle) -> Result<(), String> {
    let main = app
        .get_webview(browser::MAIN)
        .ok_or("main webview not found")?;
    let (tx, rx) = channel();
    main.with_webview(move |platform| {
        let _ = tx.send(open(platform));
    })
    .map_err(|e| e.to_string())?;
    rx.recv().map_err(|e| e.to_string())?
}

/// WebView2 的開發者工具一定是獨立視窗；已經開著時沒有作用。
#[cfg(windows)]
fn open(platform: PlatformWebview) -> Result<(), String> {
    // SAFETY: with_webview 在主執行緒（建立 WebView2 的 STA）呼叫這裡。
    unsafe {
        platform
            .controller()
            .CoreWebView2()
            .and_then(|webview| webview.OpenDevToolsWindow())
    }
    .map_err(|e| e.to_string())
}

#[cfg(target_os = "linux")]
fn open(platform: PlatformWebview) -> Result<(), String> {
    use std::sync::Once;

    use webkit2gtk::{SettingsExt, WebInspectorExt, WebViewExt, glib};

    static KEEP_DETACHED: Once = Once::new();

    let webview = platform.inner();
    WebViewExt::settings(&webview)
        .ok_or("WebView settings not found")?
        .set_enable_developer_extras(true);
    let inspector = webview.inspector().ok_or("WebInspector not found")?;
    // WebKit 載入完才會停靠在主視窗裡，show 之後馬上 detach 沒有作用，要等它停靠後再分離。
    KEEP_DETACHED.call_once(|| {
        inspector.connect_attach(|inspector| {
            let inspector = inspector.clone();
            glib::idle_add_local_once(move || inspector.detach());
            false
        });
    });
    inspector.show();
    Ok(())
}

/// WKWebView 沒有公開的 API，做法和 wry 的 open_devtools 相同。
/// 獨立視窗或停靠由 WebKit 記住使用者上次的選擇。
#[cfg(target_os = "macos")]
fn open(platform: PlatformWebview) -> Result<(), String> {
    use objc2::{msg_send, rc::Retained, runtime::AnyObject};
    use objc2_foundation::{NSNumber, ns_string};
    use objc2_web_kit::WKWebView;

    // SAFETY: inner() 是有效的 WKWebView，with_webview 在主執行緒呼叫這裡。
    unsafe {
        let webview: &WKWebView = &*platform.inner().cast();
        let config: Retained<AnyObject> = msg_send![webview, configuration];
        let preferences: Retained<AnyObject> = msg_send![&config, preferences];
        let yes = NSNumber::new_bool(true);
        let () =
            msg_send![&preferences, setValue: &*yes, forKey: ns_string!("developerExtrasEnabled")];
        let inspector: Option<Retained<AnyObject>> = msg_send![webview, _inspector];
        let inspector = inspector.ok_or("WebInspector not found")?;
        let () = msg_send![&inspector, show];
    }
    Ok(())
}
