import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../api", async (orig) => ({ ...(await orig<typeof import("../api")>()), processText: vi.fn() }));
vi.mock("../platform", async () => (await import("./mockPlatform")).platform);

import { platform, renderApp, resetPlatform } from "./helpers";

async function openAbout() {
  renderApp();
  const user = userEvent.setup();
  await user.click(within(screen.getByRole("navigation")).getByRole("button", { name: "關於" }));
  return user;
}

describe("關於頁", () => {
  beforeEach(() => resetPlatform());

  it("側欄標示目前頁面，顯示版本與兩張資訊卡", async () => {
    await openAbout();
    expect(within(screen.getByRole("navigation")).getByRole("button", { name: "關於" })).toHaveAttribute("aria-current", "page");
    expect(await screen.findByText("v0.1.0")).toBeInTheDocument();
    expect(await screen.findByText("Rust 1.99.1")).toBeInTheDocument();
    expect(await screen.findByText("Tauri 2.13.1")).toBeInTheDocument();
    // 每個版本前面都標明角色。
    const role = (tech: RegExp) => screen.getByText(tech).previousElementSibling;
    expect(role(/^Rust 1/)).toHaveTextContent("後端");
    expect(role(/^Tauri/)).toHaveTextContent("桌面框架");
    expect(role(/^React/)).toHaveTextContent("前端（UI 畫面）");
    for (const h of ["RustSplitter", "應用程式資訊", "技術資訊"]) {
      expect(screen.getByRole("heading", { name: h })).toBeInTheDocument();
    }
  });

  it("不放重新播放導覽，導覽只從工具頁開", async () => {
    await openAbout();
    expect(screen.queryByRole("button", { name: /導覽/ })).toBeNull();
  });

  it("GitHub 連結開啟內建瀏覽器", async () => {
    const user = await openAbout();
    await user.click(screen.getByRole("button", { name: "github.com/m121752332/RustSplitter" }));
    expect(platform.browser.open).toHaveBeenCalledTimes(1);
  });

  it("讀不到版本時只顯示名稱", async () => {
    platform.getRustVersion.mockRejectedValueOnce(new Error("x"));
    platform.getFrameworkVersion.mockRejectedValueOnce(new Error("x"));
    await openAbout();
    expect(await screen.findByText("Rust")).toBeInTheDocument();
    expect(await screen.findByText("Tauri")).toBeInTheDocument();
  });
});
