//! 更新視窗用的下載流程。檢查更新仍由外掛的 check 負責，這裡補外掛的前端 API 沒有的功能：
//! 先查檔案大小、取消下載、重新啟動後回報更新結果。

use std::fs;
use std::path::Path;
use std::sync::Mutex;
use std::time::{Duration, Instant};

use futures_util::future::{AbortHandle, Abortable, abortable};
use serde::Serialize;
use tauri::ipc::Channel;
use tauri::{AppHandle, Manager, ResourceId, State, Webview};
use tauri_plugin_updater::Update;

/// 進度最多每 100 ms 回報一次，避免每個封包都送事件。
const REPORT_INTERVAL: Duration = Duration::from_millis(100);
const MARKER: &str = "pending-update";

#[derive(Default)]
pub struct UpdateState {
    /// 進行中的下載，用來取消。
    abort: Mutex<Option<AbortHandle>>,
    /// 下載完成、簽章驗證過的安裝檔。
    package: Mutex<Option<Vec<u8>>>,
}

#[derive(Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Progress {
    received: u64,
    /// 伺服器沒有告知大小時是 null。
    total: Option<u64>,
    bytes_per_second: u64,
}

#[derive(Debug, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct UpdateResult {
    ok: bool,
    /// 目前執行中的版本。
    version: String,
}

fn find_update(webview: &Webview, rid: ResourceId) -> Result<Update, String> {
    let update = webview.resources_table().get::<Update>(rid);
    update.map(|u| (*u).clone()).map_err(|e| e.to_string())
}

/// 更新檔大小。GitHub 的下載網址不接受 HEAD，所以開始下載、收到第一塊後就中斷。
#[tauri::command]
pub async fn update_size(webview: Webview, rid: ResourceId) -> Result<Option<u64>, String> {
    let update = find_update(&webview, rid)?;
    let (handle, registration) = AbortHandle::new_pair();
    let size = Mutex::new(None);
    let download = update.download(
        |_, total| {
            *size.lock().unwrap() = total;
            handle.abort();
        },
        || {},
    );
    let result = Abortable::new(download, registration).await;
    if let Ok(Err(e)) = result {
        return Err(e.to_string());
    }
    Ok(size.into_inner().unwrap())
}

/// 下載並驗證簽章；取消時回傳 false。
#[tauri::command]
pub async fn update_download(
    webview: Webview,
    state: State<'_, UpdateState>,
    rid: ResourceId,
    on_progress: Channel<Progress>,
) -> Result<bool, String> {
    let update = find_update(&webview, rid)?;
    let start = Instant::now();
    let mut received = 0;
    let mut last_report = None::<Instant>;
    let download = update.download(
        move |chunk, total| {
            received += chunk as u64;
            let due = last_report.is_none_or(|t| t.elapsed() >= REPORT_INTERVAL);
            if due || Some(received) == total {
                last_report = Some(Instant::now());
                let seconds = start.elapsed().as_secs_f64().max(0.001);
                let _ = on_progress.send(Progress {
                    received,
                    total,
                    bytes_per_second: (received as f64 / seconds) as u64,
                });
            }
        },
        || {},
    );
    let (download, handle) = abortable(download);
    if let Some(previous) = state.abort.lock().unwrap().replace(handle) {
        previous.abort();
    }
    match download.await {
        Ok(Ok(bytes)) => {
            *state.package.lock().unwrap() = Some(bytes);
            Ok(true)
        }
        Ok(Err(e)) => Err(e.to_string()),
        Err(_aborted) => Ok(false),
    }
}

/// 取消下載，並釋放已下載的安裝檔。
#[tauri::command]
pub fn update_cancel(state: State<'_, UpdateState>) {
    if let Some(handle) = state.abort.lock().unwrap().take() {
        handle.abort();
    }
    state.package.lock().unwrap().take();
}

/// 安裝下載好的更新。Windows 會直接結束程式，由安裝程式重新啟動；
/// macOS、Linux 會返回，由前端重新啟動。
#[tauri::command]
pub async fn update_install(
    app: AppHandle,
    webview: Webview,
    state: State<'_, UpdateState>,
    rid: ResourceId,
) -> Result<(), String> {
    let update = find_update(&webview, rid)?;
    let package = state.package.lock().unwrap().take();
    let package = package.ok_or("更新檔尚未下載")?;
    // 記號寫不進去只會少一個「更新完成」提示，不該擋下更新。
    let dir = app.path().app_local_data_dir().ok();
    if let Some(dir) = &dir {
        let _ = write_marker(dir, &app.package_info().version.to_string());
    }
    update.install(package).map_err(|e| {
        if let Some(dir) = &dir {
            let _ = fs::remove_file(dir.join(MARKER));
        }
        e.to_string()
    })
}

/// 上次結束前有安裝更新時，回報成功與否；只回報一次。
#[tauri::command]
pub fn update_result(app: AppHandle) -> Option<UpdateResult> {
    let dir = app.path().app_local_data_dir().ok()?;
    take_result(&dir, &app.package_info().version.to_string())
}

/// 記下更新前的版本。用檔案而不是 localStorage：Windows 安裝時程式會立刻結束，localStorage 可能還沒寫入。
fn write_marker(dir: &Path, current: &str) -> std::io::Result<()> {
    fs::create_dir_all(dir)?;
    fs::write(dir.join(MARKER), current)
}

/// 版本和更新前不同就是更新成功。
fn take_result(dir: &Path, current: &str) -> Option<UpdateResult> {
    let path = dir.join(MARKER);
    let before = fs::read_to_string(&path).ok()?;
    let _ = fs::remove_file(path);
    Some(UpdateResult {
        ok: before.trim() != current,
        version: current.into(),
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    /// 每個測試用自己的暫存資料夾，結束時刪除。
    struct TempDir(std::path::PathBuf);
    impl TempDir {
        fn new(name: &str) -> Self {
            let id = std::process::id();
            Self(std::env::temp_dir().join(format!("rustsplitter-{name}-{id}")))
        }
    }
    impl Drop for TempDir {
        fn drop(&mut self) {
            let _ = fs::remove_dir_all(&self.0);
        }
    }

    #[test]
    fn 沒有安裝過更新就沒有結果() {
        let dir = TempDir::new("none");
        assert_eq!(take_result(&dir.0, "0.2.0"), None);
    }

    #[test]
    fn 版本變了是更新完成_而且只回報一次() {
        let dir = TempDir::new("done");
        write_marker(&dir.0, "0.1.4").unwrap();
        let done = UpdateResult {
            ok: true,
            version: "0.2.0".into(),
        };
        assert_eq!(take_result(&dir.0, "0.2.0"), Some(done));
        assert_eq!(take_result(&dir.0, "0.2.0"), None);
    }

    #[test]
    fn 版本沒變是更新未完成() {
        let dir = TempDir::new("failed");
        write_marker(&dir.0, "0.1.4").unwrap();
        let result = take_result(&dir.0, "0.1.4").unwrap();
        assert!(!result.ok);
        assert_eq!(result.version, "0.1.4");
    }

    #[test]
    fn 傳給前端的欄位是_camel_case() {
        let progress = Progress {
            received: 1,
            total: None,
            bytes_per_second: 2,
        };
        assert_eq!(
            serde_json::to_value(progress).unwrap(),
            serde_json::json!({ "received": 1, "total": null, "bytesPerSecond": 2 })
        );
    }
}
