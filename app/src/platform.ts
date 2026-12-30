// 所有 Tauri 外掛呼叫集中在這裡：畫面元件只依賴這個模組，測試時整個換掉即可。
import { getTauriVersion, getVersion } from "@tauri-apps/api/app";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { readText as readClipboard, writeText } from "@tauri-apps/plugin-clipboard-manager";
import { openUrl } from "@tauri-apps/plugin-opener";
import { relaunch } from "@tauri-apps/plugin-process";
import { check } from "@tauri-apps/plugin-updater";
import type { FontFamily } from "./font";

export const GITHUB_URL = "https://github.com/m121752332/RustSplitter";

export interface AvailableUpdate {
  version: string;
  notes?: string;
  /** 下載並安裝；onProgress 收到 0~100。 */
  install(onProgress: (percent: number) => void): Promise<void>;
}

export const getAppVersion = (): Promise<string> => getVersion();
export const getFrameworkVersion = (): Promise<string> => getTauriVersion();
/** 編譯這個程式的 Rust 版號，建置時帶入。 */
export const getRustVersion = (): Promise<string> => invoke<string>("rust_version");
export const listFonts = (): Promise<FontFamily[]> => invoke("list_fonts");
export const openExternal = (url: string): Promise<void> => openUrl(url);

export type BrowserAction = "back" | "forward" | "home" | "reload";
/** 實體像素。 */
export interface BrowserBounds {
  x: number;
  y: number;
  width: number;
  height: number;
}

// 依序執行：快速切換頁面時，前一次的關閉不會蓋掉後一次的開啟。
let browserQueue: Promise<unknown> = Promise.resolve();
function queued<T>(cmd: string, args?: Record<string, unknown>): Promise<T> {
  const run = browserQueue.then(() => invoke<T>(cmd, args));
  browserQueue = run.catch(() => {});
  return run;
}

/** 內建瀏覽器，對應 src-tauri/src/browser.rs。 */
export const browser = {
  open: (bounds: BrowserBounds) => queued<void>("browser_open", { bounds }),
  setBounds: (bounds: BrowserBounds) => queued<void>("browser_set_bounds", { bounds }),
  act: (action: BrowserAction) => queued<void>("browser_action", { action }),
  currentUrl: () => queued<string>("browser_url"),
  close: () => queued<void>("browser_close"),
  onLoading: (cb: (loading: boolean) => void) =>
    listen<{ loading: boolean }>("browser-state", (e) => cb(e.payload.loading)),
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

export const copyText = (text: string): Promise<void> => writeText(text);
export const readText = async (): Promise<string> => (await readClipboard()) ?? "";
export const relaunchApp = (): Promise<void> => relaunch();

export async function checkForUpdate(): Promise<AvailableUpdate | null> {
  const update = await check();
  if (!update) return null;
  return {
    version: update.version,
    notes: update.body,
    async install(onProgress) {
      let total = 0;
      let done = 0;
      await update.downloadAndInstall((e) => {
        if (e.event === "Started") total = e.data.contentLength ?? 0;
        else if (e.event === "Progress") {
          done += e.data.chunkLength;
          if (total > 0) onProgress(Math.min(100, Math.round((done / total) * 100)));
        } else if (e.event === "Finished") onProgress(100);
      });
    },
  };
}
