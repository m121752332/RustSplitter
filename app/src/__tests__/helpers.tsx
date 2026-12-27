// 共用的測試工具：模擬 platform（Tauri 外掛）並以指定設定啟動 App。
import { render } from "@testing-library/react";
export { platform, resetPlatform } from "./mockPlatform";
import App from "../App";
import { defaultSettings, saveSettings, type Settings } from "../settings";

/** 預設略過導覽、不自動檢查更新，讓各測試只專注自己的功能。 */
export function renderApp(settings: Partial<Settings> = {}, props: Partial<Parameters<typeof App>[0]> = {}) {
  localStorage.clear();
  saveSettings({ ...defaultSettings, tourDone: true, checkUpdatesOnStartup: false, ...settings });
  return render(<App debounceMs={0} now={new Date(2026, 11, 27)} {...props} />);
}
