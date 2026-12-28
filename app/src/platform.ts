// 所有 Tauri 外掛呼叫集中在這裡：畫面元件只依賴這個模組，測試時整個換掉即可。
import { getVersion } from "@tauri-apps/api/app";
import { readText as readClipboard, writeText } from "@tauri-apps/plugin-clipboard-manager";
import { openUrl } from "@tauri-apps/plugin-opener";
import { relaunch } from "@tauri-apps/plugin-process";
import { check } from "@tauri-apps/plugin-updater";

export const GITHUB_URL = "https://github.com/m121752332/RustSplitter";

export interface AvailableUpdate {
  version: string;
  notes?: string;
  /** 下載並安裝；onProgress 收到 0~100。 */
  install(onProgress: (percent: number) => void): Promise<void>;
}

export const getAppVersion = (): Promise<string> => getVersion();
export const openExternal = (url: string): Promise<void> => openUrl(url);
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
