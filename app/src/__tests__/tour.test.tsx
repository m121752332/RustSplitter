import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../api", async (orig) => ({ ...(await orig<typeof import("../api")>()), processText: vi.fn() }));
vi.mock("../platform", async () => (await import("./mockPlatform")).platform);

import { loadSettings } from "../settings";
import { renderApp, resetPlatform } from "./helpers";

const tour = () => screen.getByRole("dialog", { name: /導覽/ });

describe("首次使用導覽", () => {
  beforeEach(() => resetPlatform());

  it("第一次開啟顯示導覽，已看過就不顯示", () => {
    renderApp({ tourDone: false });
    expect(within(tour()).getByText("1 / 4")).toBeInTheDocument();
    expect(within(tour()).getByRole("heading", { name: "資料貼上" })).toBeInTheDocument();
  });

  it("已看過不顯示", () => {
    renderApp({ tourDone: true });
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("下一步、上一步、完成後記住", async () => {
    renderApp({ tourDone: false });
    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: "下一步" }));
    expect(within(tour()).getByText("2 / 4")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "上一步" }));
    expect(within(tour()).getByText("1 / 4")).toBeInTheDocument();
    for (let i = 0; i < 3; i++) await user.click(screen.getByRole("button", { name: "下一步" }));
    expect(screen.queryByRole("button", { name: "下一步" })).toBeNull();
    await user.click(screen.getByRole("button", { name: "開始使用" }));

    expect(screen.queryByRole("dialog")).toBeNull();
    expect(loadSettings().tourDone).toBe(true);
  });

  it("略過也記住，且目前步驟的目標被標示", async () => {
    renderApp({ tourDone: false });
    expect(document.querySelector('[data-tour="paste"]')).toHaveAttribute("data-tour-active", "true");
    await userEvent.click(screen.getByRole("button", { name: "略過" }));
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(loadSettings().tourDone).toBe(true);
  });

  it("Esc 等同略過", async () => {
    renderApp({ tourDone: false });
    await userEvent.keyboard("{Escape}");
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(loadSettings().tourDone).toBe(true);
  });

  it("可從設定 › 關於重新播放", async () => {
    renderApp({ tourDone: true });
    const user = userEvent.setup();
    await user.click(within(screen.getByRole("navigation")).getByRole("button", { name: "設定" }));
    await user.click(within(screen.getByRole("main")).getByRole("button", { name: /^關於/ }));
    await user.click(screen.getByRole("button", { name: "重新播放導覽" }));

    expect(within(tour()).getByText("1 / 4")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "資料貼上" })).toBeInTheDocument();
  });
});
