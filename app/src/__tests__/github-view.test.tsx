import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../platform", async () => (await import("./mockPlatform")).platform);

import { platform, renderApp, resetPlatform } from "./helpers";

async function openGitHub() {
  renderApp();
  const user = userEvent.setup();
  const nav = within(screen.getByRole("navigation"));
  await user.click(nav.getByRole("button", { name: "GitHub" }));
  return { user, nav };
}

describe("內建瀏覽器", () => {
  beforeEach(() => resetPlatform());

  it("側邊欄開啟網頁，離開時關閉", async () => {
    const { user, nav } = await openGitHub();
    expect(platform.browser.open).toHaveBeenCalledTimes(1);
    expect(nav.getByRole("button", { name: "GitHub" })).toHaveAttribute("aria-current", "page");
    expect(platform.browser.close).not.toHaveBeenCalled();

    await user.click(nav.getByRole("button", { name: "工具" }));
    expect(platform.browser.close).toHaveBeenCalledTimes(1);
  });

  it("工具列操作網頁", async () => {
    const { user } = await openGitHub();
    for (const name of ["上一頁", "下一頁", "回到專案首頁", "重新整理"]) {
      await user.click(screen.getByRole("button", { name }));
    }
    expect(platform.browser.act.mock.calls.flat()).toEqual(["back", "forward", "home", "reload"]);
  });

  it("用瀏覽器開啟目前這一頁", async () => {
    const { user } = await openGitHub();
    await user.click(screen.getByRole("button", { name: "用瀏覽器開啟" }));
    expect(platform.openExternal).toHaveBeenCalledWith("https://github.com/m121752332/RustSplitter/issues");
  });

  it("無法內嵌時改提供瀏覽器按鈕", async () => {
    platform.browser.open.mockRejectedValue("not supported");
    const { user } = await openGitHub();
    expect(await screen.findByText(/無法在程式內顯示網頁/)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "上一頁" })).toBeNull();
    await user.click(screen.getByRole("button", { name: "用瀏覽器開啟" }));
    expect(platform.openExternal).toHaveBeenCalledWith("https://github.com/m121752332/RustSplitter");
  });

  it("開啟失敗會顯示原因", async () => {
    platform.openExternal.mockRejectedValue("Not allowed to open url");
    const { user } = await openGitHub();
    await user.click(screen.getByRole("button", { name: "用瀏覽器開啟" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("操作失敗：Not allowed to open url");
  });
});
