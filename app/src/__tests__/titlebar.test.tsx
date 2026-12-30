import { act, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../platform", async () => (await import("./mockPlatform")).platform);

import { loadSettings } from "../settings";
import { platform, renderApp, resetPlatform } from "./helpers";

const { appWindow } = platform;
const UA = {
  windows: "Mozilla/5.0 (Windows NT 10.0; Win64; x64)",
  mac: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)",
  linux: "Mozilla/5.0 (X11; Linux x86_64)",
};
const on = (os: keyof typeof UA) => vi.spyOn(navigator, "userAgent", "get").mockReturnValue(UA[os]);
const nav = () => screen.getByRole("navigation");
const bar = () => document.querySelector<HTMLElement>(".titlebar");
const edges = () => document.querySelectorAll(".resize-edge");
const report = async (state: { maximized: boolean; fullscreen: boolean }) =>
  act(async () => appWindow.watch.mock.calls.at(-1)![0](state));

describe("精簡標題列", () => {
  beforeEach(() => resetPlatform());
  afterEach(() => vi.restoreAllMocks());

  it("預設用系統標題列，在一般設定開啟後立即套用並儲存", async () => {
    renderApp();
    const user = userEvent.setup();
    expect(bar()).toBeNull();
    expect(appWindow.setCompact).toHaveBeenLastCalledWith(false);

    await user.click(within(nav()).getByRole("button", { name: "設定" }));
    await user.click(within(screen.getByRole("main")).getByRole("button", { name: /^一般/ }));
    await user.click(screen.getByRole("switch", { name: "精簡標題列" }));
    expect(bar()).toBeInTheDocument();
    expect(appWindow.setCompact).toHaveBeenLastCalledWith(true);
    expect(loadSettings().compactTitleBar).toBe(true);
  });

  it("側邊欄開關移到標題列，只留一顆", async () => {
    renderApp({ compactTitleBar: true });
    const toggle = screen.getByRole("button", { name: "展開側邊欄" });
    expect(bar()).toContainElement(toggle);
    await userEvent.setup().click(toggle);
    expect(within(bar()!).getByRole("button", { name: "收合側邊欄" })).toBeInTheDocument();
    expect(document.querySelector(".shell")).not.toHaveClass("collapsed");
  });

  it("視窗按鈕呼叫對應的動作，最大化後變成還原", async () => {
    on("windows");
    renderApp({ compactTitleBar: true });
    const user = userEvent.setup();
    const button = (name: string) => within(bar()!).getByRole("button", { name });
    await user.click(button("最小化"));
    expect(appWindow.minimize).toHaveBeenCalledOnce();
    await user.click(button("最大化"));
    expect(appWindow.toggleMaximize).toHaveBeenCalledOnce();
    await report({ maximized: true, fullscreen: false });
    await user.click(button("還原"));
    expect(appWindow.toggleMaximize).toHaveBeenCalledTimes(2);
    await user.click(button("關閉"));
    expect(appWindow.close).toHaveBeenCalledOnce();
  });

  it("Windows 回報最大化按鈕的位置，滑過狀態由原生端通知，關閉後移除", async () => {
    on("windows");
    const { unmount } = renderApp({ compactTitleBar: true });
    expect(edges()).toHaveLength(0);
    expect(document.querySelector(".titlebar-drag")).toHaveAttribute("data-tauri-drag-region");
    await act(async () => appWindow.onMaximizeHover.mock.calls[0][0](true));
    expect(within(bar()!).getByRole("button", { name: "最大化" })).toHaveClass("hover");
    unmount();
    expect(appWindow.setMaximizeButton).toHaveBeenLastCalledWith(null);
  });

  it("macOS 用系統的紅黃綠按鈕，全螢幕時不留位置", async () => {
    on("mac");
    renderApp({ compactTitleBar: true });
    expect(within(bar()!).getAllByRole("button")).toHaveLength(1);
    expect(bar()).toHaveClass("mac");
    expect(edges()).toHaveLength(0);
    expect(appWindow.onMaximizeHover).not.toHaveBeenCalled();
    await report({ maximized: false, fullscreen: true });
    expect(bar()).toHaveClass("fullscreen");
  });

  it("Linux 有四邊四角的縮放區，最大化時收起來", async () => {
    on("linux");
    renderApp({ compactTitleBar: true });
    expect(edges()).toHaveLength(8);
    expect(appWindow.onMaximizeHover).not.toHaveBeenCalled();
    await report({ maximized: true, fullscreen: false });
    expect(edges()).toHaveLength(0);
  });
});
