//! 更新視窗用的下載流程。檢查更新仍由外掛的 check 負責，這裡補外掛的前端 API 沒有的功能：
//! 先查檔案大小、取消下載、重新啟動後回報更新結果。

use std::fs;
use std::path::Path;
use std::sync::Mutex;
use std::time::{Duration, Instant};

use futures_util::future::{AbortHandle, Abortable};
use serde::Serialize;
use tauri::ipc::Channel;
use tauri::{AppHandle, Manager, ResourceId, State, Webview};
use tauri_plugin_updater::Update;

/// 進度最多每 100 ms 回報一次，避免每個封包都送事件。
const REPORT_INTERVAL: Duration = Duration::from_millis(100);
const MARKER: &str = "pending-update";

#[derive(Default)]
pub struct UpdateState {
    current: Mutex<Current>,
    /// 下載完成、簽章驗證過的安裝檔。
    package: Mutex<Option<Vec<u8>>>,
}

/// 進行中的下載。
#[derive(Default)]
struct Current {
    abort: Option<AbortHandle>,
    /// 編號到這裡為止的下載都已取消。取消可能比下載指令更早執行，所以要記下來。
    cancelled: u32,
}

impl Current {
    /// 登記新的下載；先前的下載會中斷，已經被取消的編號直接中斷。
    fn start(&mut self, id: u32, handle: AbortHandle) {
        if id <= self.cancelled {
            handle.abort();
        }
        if let Some(previous) = self.abort.replace(handle) {
            previous.abort();
        }
    }

    fn cancel(&mut self, id: u32) {
        self.cancelled = self.cancelled.max(id);
        if let Some(handle) = self.abort.take() {
            handle.abort();
        }
    }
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

/// 不用外掛的 Update::download：網路很快時它的迴圈一直有資料可讀、不會讓出執行權，取消要等整個檔案下載完才生效。
/// 走到這裡之前一定檢查過更新，TLS 的加密元件已由外掛設定好。
async fn request(update: &Update) -> Result<reqwest::Response, String> {
    let mut builder =
        reqwest::Client::builder().user_agent(concat!("RustSplitter/", env!("CARGO_PKG_VERSION")));
    if let Some(timeout) = update.timeout {
        builder = builder.timeout(timeout);
    }
    let client = builder.build().map_err(|e| e.to_string())?;
    let request = client
        .get(update.download_url.clone())
        .header("Accept", "application/octet-stream");
    let response = request.send().await.map_err(|e| e.to_string())?;
    response.error_for_status().map_err(|e| e.to_string())
}

/// 更新檔大小。GitHub 的下載網址不接受 HEAD，所以送出下載要求後只看標頭，不讀內容。
#[tauri::command]
pub async fn update_size(webview: Webview, rid: ResourceId) -> Result<Option<u64>, String> {
    let update = find_update(&webview, rid)?;
    Ok(request(&update).await?.content_length())
}

/// 下載並驗證簽章；取消時回傳 false。id 由前端遞增，用來對應取消。
#[tauri::command]
pub async fn update_download(
    webview: Webview,
    state: State<'_, UpdateState>,
    rid: ResourceId,
    id: u32,
    on_progress: Channel<Progress>,
) -> Result<bool, String> {
    let update = find_update(&webview, rid)?;
    let (handle, registration) = AbortHandle::new_pair();
    state.current.lock().unwrap().start(id, handle.clone());

    // Abortable 處理連線卡住時的取消；資料源源不絕時靠迴圈裡的檢查。
    let download = Abortable::new(download(&update, &handle, on_progress), registration);
    let Ok(result) = download.await else {
        return Ok(false);
    };
    let bytes = result?;
    if !handle.is_aborted() {
        update.verify(&bytes).map_err(|e| e.to_string())?;
    }
    // 驗證簽章要一點時間，這段期間也可能按了取消。
    if handle.is_aborted() {
        return Ok(false);
    }
    *state.package.lock().unwrap() = Some(bytes);
    Ok(true)
}

/// 讀完整個檔案；取消時提早返回，內容不完整。
async fn download(
    update: &Update,
    handle: &AbortHandle,
    on_progress: Channel<Progress>,
) -> Result<Vec<u8>, String> {
    let mut response = request(update).await?;
    let total = response.content_length();
    let start = Instant::now();
    let mut last_report = None::<Instant>;
    let mut bytes = Vec::new();
    while let Some(chunk) = response.chunk().await.map_err(|e| e.to_string())? {
        if handle.is_aborted() {
            break;
        }
        bytes.extend_from_slice(&chunk);
        let received = bytes.len() as u64;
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
    }
    Ok(bytes)
}

/// 取消下載，並釋放已下載的安裝檔。
#[tauri::command]
pub fn update_cancel(state: State<'_, UpdateState>, id: u32) {
    state.current.lock().unwrap().cancel(id);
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
    fn 取消會中斷下載_比下載先到也有效_不影響下一次() {
        let mut current = Current::default();
        let handle = || AbortHandle::new_pair().0;
        let first = handle();
        current.start(1, first.clone());
        assert!(!first.is_aborted());
        current.cancel(1);
        assert!(first.is_aborted());

        current.cancel(2);
        let second = handle();
        current.start(2, second.clone());
        assert!(second.is_aborted());

        let third = handle();
        current.start(3, third.clone());
        assert!(!third.is_aborted());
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
