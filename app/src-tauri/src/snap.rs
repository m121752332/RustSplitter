//! Windows 11 的貼齊版面選單：滑鼠停在最大化鈕時，系統會問視窗「這裡是什麼」，
//! 回答 HTMAXBUTTON 才會跳出選單。按鈕畫在 WebView 裡答不了，所以在上面疊一個看不見的子視窗代答
//! （和 Windows Terminal 的做法相同）。滑鼠訊息會被它收走，滑過與點擊也由它處理。

use std::cell::Cell;

use windows::{
    Win32::{
        Foundation::{HINSTANCE, HWND, LPARAM, LRESULT, RECT, WPARAM},
        System::LibraryLoader::GetModuleHandleW,
        UI::{
            HiDpi::{GetDpiForWindow, GetSystemMetricsForDpi},
            Input::KeyboardAndMouse::{TME_LEAVE, TME_NONCLIENT, TRACKMOUSEEVENT, TrackMouseEvent},
            WindowsAndMessaging::*,
        },
    },
    core::{PCWSTR, Result, w},
};

use crate::browser::Bounds;

const CLASS: PCWSTR = w!("RUSTSPLITTER_MAXIMIZE_BUTTON");

struct State {
    on_hover: Box<dyn Fn(bool)>,
    hovered: Cell<bool>,
    pressed: Cell<bool>,
}

impl State {
    fn hover(&self, hovered: bool) {
        if self.hovered.replace(hovered) != hovered {
            (self.on_hover)(hovered);
        }
    }
}

fn find(parent: HWND) -> Option<HWND> {
    unsafe { FindWindowExW(Some(parent), None, CLASS, PCWSTR::null()) }.ok()
}

/// 把感應區放到指定位置（相對於視窗內容區的實體像素）；`None` 是移除。
/// 要在建立 `parent` 的執行緒呼叫。
pub fn place(
    parent: isize,
    bounds: Option<Bounds>,
    on_hover: impl Fn(bool) + 'static,
) -> Result<()> {
    let parent = HWND(parent as _);
    let existing = find(parent);
    let Some(b) = bounds else {
        return existing.map_or(Ok(()), |w| unsafe { DestroyWindow(w) });
    };
    let window = match existing {
        Some(w) => w,
        None => create(parent, on_hover)?,
    };
    unsafe {
        SetWindowPos(
            window,
            Some(HWND_TOP),
            b.x,
            b.y,
            b.width as i32,
            b.height as i32,
            SWP_NOACTIVATE | SWP_SHOWWINDOW,
        )
    }
}

fn create(parent: HWND, on_hover: impl Fn(bool) + 'static) -> Result<HWND> {
    let instance = HINSTANCE(unsafe { GetModuleHandleW(None) }?.0);
    let class = WNDCLASSEXW {
        cbSize: size_of::<WNDCLASSEXW>() as u32,
        lpfnWndProc: Some(window_proc),
        hInstance: instance,
        lpszClassName: CLASS,
        ..Default::default()
    };
    // 重複註冊會失敗，沿用第一次的即可。
    unsafe { RegisterClassExW(&class) };
    let window = unsafe {
        CreateWindowExW(
            WINDOW_EX_STYLE::default(),
            CLASS,
            PCWSTR::null(),
            WS_CHILD | WS_CLIPSIBLINGS,
            0,
            0,
            0,
            0,
            Some(parent),
            None,
            Some(instance),
            None,
        )
    }?;
    let state = Box::new(State {
        on_hover: Box::new(on_hover),
        hovered: Cell::new(false),
        pressed: Cell::new(false),
    });
    unsafe { SetWindowLongPtrW(window, GWLP_USERDATA, Box::into_raw(state) as _) };
    Ok(window)
}

/// 視窗上緣留給 Tauri 的縮放區；最大化時不能縮放，整顆都是按鈕。
unsafe fn in_resize_border(window: HWND, parent: HWND, lparam: LPARAM) -> bool {
    let mut rect = RECT::default();
    unsafe {
        if IsZoomed(parent).as_bool() || GetWindowRect(window, &mut rect).is_err() {
            return false;
        }
        let y = i32::from((lparam.0 >> 16) as i16);
        y < rect.top + GetSystemMetricsForDpi(SM_CYFRAME, GetDpiForWindow(window))
    }
}

unsafe extern "system" fn window_proc(
    window: HWND,
    msg: u32,
    wparam: WPARAM,
    lparam: LPARAM,
) -> LRESULT {
    unsafe {
        let data = GetWindowLongPtrW(window, GWLP_USERDATA) as *mut State;
        // 建立完成前還沒有狀態。
        let Some(state) = data.as_ref() else {
            return DefWindowProcW(window, msg, wparam, lparam);
        };
        match msg {
            WM_NCHITTEST => {
                let Ok(parent) = GetParent(window) else {
                    return DefWindowProcW(window, msg, wparam, lparam);
                };
                return LRESULT(if in_resize_border(window, parent, lparam) {
                    HTTRANSPARENT as _
                } else {
                    HTMAXBUTTON as _
                });
            }
            WM_NCMOUSEMOVE if !state.hovered.get() => {
                let mut track = TRACKMOUSEEVENT {
                    cbSize: size_of::<TRACKMOUSEEVENT>() as u32,
                    dwFlags: TME_LEAVE | TME_NONCLIENT,
                    hwndTrack: window,
                    dwHoverTime: 0,
                };
                // 收不到離開的通知時就不要亮，免得一直亮著。
                if TrackMouseEvent(&mut track).is_ok() {
                    state.hover(true);
                }
            }
            WM_NCMOUSELEAVE => {
                state.pressed.set(false);
                state.hover(false);
            }
            // 交給系統會進入舊式按鈕的追蹤迴圈，所以自己處理。
            WM_NCLBUTTONDOWN | WM_NCLBUTTONDBLCLK => {
                state.pressed.set(true);
                return LRESULT(0);
            }
            WM_NCLBUTTONUP => {
                if !state.pressed.replace(false) {
                    return LRESULT(0);
                }
                if let Ok(parent) = GetParent(window) {
                    let command = if IsZoomed(parent).as_bool() {
                        SC_RESTORE
                    } else {
                        SC_MAXIMIZE
                    };
                    let _ =
                        PostMessageW(Some(parent), WM_SYSCOMMAND, WPARAM(command as _), LPARAM(0));
                }
                return LRESULT(0);
            }
            WM_NCDESTROY => {
                SetWindowLongPtrW(window, GWLP_USERDATA, 0);
                drop(Box::from_raw(data));
            }
            _ => {}
        }
        DefWindowProcW(window, msg, wparam, lparam)
    }
}

#[cfg(test)]
mod tests {
    use std::{cell::RefCell, rc::Rc};

    use super::*;

    fn send(window: HWND, msg: u32, x: i32, y: i32) -> isize {
        let point = (x as u16 as usize) | ((y as u16 as usize) << 16);
        unsafe {
            SendMessageW(
                window,
                msg,
                Some(WPARAM(HTMAXBUTTON as _)),
                Some(LPARAM(point as _)),
            )
        }
        .0
    }

    fn pump() {
        let mut msg = MSG::default();
        while unsafe { PeekMessageW(&mut msg, None, 0, 0, PM_REMOVE) }.as_bool() {
            unsafe { DispatchMessageW(&msg) };
        }
    }

    #[test]
    fn 回報最大化鈕並處理點擊() {
        let parent = unsafe {
            CreateWindowExW(
                WINDOW_EX_STYLE::default(),
                w!("STATIC"),
                w!("RustSplitter snap test"),
                WS_OVERLAPPEDWINDOW | WS_VISIBLE,
                100,
                100,
                640,
                480,
                None,
                None,
                None,
                None,
            )
        }
        .unwrap();
        let hovers = Rc::new(RefCell::new(Vec::new()));
        let put = |bounds| {
            let hovers = hovers.clone();
            place(parent.0 as isize, bounds, move |h| {
                hovers.borrow_mut().push(h)
            })
            .unwrap();
        };
        let button = |x| Bounds {
            x,
            y: 0,
            width: 46,
            height: 36,
        };
        put(Some(button(400)));
        let window = find(parent).unwrap();
        // 再放一次是移動，不會多一個。
        put(Some(button(500)));
        assert_eq!(find(parent), Some(window));

        let mut rect = RECT::default();
        unsafe { GetWindowRect(window, &mut rect) }.unwrap();
        assert_eq!((rect.right - rect.left, rect.bottom - rect.top), (46, 36));
        let (x, y) = (rect.left + 10, rect.bottom - 5);
        assert_eq!(send(window, WM_NCHITTEST, x, y), HTMAXBUTTON as isize);
        // 上緣留給視窗縮放。
        assert_eq!(
            send(window, WM_NCHITTEST, x, rect.top),
            HTTRANSPARENT as isize
        );

        // 只有放開、沒有按下，不算點擊。
        send(window, WM_NCLBUTTONUP, x, y);
        pump();
        assert!(!unsafe { IsZoomed(parent) }.as_bool());
        for zoomed in [true, false] {
            send(window, WM_NCLBUTTONDOWN, x, y);
            send(window, WM_NCLBUTTONUP, x, y);
            pump();
            assert_eq!(unsafe { IsZoomed(parent) }.as_bool(), zoomed);
        }

        hovers.borrow_mut().clear();
        send(window, WM_NCMOUSELEAVE, x, y);
        assert!(hovers.borrow().iter().all(|h| !h));

        put(None);
        assert!(find(parent).is_none());
        put(None);
        unsafe { DestroyWindow(parent) }.unwrap();
    }
}
