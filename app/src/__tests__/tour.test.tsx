import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../api", async (orig) => ({ ...(await orig<typeof import("../api")>()), processText: vi.fn() }));
vi.mock("../platform", async () => (await import("./mockPlatform")).platform);

import { loadSettings } from "../settings";
import { holeOf, placeCard, TOUR_STEPS } from "../tour";
import { platform, renderApp, resetPlatform } from "./helpers";

const tour = () => screen.getByRole("dialog", { name: "使用導覽" });
const atStep = (n: number) => expect(within(tour()).getByText(`${n} / 12`)).toBeInTheDocument();

describe("首次使用導覽", () => {
  beforeEach(() => resetPlatform());

  it("第一次開啟從歡迎開始，共 12 步", () => {
    renderApp({ tourDone: false });
    atStep(1);
    expect(within(tour()).getByRole("heading", { name: /歡迎使用 RustSplitter/ })).toBeInTheDocument();
  });

  it("已看過不顯示", () => {
    renderApp({ tourDone: true });
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("每個目標在工具頁都找得到，而且只有一個", () => {
    renderApp({ tourDone: true });
    for (const name of TOUR_STEPS.flatMap((s) => [...s.targets])) {
      expect(document.querySelectorAll(`[data-tour="${name}"]`), name).toHaveLength(1);
    }
  });

  it("用按鈕走完全部步驟後記住", async () => {
    renderApp({ tourDone: false });
    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: "下一步" }));
    atStep(2);
    await user.click(screen.getByRole("button", { name: "上一步" }));
    atStep(1);
    for (let i = 0; i < 11; i++) await user.click(screen.getByRole("button", { name: "下一步" }));
    atStep(12);
    expect(screen.queryByRole("button", { name: "略過" })).toBeNull();
    await user.click(screen.getByRole("button", { name: "開始使用" }));
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(loadSettings().tourDone).toBe(true);
  });

  it("方向鍵、空白鍵與 Enter 切換步驟", async () => {
    renderApp({ tourDone: false });
    const user = userEvent.setup();
    await user.keyboard("{ArrowLeft}");
    atStep(1);
    await user.keyboard("{ArrowRight}");
    atStep(2);
    await user.keyboard(" ");
    atStep(3);
    await user.keyboard("{Enter}");
    atStep(4);
    await user.keyboard("{ArrowLeft}");
    atStep(3);
    // 焦點不在說明卡上（例如點過遮罩）時，空白鍵一樣有效。
    (document.activeElement as HTMLElement).blur();
    await user.keyboard(" ");
    atStep(4);
  });

  it("最後一步按空白鍵等於完成", async () => {
    renderApp({ tourDone: false });
    const user = userEvent.setup();
    await user.keyboard("{ArrowRight}".repeat(11));
    atStep(12);
    await user.keyboard(" ");
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(loadSettings().tourDone).toBe(true);
  });

  it("Tab 只在說明卡裡移動，可以用鍵盤按略過", async () => {
    renderApp({ tourDone: false });
    const user = userEvent.setup();
    expect(screen.getByRole("button", { name: "下一步" })).toHaveFocus();
    await user.tab();
    expect(screen.getByRole("button", { name: "略過" })).toHaveFocus();
    await user.tab();
    expect(screen.getByRole("button", { name: "下一步" })).toHaveFocus();
    await user.tab({ shift: true });
    await user.keyboard(" ");
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("導覽期間不觸發快捷鍵，結束後恢復", async () => {
    renderApp({ tourDone: false });
    const user = userEvent.setup();
    await user.keyboard("{F1}");
    await user.keyboard("{Alt>}p{/Alt}");
    atStep(1);
    expect(platform.readText).not.toHaveBeenCalled();
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(loadSettings().tourDone).toBe(true);
    await user.keyboard("{Alt>}p{/Alt}");
    await waitFor(() => expect(platform.readText).toHaveBeenCalled());
  });

  it("說明帶入目前的快捷鍵", async () => {
    renderApp({ tourDone: false, shortcuts: { help: ["Ctrl+H"] } });
    await userEvent.keyboard("{ArrowRight}".repeat(11));
    expect(tour()).toHaveTextContent("按 Ctrl+H 可以開啟完整的使用說明");
  });

  it("可從工具頁的「導覽」重新播放", async () => {
    renderApp({ tourDone: true });
    await userEvent.click(screen.getByRole("button", { name: "導覽" }));
    atStep(1);
  });
});

describe("導覽的位置計算", () => {
  const area = { width: 1000, height: 640 };
  const card = { width: 360, height: 200 };

  it("外框是所有目標的聯集加 6 px，不超出視窗", () => {
    const a = { left: 100, top: 20, width: 50, height: 30 };
    const b = { left: 200, top: 10, width: 80, height: 30 };
    expect(holeOf([a, b], area)).toEqual({ left: 94, top: 4, width: 192, height: 52 });
    expect(holeOf([{ left: 0, top: 0, width: 56, height: 640 }], area)).toEqual({ left: 0, top: 0, width: 62, height: 640 });
  });

  it("看不到的目標不算", () => {
    expect(holeOf([{ left: 5, top: 5, width: 0, height: 0 }], area)).toBeNull();
    expect(holeOf([], area)).toBeNull();
  });

  it("沒有目標時置中", () => {
    expect(placeCard(null, card, area)).toEqual({ left: 320, top: 220 });
  });

  it.each([
    ["下方", { left: 400, top: 50, width: 100, height: 40 }, { left: 400, top: 104 }],
    ["上方", { left: 400, top: 500, width: 100, height: 100 }, { left: 400, top: 286 }],
    ["右側", { left: 0, top: 0, width: 62, height: 640 }, { left: 76, top: 12 }],
    ["左側", { left: 500, top: 60, width: 490, height: 560 }, { left: 126, top: 60 }],
    ["疊在中間", { left: 100, top: 20, width: 800, height: 600 }, { left: 320, top: 220 }],
  ])("放在目標的%s", (_, hole, expected) => {
    expect(placeCard(hole, card, area)).toEqual(expected);
  });
});
