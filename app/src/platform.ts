// 所有 Tauri 外掛呼叫集中在這裡：畫面元件只依賴這個模組，測試時整個換掉即可。
import { getTauriVersion, getVersion } from "@tauri-apps/api/app";
import { Channel, invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { readText as readClipboard, writeText } from "@tauri-apps/plugin-clipboard-manager";
import { openUrl } from "@tauri-apps/plugin-opener";
import { relaunch } from "@tauri-apps/plugin-process";
import { check } from "@tauri-apps/plugin-updater";
import type { PhysicalBounds } from "./bounds";
import type { FontFamily } from "./font";

export const GITHUB_URL = "https://github.com/m121752332/RustSplitter";

export interface DownloadProgress {
  received: number;
  /** 伺服器沒有告知大小時是 null。 */
  total: number | null;
  bytesPerSecond: number;
}

export interface AvailableUpdate {
  version: string;
  notes?: string;
  /** 發布時間（RFC 3339）。 */
  date?: string;
  /** 更新檔的大小；查不到時是 null。 */
  size(): Promise<number | null>;
  /** 下載並驗證簽章；被取消時回傳 false。 */
  download(onProgress: (progress: DownloadProgress) => void): Promise<boolean>;
  /** 取消下載，並丟掉已下載的檔案。 */
  cancel(): Promise<void>;
  /** 安裝下載好的更新；Windows 會直接結束程式。 */
  install(): Promise<void>;
}

/** 上次更新的結果；version 是目前執行中的版本。 */
export interface UpdateResult {
  ok: boolean;
  version: string;
}

export const getAppVersion = (): Promise<string> => getVersion();
export const getFrameworkVersion = (): Promise<string> => getTauriVersion();
/** 編譯這個程式的 Rust 版號，建置時帶入。 */
export const getRustVersion = (): Promise<string> => invoke<string>("rust_version");
export const listFonts = (): Promise<FontFamily[]> => invoke("list_fonts");
export const openExternal = (url: string): Promise<void> => openUrl(url);

/** 把說明寫成 HTML 檔，用預設瀏覽器開啟。 */
export const openHelpFile = (html: string): Promise<void> => invoke("open_help", { html });

export type BrowserAction = "back" | "forward" | "home" | "reload";

// 依序執行：快速切換頁面時，前一次的關閉不會蓋掉後一次的開啟。
let browserQueue: Promise<unknown> = Promise.resolve();
function queued<T>(cmd: string, args?: Record<string, unknown>): Promise<T> {
  const run = browserQueue.then(() => invoke<T>(cmd, args));
  browserQueue = run.catch(() => {});
  return run;
}

/** 內建瀏覽器，對應 src-tauri/src/browser.rs。 */
export const browser = {
  open: (bounds: PhysicalBounds) => queued<void>("browser_open", { bounds }),
  setBounds: (bounds: PhysicalBounds) => queued<void>("browser_set_bounds", { bounds }),
  act: (action: BrowserAction) => queued<void>("browser_action", { action }),
  currentUrl: () => queued<string>("browser_url"),
  close: () => queued<void>("browser_close"),
  onLoading: (cb: (loading: boolean) => void) =>
    listen<{ loading: boolean }>("browser-state", (e) => cb(e.payload.loading)),
};

export interface Shot {
  path: string;
  name: string;
  /** 修改時間（毫秒）。 */
  modified: number;
  size: number;
}
export interface ShotMonth {
  /** 月份資料夾名稱，例如 202612；null 是直接放在截圖資料夾裡的圖片。 */
  key: string | null;
  path: string;
  shots: Shot[];
}
export interface ShotListing {
  folder: string;
  months: ShotMonth[];
}

/** 截圖，對應 src-tauri/src/screenshots.rs。folder 是設定的截圖資料夾，空字串代表預設。 */
export const screenshots = {
  /** stamp 是檔名用的當地時間 yyyyMMdd_HHmmss。 */
  capture: (folder: string, stamp: string) => invoke<Shot>("screenshot_capture", { folder, stamp }),
  folder: (folder: string) => invoke<string>("screenshot_folder", { folder }),
  list: (folder: string) => invoke<ShotListing>("screenshot_list", { folder }),
  /** 可以給 <img> 用的網址，不用時要 release；有指定寬度時縮小。 */
  image: async (path: string, width?: number) => {
    const png = await invoke<ArrayBuffer>("screenshot_image", { path, width });
    return URL.createObjectURL(new Blob([new Uint8Array(png)], { type: "image/png" }));
  },
  release: (url: string) => URL.revokeObjectURL(url),
  copy: (path: string) => invoke<void>("screenshot_copy", { path }),
  open: (path: string) => invoke<void>("screenshot_open", { path }),
  reveal: (path: string) => invoke<void>("screenshot_reveal", { path }),
  openFolder: (folder: string, month: string | null = null) => invoke<void>("screenshot_open_folder", { folder, month }),
  delete: (path: string) => invoke<void>("screenshot_delete", { path }),
  /** 回傳刪掉的張數。 */
  deleteMonth: (folder: string, month: string | null) => invoke<number>("screenshot_delete_month", { folder, month }),
  /** 取消時回傳 null。 */
  pickFolder: (folder: string, title: string) => invoke<string | null>("screenshot_pick_folder", { folder, title }),
};

export interface WindowState {
  maximized: boolean;
  fullscreen: boolean;
}
export type ResizeDirection = Parameters<ReturnType<typeof getCurrentWindow>["startResizeDragging"]>[0];

/** 主視窗，精簡標題列用；對應 src-tauri/src/titlebar.rs。 */
export const appWindow = {
  /** 切換系統標題列與精簡標題列；Rust 端會記住，下次啟動直接用。 */
  setCompact: (compact: boolean): Promise<void> => invoke("set_compact_title_bar", { compact }),
  minimize: async () => getCurrentWindow().minimize(),
  toggleMaximize: async () => getCurrentWindow().toggleMaximize(),
  close: async () => getCurrentWindow().close(),
  startDrag: async () => getCurrentWindow().startDragging(),
  startResize: async (direction: ResizeDirection) => getCurrentWindow().startResizeDragging(direction),
  /** 馬上回報一次目前狀態，之後視窗大小改變時再回報。 */
  async watch(cb: (state: WindowState) => void): Promise<() => void> {
    const win = getCurrentWindow();
    const read = async () => cb({ maximized: await win.isMaximized(), fullscreen: await win.isFullscreen() });
    const off = await win.onResized(() => void read().catch(() => {}));
    await read();
    return off;
  },
  /** 最大化按鈕的位置，Windows 11 的貼齊版面選單需要；null 是移除。 */
  setMaximizeButton: (bounds: PhysicalBounds | null): Promise<void> => invoke("set_maximize_button", { bounds }),
  onMaximizeHover: (cb: (hovered: boolean) => void) => listen<boolean>("maximize-hover", (e) => cb(e.payload)),
};

/** 系統匣圖示的選單文字。 */
export interface TrayLabels {
  show: string;
  version: string;
  checkUpdate: string;
  restart: string;
  quit: string;
  tooltip: string;
}

/** 工作列常駐，對應 src-tauri/src/tray.rs。 */
export const tray = {
  /** 顯示圖示或更新文字；null = 移除圖示。 */
  set: (labels: TrayLabels | null) => invoke<void>("tray_set", { labels }),
  /** 在右鍵選單按了「檢查更新」。 */
  onCheckUpdate: (cb: () => void) => listen("tray-check-update", () => cb()),
};

/** 開啟 WebView 內建的開發者工具（獨立視窗），對應 src-tauri/src/devtools.rs。 */
export const openDevToolsWindow = () => invoke<void>("devtools_open");

export const copyText = (text: string): Promise<void> => writeText(text);
export const readText = async (): Promise<string> => (await readClipboard()) ?? "";
export const relaunchApp = (): Promise<void> => relaunch();

/** 每次下載的編號；取消可能比下載更早送達，Rust 端靠它對應。 */
let downloadId = 0;

/** 下載流程對應 src-tauri/src/updater.rs；外掛的前端 API 不能取消下載。 */
export async function checkForUpdate(): Promise<AvailableUpdate | null> {
  const update = await check();
  if (!update) return null;
  const { rid } = update;
  return {
    version: update.version,
    notes: update.body,
    date: update.date,
    size: () => invoke("update_size", { rid }),
    download: (onProgress) => invoke("update_download", { rid, id: ++downloadId, onProgress: new Channel<DownloadProgress>(onProgress) }),
    cancel: () => invoke("update_cancel", { id: downloadId }),
    install: () => invoke("update_install", { rid }),
  };
}

/** 剛更新完重新啟動時才有值，而且只會拿到一次。 */
export const takeUpdateResult = (): Promise<UpdateResult | null> => invoke("update_result");
