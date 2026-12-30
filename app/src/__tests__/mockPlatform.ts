// platform 模組的假實作。獨立成檔，避免 vi.mock 工廠載入 App 造成循環相依。
import { vi } from "vitest";

export const platform = {
  GITHUB_URL: "https://github.com/m121752332/RustSplitter",
  getAppVersion: vi.fn(async () => "0.1.0"),
  getFrameworkVersion: vi.fn(async () => "2.13.1"),
  getRustVersion: vi.fn(async () => "1.99.1"),
  listFonts: vi.fn(async () => [
    { name: "Consolas", localName: null },
    { name: "Microsoft JhengHei", localName: "微軟正黑體" },
  ]),
  openExternal: vi.fn(async (_url: string) => {}),
  openHelpFile: vi.fn(async (_html: string) => {}),
  browser: {
    open: vi.fn(async (_bounds: unknown) => {}),
    setBounds: vi.fn(async (_bounds: unknown) => {}),
    act: vi.fn(async (_action: string) => {}),
    currentUrl: vi.fn(async () => "https://github.com/m121752332/RustSplitter/issues"),
    close: vi.fn(async () => {}),
    onLoading: vi.fn(async (_cb: (loading: boolean) => void) => () => {}),
  },
  appWindow: {
    setCompact: vi.fn(async (_compact: boolean) => {}),
    minimize: vi.fn(async () => {}),
    toggleMaximize: vi.fn(async () => {}),
    close: vi.fn(async () => {}),
    startDrag: vi.fn(async () => {}),
    startResize: vi.fn(async (_direction: string) => {}),
    watch: vi.fn(async (_cb: (state: { maximized: boolean; fullscreen: boolean }) => void) => () => {}),
    setMaximizeButton: vi.fn(async (_bounds: unknown) => {}),
    onMaximizeHover: vi.fn(async (_cb: (hovered: boolean) => void) => () => {}),
  },
  tray: {
    set: vi.fn(async (_labels: unknown) => {}),
    onCheckUpdate: vi.fn(async (_cb: () => void) => () => {}),
  },
  checkForUpdate: vi.fn(async (): Promise<unknown> => null),
  takeUpdateResult: vi.fn(async (): Promise<unknown> => null),
  relaunchApp: vi.fn(async () => {}),
  copyText: vi.fn(async (_text: string) => {}),
  readText: vi.fn(async (): Promise<string> => ""),
};

export function resetPlatform() {
  for (const fn of Object.values(platform)) if (typeof fn === "function") fn.mockClear();
  for (const fn of Object.values(platform.browser)) fn.mockClear();
  for (const fn of Object.values(platform.appWindow)) fn.mockClear();
  platform.appWindow.watch.mockImplementation(async () => () => {});
  for (const fn of Object.values(platform.tray)) fn.mockClear();
  platform.tray.set.mockImplementation(async () => {});
  platform.browser.open.mockImplementation(async () => {});
  platform.openExternal.mockImplementation(async () => {});
  platform.openHelpFile.mockImplementation(async () => {});
  platform.getAppVersion.mockImplementation(async () => "0.1.0");
  platform.checkForUpdate.mockImplementation(async () => null);
  platform.takeUpdateResult.mockImplementation(async () => null);
  platform.readText.mockImplementation(async () => "");
}
