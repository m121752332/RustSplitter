import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../api", async (orig) => ({ ...(await orig<typeof import("../api")>()), processText: vi.fn() }));
vi.mock("../platform", async () => (await import("./mockPlatform")).platform);

import { platform, renderApp, resetPlatform } from "./helpers";

function fakeUpdate() {
  return {
    version: "0.2.0",
    notes: "新功能",
    install: vi.fn(async (onProgress: (p: number) => void) => {
      onProgress(50);
      onProgress(100);
    }),
  };
}

describe("自動更新", () => {
  beforeEach(() => resetPlatform());

  it("啟動時檢查，有新版顯示通知，安裝後重新啟動", async () => {
    const u = fakeUpdate();
    platform.checkForUpdate.mockResolvedValue(u);
    renderApp({ checkUpdatesOnStartup: true });

    const banner = await screen.findByRole("status");
    expect(banner).toHaveTextContent("有新版本 0.2.0");
    await userEvent.click(within(banner).getByRole("button", { name: "更新並重新啟動" }));

    expect(u.install).toHaveBeenCalled();
    await waitFor(() => expect(platform.relaunchApp).toHaveBeenCalled());
  });

  it("關閉啟動檢查時不檢查", async () => {
    renderApp({ checkUpdatesOnStartup: false });
    await new Promise((r) => setTimeout(r, 10));
    expect(platform.checkForUpdate).not.toHaveBeenCalled();
  });

  it("稍後可以關掉通知", async () => {
    platform.checkForUpdate.mockResolvedValue(fakeUpdate());
    renderApp({ checkUpdatesOnStartup: true });
    await userEvent.click(await screen.findByRole("button", { name: "稍後" }));
    expect(screen.queryByRole("status")).toBeNull();
  });

  it("啟動檢查失敗不打擾使用者", async () => {
    platform.checkForUpdate.mockRejectedValue(new Error("offline"));
    renderApp({ checkUpdatesOnStartup: true });
    await waitFor(() => expect(platform.checkForUpdate).toHaveBeenCalled());
    expect(screen.queryByRole("status")).toBeNull();
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("設定 › 關於手動檢查：已是最新 / 失敗訊息", async () => {
    renderApp();
    const user = userEvent.setup();
    await user.click(within(screen.getByRole("navigation")).getByRole("button", { name: "設定" }));
    await user.click(within(screen.getByRole("main")).getByRole("button", { name: /^關於/ }));
    expect(await screen.findByText("v0.1.0")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "立即檢查更新" }));
    expect(await screen.findByText("已是最新版本")).toBeInTheDocument();

    platform.checkForUpdate.mockRejectedValue(new Error("offline"));
    await user.click(screen.getByRole("button", { name: "立即檢查更新" }));
    expect(await screen.findByText("檢查更新失敗：offline")).toBeInTheDocument();
  });

  it("手動檢查有新版時顯示通知", async () => {
    platform.checkForUpdate.mockResolvedValue(fakeUpdate());
    renderApp();
    const user = userEvent.setup();
    await user.click(within(screen.getByRole("navigation")).getByRole("button", { name: "設定" }));
    await user.click(within(screen.getByRole("main")).getByRole("button", { name: /^關於/ }));
    await user.click(screen.getByRole("button", { name: "立即檢查更新" }));
    expect(await screen.findByRole("status")).toHaveTextContent("有新版本 0.2.0");
  });
});
