//! 截圖檔案：存檔、依月份列出、讀圖、複製、刪除。畫面由 snapshot.rs 拍。
//!
//! 截圖存在「截圖資料夾/yyyyMM/」，檔名 RustSplitter_yyyyMMdd_HHmmss.png。
//! 截圖資料夾由前端的設定傳入，空字串代表預設（「圖片」資料夾底下的 RustSplitter）。

use std::{
    fs::{self, File},
    io::{self, Cursor},
    path::{Path, PathBuf},
    time::UNIX_EPOCH,
};

use image::{ImageFormat, RgbaImage, imageops};
use serde::Serialize;
use tauri::{AppHandle, Manager, async_runtime::spawn_blocking, ipc::Response};
use tauri_plugin_clipboard_manager::ClipboardExt;
use tauri_plugin_dialog::DialogExt;
use tauri_plugin_opener::OpenerExt;

const APP_FOLDER: &str = "RustSplitter";

#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Shot {
    path: PathBuf,
    name: String,
    /// 修改時間，1970 年起的毫秒數。
    modified: u64,
    size: u64,
}

#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Month {
    /// 月份資料夾名稱（202612）；null 是直接放在截圖資料夾裡的圖片。
    key: Option<String>,
    path: PathBuf,
    shots: Vec<Shot>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Listing {
    folder: PathBuf,
    months: Vec<Month>,
}

fn msg(e: impl std::fmt::Display) -> String {
    e.to_string()
}

/// yyyyMM，月份 01～12。
fn is_month(name: &str) -> bool {
    name.len() == 6
        && name.bytes().all(|b| b.is_ascii_digit())
        && matches!(name[4..].parse(), Ok(1..=12))
}

/// yyyyMMdd_HHmmss，由前端用使用者的時區產生。
fn is_stamp(stamp: &str) -> bool {
    stamp.len() == 15
        && stamp.bytes().enumerate().all(|(i, b)| {
            if i == 8 {
                b == b'_'
            } else {
                b.is_ascii_digit()
            }
        })
        && is_month(&stamp[..6])
}

fn is_png(path: &Path) -> bool {
    path.extension()
        .is_some_and(|e| e.eq_ignore_ascii_case("png"))
}

/// 只處理 PNG，避免誤刪或開啟其他檔案。
fn png_path(path: String) -> Result<PathBuf, String> {
    let path = PathBuf::from(path);
    if path.is_absolute() && is_png(&path) {
        Ok(path)
    } else {
        Err("不是截圖檔".into())
    }
}

fn root(app: &AppHandle, folder: &str) -> Result<PathBuf, String> {
    if !folder.trim().is_empty() {
        let folder = PathBuf::from(folder);
        return if folder.is_absolute() {
            Ok(folder)
        } else {
            Err("截圖資料夾要用完整路徑".into())
        };
    }
    let paths = app.path();
    // 系統沒有設定「圖片」資料夾時，用使用者資料夾底下的 Pictures。
    paths
        .picture_dir()
        .or_else(|_| paths.home_dir().map(|h| h.join("Pictures")))
        .map(|p| p.join(APP_FOLDER))
        .map_err(msg)
}

fn month_path(root: &Path, key: Option<&str>) -> Result<PathBuf, String> {
    match key {
        None => Ok(root.to_owned()),
        Some(key) if is_month(key) => Ok(root.join(key)),
        Some(_) => Err("不是月份資料夾".into()),
    }
}

/// 建立新檔；同一秒已經有檔案時加上 _2、_3，不覆蓋。
fn create_file(folder: &Path, stamp: &str) -> io::Result<(File, PathBuf)> {
    fs::create_dir_all(folder)?;
    let mut n = 1;
    loop {
        let suffix = if n == 1 {
            String::new()
        } else {
            format!("_{n}")
        };
        let path = folder.join(format!("RustSplitter_{stamp}{suffix}.png"));
        match File::create_new(&path) {
            Err(e) if e.kind() == io::ErrorKind::AlreadyExists => n += 1,
            result => return result.map(|file| (file, path)),
        }
    }
}

fn save(root: &Path, stamp: &str, image: &RgbaImage) -> Result<Shot, String> {
    if !is_stamp(stamp) {
        return Err("時間格式不符".into());
    }
    let (file, path) = create_file(&root.join(&stamp[..6]), stamp).map_err(msg)?;
    let mut out = io::BufWriter::new(file);
    let written = image
        .write_to(&mut out, ImageFormat::Png)
        .map_err(msg)
        .and_then(|()| io::Write::flush(&mut out).map_err(msg));
    drop(out);
    if let Err(e) = written {
        // 磁碟滿了之類的情況，不留下壞掉的圖。
        let _ = fs::remove_file(&path);
        return Err(e);
    }
    shot(path).map_err(msg)
}

fn shot(path: PathBuf) -> io::Result<Shot> {
    let meta = path.metadata()?;
    Ok(Shot {
        name: path
            .file_name()
            .unwrap_or_default()
            .to_string_lossy()
            .into(),
        modified: meta
            .modified()?
            .duration_since(UNIX_EPOCH)
            .map_or(0, |d| d.as_millis() as u64),
        size: meta.len(),
        path,
    })
}

/// 資料夾裡的 PNG 路徑，不含子資料夾；資料夾不存在時是空的。
fn png_files(folder: &Path) -> io::Result<Vec<PathBuf>> {
    let entries = match fs::read_dir(folder) {
        Err(e) if e.kind() == io::ErrorKind::NotFound => return Ok(Vec::new()),
        entries => entries?,
    };
    Ok(entries
        .flatten()
        .map(|e| e.path())
        .filter(|p| is_png(p) && p.is_file())
        .collect())
}

/// 最新的在前面。
fn shots(folder: &Path) -> io::Result<Vec<Shot>> {
    let mut shots: Vec<Shot> = png_files(folder)?
        .into_iter()
        // 列出的同時被刪掉就略過。
        .filter_map(|p| shot(p).ok())
        .collect();
    shots.sort_by(|a, b| (b.modified, &b.name).cmp(&(a.modified, &a.name)));
    Ok(shots)
}

/// 月份由新到舊，最後是直接放在截圖資料夾裡的圖片。沒有截圖的月份不列。
fn months(root: &Path) -> io::Result<Vec<Month>> {
    let mut keys: Vec<String> = match fs::read_dir(root) {
        Err(e) if e.kind() == io::ErrorKind::NotFound => return Ok(Vec::new()),
        entries => entries?
            .flatten()
            .filter(|e| e.path().is_dir())
            .filter_map(|e| e.file_name().into_string().ok())
            .filter(|n| is_month(n))
            .collect(),
    };
    keys.sort_by(|a, b| b.cmp(a));
    let mut months = Vec::new();
    for key in keys.into_iter().map(Some).chain([None]) {
        let path = key.as_ref().map_or(root.to_owned(), |k| root.join(k));
        let shots = shots(&path)?;
        if !shots.is_empty() {
            months.push(Month { key, path, shots });
        }
    }
    Ok(months)
}

/// 刪掉資料夾裡的 PNG。月份資料夾空了就一起刪；還有使用者自己放的檔案時保留。
fn delete_month(root: &Path, key: Option<&str>) -> Result<usize, String> {
    let folder = month_path(root, key)?;
    let files = png_files(&folder).map_err(msg)?;
    for file in &files {
        fs::remove_file(file).map_err(msg)?;
    }
    if key.is_some() {
        // 不是空的會失敗，正好保留。
        let _ = fs::remove_dir(&folder);
    }
    Ok(files.len())
}

fn decode(path: &Path) -> Result<RgbaImage, String> {
    Ok(
        image::load_from_memory_with_format(&fs::read(path).map_err(msg)?, ImageFormat::Png)
            .map_err(msg)?
            .into_rgba8(),
    )
}

/// 縮成指定寬度的 PNG；原圖比較小時不放大。
fn thumbnail(path: &Path, width: u32) -> Result<Vec<u8>, String> {
    let image = decode(path)?;
    let width = width.clamp(1, image.width());
    let height = (u64::from(image.height()) * u64::from(width) / u64::from(image.width())).max(1);
    let mut out = Cursor::new(Vec::new());
    imageops::thumbnail(&image, width, height as u32)
        .write_to(&mut out, ImageFormat::Png)
        .map_err(msg)?;
    Ok(out.into_inner())
}

/// 讀檔、解壓縮和等主執行緒都會花時間，不要占住處理指令的執行緒。
async fn run<T: Send + 'static>(
    f: impl FnOnce() -> Result<T, String> + Send + 'static,
) -> Result<T, String> {
    spawn_blocking(f).await.map_err(msg)?
}

#[tauri::command]
pub async fn screenshot_capture(
    app: AppHandle,
    folder: String,
    stamp: String,
) -> Result<Shot, String> {
    run(move || {
        save(
            &root(&app, &folder)?,
            &stamp,
            &crate::snapshot::capture(&app)?,
        )
    })
    .await
}

/// 實際使用的截圖資料夾，設定頁顯示用。
#[tauri::command]
pub async fn screenshot_folder(app: AppHandle, folder: String) -> Result<PathBuf, String> {
    root(&app, &folder)
}

#[tauri::command]
pub async fn screenshot_list(app: AppHandle, folder: String) -> Result<Listing, String> {
    run(move || {
        let folder = root(&app, &folder)?;
        let months = months(&folder).map_err(msg)?;
        Ok(Listing { folder, months })
    })
    .await
}

/// PNG 內容；有指定寬度時縮小。
#[tauri::command]
pub async fn screenshot_image(path: String, width: Option<u32>) -> Result<Response, String> {
    run(move || {
        let path = png_path(path)?;
        match width {
            Some(width) => thumbnail(&path, width),
            None => fs::read(path).map_err(msg),
        }
        .map(Response::new)
    })
    .await
}

/// 以圖片格式放進剪貼簿，可以直接貼到聊天軟體或 Word。
#[tauri::command]
pub async fn screenshot_copy(app: AppHandle, path: String) -> Result<(), String> {
    run(move || {
        let image = decode(&png_path(path)?)?;
        let (width, height) = image.dimensions();
        app.clipboard()
            .write_image(&tauri::image::Image::new_owned(
                image.into_raw(),
                width,
                height,
            ))
            .map_err(msg)
    })
    .await
}

#[tauri::command]
pub async fn screenshot_open(app: AppHandle, path: String) -> Result<(), String> {
    run(move || open(&app, &png_path(path)?)).await
}

/// 在檔案總管或 Finder 裡選取；系統不支援時改開啟所在的資料夾。
#[tauri::command]
pub async fn screenshot_reveal(app: AppHandle, path: String) -> Result<(), String> {
    run(move || {
        let path = png_path(path)?;
        app.opener()
            .reveal_item_in_dir(&path)
            .or_else(|_| open(&app, path.parent().unwrap_or(&path)))
    })
    .await
}

/// 開啟截圖資料夾或其中一個月份；還沒拍過時先建立截圖資料夾。
#[tauri::command]
pub async fn screenshot_open_folder(
    app: AppHandle,
    folder: String,
    month: Option<String>,
) -> Result<(), String> {
    run(move || {
        let folder = month_path(&root(&app, &folder)?, month.as_deref())?;
        fs::create_dir_all(&folder).map_err(msg)?;
        open(&app, &folder)
    })
    .await
}

fn open(app: &AppHandle, path: &Path) -> Result<(), String> {
    app.opener()
        .open_path(path.to_string_lossy(), None::<&str>)
        .map_err(msg)
}

#[tauri::command]
pub async fn screenshot_delete(path: String) -> Result<(), String> {
    run(move || match fs::remove_file(png_path(path)?) {
        // 已經在外面刪掉了。
        Err(e) if e.kind() == io::ErrorKind::NotFound => Ok(()),
        result => result.map_err(msg),
    })
    .await
}

/// 回傳刪掉的張數。
#[tauri::command]
pub async fn screenshot_delete_month(
    app: AppHandle,
    folder: String,
    month: Option<String>,
) -> Result<usize, String> {
    run(move || delete_month(&root(&app, &folder)?, month.as_deref())).await
}

/// 選擇新的截圖資料夾；取消時回傳 null。
#[tauri::command]
pub async fn screenshot_pick_folder(
    app: AppHandle,
    folder: String,
    title: String,
) -> Result<Option<String>, String> {
    run(move || {
        let mut dialog = app.dialog().file().set_title(title);
        if let Some(window) = app.get_window(crate::browser::MAIN) {
            dialog = dialog.set_parent(&window);
        }
        // 還沒拍過截圖時資料夾不存在，從上一層開始選。
        let current = root(&app, &folder)?;
        if let Some(start) = current.ancestors().find(|p| p.is_dir()) {
            dialog = dialog.set_directory(start);
        }
        dialog
            .blocking_pick_folder()
            .map(|p| p.into_path().map(|p| p.to_string_lossy().into_owned()))
            .transpose()
            .map_err(msg)
    })
    .await
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::sync::atomic::{AtomicU32, Ordering};

    struct TempDir(PathBuf);
    impl TempDir {
        fn new() -> Self {
            static NEXT: AtomicU32 = AtomicU32::new(0);
            let n = NEXT.fetch_add(1, Ordering::Relaxed);
            let path =
                std::env::temp_dir().join(format!("rustsplitter-shots-{}-{n}", std::process::id()));
            fs::create_dir_all(&path).unwrap();
            Self(path)
        }
    }
    impl Drop for TempDir {
        fn drop(&mut self) {
            let _ = fs::remove_dir_all(&self.0);
        }
    }

    fn image() -> RgbaImage {
        RgbaImage::from_pixel(40, 20, image::Rgba([9, 8, 7, 255]))
    }
    fn names(month: &Month) -> Vec<&str> {
        month.shots.iter().map(|s| s.name.as_str()).collect()
    }

    #[test]
    fn saves_into_the_month_folder_without_overwriting() {
        let dir = TempDir::new();
        let a = save(&dir.0, "20261230_091500", &image()).unwrap();
        let b = save(&dir.0, "20261230_091500", &image()).unwrap();
        assert_eq!(
            a.path,
            dir.0.join("202612/RustSplitter_20261230_091500.png")
        );
        assert_eq!(b.name, "RustSplitter_20261230_091500_2.png");
        assert_eq!(decode(&a.path).unwrap(), image());
        assert!(a.size > 0 && a.modified > 0);
    }

    #[test]
    fn rejects_stamps_that_could_escape_the_folder() {
        let dir = TempDir::new();
        for bad in ["", "../../x/y_091500", "20261330_091500", "20261230-091500"] {
            assert!(save(&dir.0, bad, &image()).is_err(), "{bad}");
        }
    }

    #[test]
    fn lists_newest_month_first_then_loose_files() {
        let dir = TempDir::new();
        for stamp in ["20261130_235959", "20261201_000000", "20261230_091500"] {
            save(&dir.0, stamp, &image()).unwrap();
        }
        fs::write(dir.0.join("old.PNG"), b"x").unwrap();
        fs::write(dir.0.join("note.txt"), b"x").unwrap();
        for other in ["202613", "backup", "202601"] {
            fs::create_dir(dir.0.join(other)).unwrap();
        }
        fs::write(dir.0.join("backup/mine.png"), b"x").unwrap();

        let list = months(&dir.0).unwrap();
        let keys: Vec<_> = list.iter().map(|m| m.key.as_deref()).collect();
        assert_eq!(keys, [Some("202612"), Some("202611"), None]);
        assert_eq!(
            names(&list[0]),
            [
                "RustSplitter_20261230_091500.png",
                "RustSplitter_20261201_000000.png"
            ]
        );
        assert_eq!(names(&list[2]), ["old.PNG"]);
    }

    #[test]
    fn missing_folder_is_an_empty_list() {
        let dir = TempDir::new();
        assert_eq!(months(&dir.0.join("none")).unwrap(), []);
    }

    #[test]
    fn deleting_a_month_keeps_other_files() {
        let dir = TempDir::new();
        save(&dir.0, "20261130_120000", &image()).unwrap();
        save(&dir.0, "20261230_120000", &image()).unwrap();
        save(&dir.0, "20261230_120001", &image()).unwrap();
        fs::write(dir.0.join("202612/note.txt"), b"x").unwrap();
        fs::write(dir.0.join("loose.png"), b"x").unwrap();

        assert_eq!(delete_month(&dir.0, Some("202611")), Ok(1));
        assert!(!dir.0.join("202611").exists());
        assert_eq!(delete_month(&dir.0, Some("202612")), Ok(2));
        assert!(dir.0.join("202612/note.txt").exists());
        assert!(dir.0.join("loose.png").exists());
        // 未分類只刪直接放在裡面的圖片。
        save(&dir.0, "20261230_120000", &image()).unwrap();
        assert_eq!(delete_month(&dir.0, None), Ok(1));
        assert!(
            dir.0
                .join("202612/RustSplitter_20261230_120000.png")
                .exists()
        );
        assert!(delete_month(&dir.0, Some("../x")).is_err());
    }

    #[test]
    fn thumbnail_keeps_the_ratio_and_never_enlarges() {
        let dir = TempDir::new();
        let path = save(&dir.0, "20261230_120000", &image()).unwrap().path;
        let size = |w| {
            image::load_from_memory(&thumbnail(&path, w).unwrap())
                .unwrap()
                .into_rgba8()
                .dimensions()
        };
        assert_eq!(size(20), (20, 10));
        assert_eq!(size(500), (40, 20));
    }

    #[test]
    fn only_png_files_are_touched() {
        let file = |name: &str| {
            std::env::temp_dir()
                .join(name)
                .to_string_lossy()
                .into_owned()
        };
        assert!(png_path(file("a.PNG")).is_ok());
        assert!(png_path(file("a.txt")).is_err());
        assert!(png_path("a.png".into()).is_err());
    }

    /// 前端 platform.ts 依賴這個形狀。
    #[test]
    fn json_shape() {
        let month = Month {
            key: None,
            path: "/s".into(),
            shots: vec![Shot {
                path: "/s/a.png".into(),
                name: "a.png".into(),
                modified: 5,
                size: 6,
            }],
        };
        let json = serde_json::to_value(Listing {
            folder: "/s".into(),
            months: vec![month],
        })
        .unwrap();
        assert_eq!(
            json,
            serde_json::json!({ "folder": "/s", "months": [{ "key": null, "path": "/s",
                "shots": [{ "path": "/s/a.png", "name": "a.png", "modified": 5, "size": 6 }] }] })
        );
    }
}
