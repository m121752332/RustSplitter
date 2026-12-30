import { act, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../api", async (orig) => ({ ...(await orig<typeof import("../api")>()), processText: vi.fn() }));
vi.mock("../platform", async () => (await import("./mockPlatform")).platform);

import { loadSettings, trayByDefault } from "../settings";
import { platform, renderApp, resetPlatform } from "./helpers";

const lastTray = () => platform.tray.set.mock.lastCall?.[0];
/** 模擬在右鍵選單按「檢查更新」。 */
const clickCheckUpdate = () => act(async () => platform.tray.onCheckUpdate.mock.lastCall![0]());

async function openGeneral() {
  const user = userEvent.setup();
  await user.click(within(screen.getByRole("navigation")).getByRole("button", { name: "設定" }));
  await user.click(within(screen.getByRole("main")).getByRole("button", { name: /^一般/ }));
  return user;
}

describe("工作列常駐", () => {
  beforeEach(() => resetPlatform());

  it("Windows 與 macOS 預設開啟，Linux 預設關閉", () => {
    expect(trayByDefault("Mozilla/5.0 (Windows NT 10.0; Win64; x64)")).toBe(true);
    expect(trayByDefault("Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)")).toBe(true);
    expect(trayByDefault("Mozilla/5.0 (X11; Linux x86_64)")).toBe(false);
  });

  it("開啟時送出目前語言的選單文字，換語言時跟著換", async () => {
    renderApp({ trayResident: true });
    await waitFor(() =>
      expect(lastTray()).toEqual({
        show: "顯示應用程式",
        version: "版本：v0.1.0",
        checkUpdate: "檢查更新",
        restart: "重新啟動",
        quit: "關閉",
        tooltip: "RustSplitter v0.1.0",
      }),
    );
    const user = await openGeneral();
    await user.selectOptions(screen.getByRole("combobox", { name: "語言" }), "en");
    await waitFor(() => expect(lastTray()).toMatchObject({ show: "Show app", quit: "Quit" }));
  });

  it("在一般設定開關，立即生效並儲存", async () => {
    renderApp({ trayResident: true });
    await waitFor(() => expect(lastTray()).toBeTruthy());
    const user = await openGeneral();
    await user.click(screen.getByRole("switch", { name: "工作列常駐" }));
    await waitFor(() => expect(lastTray()).toBeNull());
    expect(loadSettings().trayResident).toBe(false);

    await user.click(screen.getByRole("switch", { name: "工作列常駐" }));
    await waitFor(() => expect(lastTray()).toBeTruthy());
  });

  it("系統無法顯示圖示時用通知說明", async () => {
    platform.tray.set.mockRejectedValue("system tray is not available");
    renderApp({ trayResident: true });
    expect(await screen.findByText(/無法顯示工作列圖示/)).toBeInTheDocument();
  });

  it("從選單檢查更新：已是最新、有新版、失敗都看得到結果", async () => {
    renderApp();
    await clickCheckUpdate();
    expect(await screen.findByText("已是最新版本")).toBeInTheDocument();

    platform.checkForUpdate.mockRejectedValue(new Error("offline"));
    await clickCheckUpdate();
    expect(await screen.findByText("檢查更新失敗：offline")).toBeInTheDocument();

  });

  it("從選單檢查到新版：在 GitHub 頁也看得到更新視窗，開著時不重新檢查", async () => {
    platform.checkForUpdate.mockResolvedValue({ version: "0.2.0", size: async () => null, cancel: async () => {} });
    renderApp();
    await userEvent.click(within(screen.getByRole("navigation")).getByRole("button", { name: "GitHub" }));
    await clickCheckUpdate();
    expect(await screen.findByRole("dialog", { name: "軟體更新" })).toBeInTheDocument();

    await clickCheckUpdate();
    expect(platform.checkForUpdate).toHaveBeenCalledTimes(1);
  });
});
