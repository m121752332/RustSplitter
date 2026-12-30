//! 拍下主視窗的畫面。每個 WebView 用系統自己的 API 拍，不需要螢幕錄製權限，也不會拍到其他視窗。
//! 內建瀏覽器是疊在主畫面上的另一個 WebView，不會出現在主畫面的截圖裡，所以分開拍再疊上去。

use std::{
    sync::mpsc::{Sender, channel},
    time::Duration,
};

use image::{RgbaImage, imageops};
use tauri::{AppHandle, Manager, Webview, webview::PlatformWebview};

use crate::browser;

type PngResult = Result<Vec<u8>, String>;

/// 系統沒有回應時（例如網頁當掉）不要一直等。
const TIMEOUT: Duration = Duration::from_secs(10);

fn msg(e: impl std::fmt::Display) -> String {
    e.to_string()
}

/// 會等待主執行緒，不能在主執行緒呼叫。
pub fn capture(app: &AppHandle) -> Result<RgbaImage, String> {
    let main = app
        .get_webview(browser::MAIN)
        .ok_or("main webview not found")?;
    let page = take(&main)?;
    let Some(child) = app.get_webview(browser::LABEL) else {
        return Ok(page);
    };
    let main_size = main.size().map_err(msg)?;
    let (at, size) = (child.position().map_err(msg)?, child.size().map_err(msg)?);
    let web = take(&child)?;
    Ok(stack(
        page,
        (main_size.width, main_size.height),
        &web,
        (at.x, at.y, size.width, size.height),
    ))
}

/// 把子 WebView 的圖疊到主畫面上。位置是視窗的實體像素，換算成截圖的像素：兩者的縮放比例可能不同。
fn stack(
    mut page: RgbaImage,
    (main_w, main_h): (u32, u32),
    web: &RgbaImage,
    (x, y, w, h): (i32, i32, u32, u32),
) -> RgbaImage {
    if main_w == 0 || main_h == 0 {
        return page;
    }
    let sx = f64::from(page.width()) / f64::from(main_w);
    let sy = f64::from(page.height()) / f64::from(main_h);
    let (left, top) = (f64::from(x) * sx, f64::from(y) * sy);
    let width = (left + f64::from(w) * sx).round() - left.round();
    let height = (top + f64::from(h) * sy).round() - top.round();
    if width < 1.0 || height < 1.0 {
        return page;
    }
    let (width, height) = (width as u32, height as u32);
    let (left, top) = (left.round() as i64, top.round() as i64);
    if web.dimensions() == (width, height) {
        imageops::overlay(&mut page, web, left, top);
    } else {
        let web = imageops::resize(web, width, height, imageops::FilterType::Triangle);
        imageops::overlay(&mut page, &web, left, top);
    }
    page
}

fn take(webview: &Webview) -> Result<RgbaImage, String> {
    let (tx, rx) = channel();
    webview
        .with_webview(move |platform| request(platform, tx))
        .map_err(msg)?;
    let png = rx
        .recv_timeout(TIMEOUT)
        .map_err(|_| "WebView 沒有回應".to_string())??;
    Ok(image::load_from_memory(&png).map_err(msg)?.into_rgba8())
}

#[cfg(target_os = "linux")]
fn request(platform: PlatformWebview, tx: Sender<PngResult>) {
    use webkit2gtk::{SnapshotOptions, SnapshotRegion, WebViewExt, gio::Cancellable};

    platform.inner().snapshot(
        SnapshotRegion::Visible,
        SnapshotOptions::NONE,
        None::<&Cancellable>,
        move |surface| {
            let png = surface.map_err(msg).and_then(|surface| {
                let mut png = Vec::new();
                surface.write_to_png(&mut png).map_err(msg)?;
                Ok(png)
            });
            let _ = tx.send(png);
        },
    );
}

#[cfg(windows)]
fn request(platform: PlatformWebview, tx: Sender<PngResult>) {
    use webview2_com::{
        CapturePreviewCompletedHandler,
        Microsoft::Web::WebView2::Win32::COREWEBVIEW2_CAPTURE_PREVIEW_IMAGE_FORMAT_PNG,
    };
    use windows::Win32::{
        Foundation::HGLOBAL,
        System::Com::{IStream, STREAM_SEEK_SET, StructuredStorage::CreateStreamOnHGlobal},
    };

    fn read_all(stream: &IStream) -> windows::core::Result<Vec<u8>> {
        let mut out = Vec::new();
        let mut buf = vec![0u8; 64 * 1024];
        // SAFETY: buf 的長度和傳入的大小一致，read 只在呼叫期間使用。
        unsafe { stream.Seek(0, STREAM_SEEK_SET, None)? };
        loop {
            let mut read = 0u32;
            unsafe { stream.Read(buf.as_mut_ptr().cast(), buf.len() as u32, Some(&mut read)) }
                .ok()?;
            if read == 0 {
                return Ok(out);
            }
            out.extend_from_slice(&buf[..read as usize]);
        }
    }

    let failed = tx.clone();
    // SAFETY: with_webview 在主執行緒（建立 WebView2 的 STA）呼叫這裡，完成時也在同一條執行緒回呼。
    let started = unsafe {
        (|| {
            let stream = CreateStreamOnHGlobal(HGLOBAL::default(), true)?;
            let source = stream.clone();
            let done = CapturePreviewCompletedHandler::create(Box::new(move |result| {
                let _ = tx.send(result.and_then(|()| read_all(&source)).map_err(msg));
                Ok(())
            }));
            platform.controller().CoreWebView2()?.CapturePreview(
                COREWEBVIEW2_CAPTURE_PREVIEW_IMAGE_FORMAT_PNG,
                &stream,
                &done,
            )
        })()
    };
    if let Err(e) = started {
        let _ = failed.send(Err(msg(e)));
    }
}

#[cfg(target_os = "macos")]
fn request(platform: PlatformWebview, tx: Sender<PngResult>) {
    use block2::RcBlock;
    use objc2_app_kit::{NSBitmapImageFileType, NSBitmapImageRep, NSImage};
    use objc2_foundation::{NSDictionary, NSError};
    use objc2_web_kit::WKWebView;

    fn png(image: &NSImage) -> Option<Vec<u8>> {
        let rep = NSBitmapImageRep::imageRepWithData(&*image.TIFFRepresentation()?)?;
        // SAFETY: 沒有傳任何屬性。
        let data = unsafe {
            rep.representationUsingType_properties(NSBitmapImageFileType::PNG, &NSDictionary::new())
        }?;
        Some(data.to_vec())
    }

    let done = RcBlock::new(move |image: *mut NSImage, error: *mut NSError| {
        // SAFETY: 兩個指標不是空的就是有效物件，只在回呼期間使用。
        let result = match unsafe { (image.as_ref(), error.as_ref()) } {
            (Some(image), _) => png(image).ok_or_else(|| "無法轉換成 PNG".to_string()),
            (None, Some(error)) => Err(error.localizedDescription().to_string()),
            (None, None) => Err("沒有取得畫面".to_string()),
        };
        let _ = tx.send(result);
    });
    // SAFETY: inner() 是有效的 WKWebView，with_webview 在主執行緒呼叫這裡。
    unsafe {
        let webview: &WKWebView = &*platform.inner().cast();
        webview.takeSnapshotWithConfiguration_completionHandler(None, &done);
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use image::Rgba;

    const PAGE: Rgba<u8> = Rgba([1, 1, 1, 255]);
    const WEB: Rgba<u8> = Rgba([200, 0, 0, 255]);

    #[test]
    fn child_webview_is_drawn_at_its_position() {
        let page = RgbaImage::from_pixel(100, 80, PAGE);
        let web = RgbaImage::from_pixel(60, 50, WEB);
        let out = stack(page, (100, 80), &web, (40, 30, 60, 50));
        assert_eq!(out.dimensions(), (100, 80));
        assert_eq!((out[(39, 30)], out[(40, 29)]), (PAGE, PAGE));
        assert_eq!((out[(40, 30)], out[(99, 79)]), (WEB, WEB));
    }

    /// 截圖的像素和視窗的實體像素不同時（例如只回傳邏輯像素），位置與大小要一起換算。
    #[test]
    fn child_webview_follows_the_scale_of_the_page_image() {
        let page = RgbaImage::from_pixel(100, 80, PAGE);
        let web = RgbaImage::from_pixel(120, 100, WEB);
        let out = stack(page, (200, 160), &web, (80, 60, 120, 100));
        assert_eq!((out[(39, 30)], out[(40, 30)]), (PAGE, WEB));
        assert_eq!(out[(99, 79)], WEB);
    }

    #[test]
    fn a_hidden_child_webview_changes_nothing() {
        let page = RgbaImage::from_pixel(10, 10, PAGE);
        let web = RgbaImage::from_pixel(1, 1, WEB);
        assert_eq!(stack(page.clone(), (10, 10), &web, (5, 5, 0, 0)), page);
    }
}
