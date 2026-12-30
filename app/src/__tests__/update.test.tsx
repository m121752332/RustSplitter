import { act, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../api", async (orig) => ({ ...(await orig<typeof import("../api")>()), processText: vi.fn() }));
vi.mock("../platform", async () => (await import("./mockPlatform")).platform);

import type { DownloadProgress } from "../platform";
import { platform, renderApp, resetPlatform } from "./helpers";

const NOTES = "- 新增甲\n- 修正乙\n\n已安裝的使用者可在程式內直接更新。";
const MB = 1024 * 1024;

/** 下載停在 progress 之後，由測試決定完成、失敗或取消。 */
function fakeUpdate(patch: object = {}) {
  let settle: { resolve: (done: boolean) => void; reject: (e: unknown) => void };
  let report: (p: DownloadProgress) => void;
  return {
    version: "0.2.0",
    notes: NOTES,
    date: "2026-12-30T04:00:00Z",
    size: vi.fn(async (): Promise<number | null> => 87.6 * MB),
    download: vi.fn((onProgress: (p: DownloadProgress) => void) => {
      report = onProgress;
      return new Promise<boolean>((resolve, reject) => (settle = { resolve, reject }));
    }),
    cancel: vi.fn(async () => settle?.resolve(false)),
    install: vi.fn(async () => {}),
    progress: (p: DownloadProgress) => act(() => report(p)),
    finish: () => act(async () => settle.resolve(true)),
    fail: (message: string) => act(async () => settle.reject(message)),
    ...patch,
  };
}

const dialog = () => screen.findByRole("dialog", { name: "軟體更新" });
const button = (name: string) => screen.getByRole("button", { name });

async function openWith(u: ReturnType<typeof fakeUpdate>, settings = {}) {
  platform.checkForUpdate.mockResolvedValue(u);
  renderApp({ checkUpdatesOnStartup: true, ...settings });
  return await dialog();
}

describe("更新視窗", () => {
  beforeEach(() => resetPlatform());

  it("啟動時有新版就顯示版本、檔案大小與完整更新內容", async () => {
    const d = await openWith(fakeUpdate());
    expect(within(d).getByRole("heading", { name: "發現新版本 v0.2.0" })).toBeInTheDocument();
    await waitFor(() => expect(d).toHaveTextContent("目前版本 v0.1.0"));
    expect(d).toHaveTextContent("87.6 MB");
    expect(d).toHaveTextContent("發布於 2026/12/30");
    expect(within(d).getAllByRole("listitem").map((li) => li.textContent)).toEqual(["新增甲", "修正乙"]);
    expect(d).toHaveTextContent("已安裝的使用者可在程式內直接更新。");
  });

  it("查不到大小、沒有更新內容時仍可更新", async () => {
    const size = vi.fn(async () => Promise.reject(new Error("offline")));
    const d = await openWith(fakeUpdate({ size, notes: undefined }));
    expect(d).toHaveTextContent("此版本沒有提供更新說明");
    expect(d).not.toHaveTextContent("MB");
    expect(button("立即更新")).toBeEnabled();
  });

  it("下載顯示進度，完成後按重新啟動才安裝", async () => {
    const u = fakeUpdate();
    const d = await openWith(u);
    await userEvent.click(button("立即更新"));
    expect(d).toHaveTextContent("正在連線下載伺服器…");
    u.progress({ received: 25 * MB, total: 100 * MB, bytesPerSecond: 2 * MB });
    expect(d).toHaveTextContent("下載中 25.0 MB / 100.0 MB");
    expect(d).toHaveTextContent("2.0 MB/s");
    expect(within(d).getByRole("progressbar")).toHaveValue(25);
    expect(button("更新中…")).toBeDisabled();

    await u.finish();
    expect(within(d).getByRole("heading", { name: "更新已準備完成" })).toBeInTheDocument();
    expect(u.install).not.toHaveBeenCalled();
    await userEvent.click(button("重新啟動"));
    expect(u.install).toHaveBeenCalled();
    await waitFor(() => expect(platform.relaunchApp).toHaveBeenCalled());
  });

  it("下載中可以取消，之後能重新下載", async () => {
    const u = fakeUpdate();
    await openWith(u);
    await userEvent.click(button("立即更新"));
    await userEvent.click(button("取消"));
    expect(u.cancel).toHaveBeenCalledTimes(1);
    await userEvent.click(await screen.findByRole("button", { name: "立即更新" }));
    expect(u.download).toHaveBeenCalledTimes(2);
    // Esc 在下載中也是取消，視窗留著。
    await userEvent.keyboard("{Escape}");
    expect(await screen.findByRole("button", { name: "立即更新" })).toBeInTheDocument();
    expect(u.install).not.toHaveBeenCalled();
  });

  it("下載失敗顯示原因，可以重試或前往下載頁", async () => {
    const u = fakeUpdate();
    await openWith(u);
    await userEvent.click(button("立即更新"));
    await u.fail("連線中斷");
    expect(screen.getByRole("alert")).toHaveTextContent("更新失敗：連線中斷");
    await userEvent.click(button("前往下載頁"));
    expect(platform.openExternal).toHaveBeenCalledWith("https://github.com/m121752332/RustSplitter/releases/latest");
    await userEvent.click(button("重試"));
    expect(u.download).toHaveBeenCalledTimes(2);
  });

  it("安裝失敗顯示原因，不重新啟動", async () => {
    const u = fakeUpdate({ install: vi.fn(async () => Promise.reject("沒有權限")) });
    await openWith(u);
    await userEvent.click(button("立即更新"));
    await u.finish();
    await userEvent.click(button("重新啟動"));
    expect(await screen.findByRole("alert")).toHaveTextContent("更新失敗：沒有權限");
    expect(platform.relaunchApp).not.toHaveBeenCalled();
  });

  it("稍後再說或 Esc 關閉視窗，開著時不觸發快捷鍵", async () => {
    await openWith(fakeUpdate());
    await userEvent.keyboard("{F1}");
    expect(screen.queryByRole("heading", { level: 1, name: "說明" })).toBeNull();
    await userEvent.click(button("稍後再說"));
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("第一次開啟時先導覽，結束後才顯示更新", async () => {
    platform.checkForUpdate.mockResolvedValue(fakeUpdate());
    renderApp({ checkUpdatesOnStartup: true, tourDone: false });
    await act(async () => {});
    expect(screen.getByRole("dialog", { name: "使用導覽" })).toBeInTheDocument();
    expect(screen.queryByRole("dialog", { name: "軟體更新" })).toBeNull();
    await userEvent.keyboard("{Escape}");
    expect(await dialog()).toBeInTheDocument();
  });

  it("在 GitHub 頁時不顯示（會被內建網頁蓋住），離開後才顯示", async () => {
    let found: (u: unknown) => void = () => {};
    platform.checkForUpdate.mockReturnValue(new Promise((resolve) => (found = resolve)));
    renderApp({ checkUpdatesOnStartup: true });
    const nav = within(screen.getByRole("navigation"));
    await userEvent.click(nav.getByRole("button", { name: "GitHub" }));
    await act(async () => found(fakeUpdate()));
    expect(screen.queryByRole("dialog")).toBeNull();
    await userEvent.click(nav.getByRole("button", { name: "工具" }));
    expect(await dialog()).toBeInTheDocument();
  });
});

describe("檢查更新", () => {
  beforeEach(() => resetPlatform());

  it("關閉啟動檢查時不檢查", async () => {
    renderApp({ checkUpdatesOnStartup: false });
    await act(async () => {});
    expect(platform.checkForUpdate).not.toHaveBeenCalled();
  });

  it("啟動檢查失敗不打擾使用者", async () => {
    platform.checkForUpdate.mockRejectedValue(new Error("offline"));
    renderApp({ checkUpdatesOnStartup: true });
    await waitFor(() => expect(platform.checkForUpdate).toHaveBeenCalled());
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("關於頁手動檢查：已是最新 / 失敗訊息", async () => {
    renderApp();
    const user = userEvent.setup();
    await user.click(within(screen.getByRole("navigation")).getByRole("button", { name: "關於" }));
    expect(await screen.findByText("v0.1.0")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /^v0\.1\.0/ }));
    expect(await screen.findByText("已是最新版本")).toBeInTheDocument();

    platform.checkForUpdate.mockRejectedValue(new Error("offline"));
    await user.click(screen.getByRole("button", { name: /^v0\.1\.0/ }));
    expect(await screen.findByText("檢查更新失敗：offline")).toBeInTheDocument();
  });

  it("手動檢查有新版時開啟視窗，關掉後按鈕仍標示可更新", async () => {
    platform.checkForUpdate.mockResolvedValue(fakeUpdate());
    renderApp();
    const user = userEvent.setup();
    await user.click(within(screen.getByRole("navigation")).getByRole("button", { name: "關於" }));
    await user.click(screen.getByRole("button", { name: /^v0\.1\.0/ }));
    expect(await dialog()).toHaveTextContent("發現新版本 v0.2.0");
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(screen.getByRole("button", { name: /可更新至 v0\.2\.0/ })).toBeInTheDocument();
  });
});

describe("更新後第一次啟動", () => {
  beforeEach(() => resetPlatform());

  it("成功時提示更新完成", async () => {
    platform.takeUpdateResult.mockResolvedValue({ ok: true, version: "0.2.0" });
    renderApp();
    const d = await screen.findByRole("dialog", { name: "更新完成" });
    expect(d).toHaveTextContent("已成功更新至 v0.2.0");
    await userEvent.click(button("確定"));
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("版本沒變時提示更新未完成", async () => {
    platform.takeUpdateResult.mockResolvedValue({ ok: false, version: "0.1.0" });
    renderApp();
    expect(await screen.findByRole("dialog", { name: "更新未完成" })).toHaveTextContent("目前仍為 v0.1.0");
  });
});
