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
  screenshots: {
    capture: vi.fn(async (_folder: string, stamp: string): Promise<unknown> => ({ path: `/s/${stamp}.png`, name: `RustSplitter_${stamp}.png`, modified: 0, size: 1 })),
    folder: vi.fn(async (folder: string) => folder || "/home/me/Pictures/RustSplitter"),
    list: vi.fn(async (_folder: string): Promise<unknown> => ({ folder: "/s", months: [] })),
    image: vi.fn(async (path: string, _width?: number) => `blob:${path}`),
    release: vi.fn((_url: string) => {}),
    copy: vi.fn(async (_path: string) => {}),
    open: vi.fn(async (_path: string) => {}),
    reveal: vi.fn(async (_path: string) => {}),
    openFolder: vi.fn(async (_folder: string, _month?: string | null) => {}),
    delete: vi.fn(async (_path: string) => {}),
    deleteMonth: vi.fn(async (_folder: string, _month: string | null) => 0),
    pickFolder: vi.fn(async (_folder: string, _title: string): Promise<string | null> => null),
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
  openDevToolsWindow: vi.fn(async () => {}),
  relaunchApp: vi.fn(async () => {}),
  copyText: vi.fn(async (_text: string) => {}),
  readText: vi.fn(async (): Promise<string> => ""),
};

export function resetPlatform() {
  for (const fn of Object.values(platform)) if (typeof fn === "function") fn.mockClear();
  for (const fn of Object.values(platform.browser)) fn.mockClear();
  // 清掉各測試設的假結果，回到上面的預設實作。
  for (const fn of Object.values(platform.screenshots)) fn.mockReset();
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
  platform.openDevToolsWindow.mockImplementation(async () => {});
  platform.readText.mockImplementation(async () => "");
}
