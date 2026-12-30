import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../platform", async () => (await import("./mockPlatform")).platform);

import { monthText, sizeText, stampOf } from "../screenshots";
import { loadSettings } from "../settings";
import { platform, renderApp, resetPlatform } from "./helpers";

const shots = platform.screenshots;
const shot = (name: string, modified: number, size = 1024) => ({ path: `/s/${name}`, name, modified, size });
const MONTHS = [
  { key: "202612", path: "/s/202612", shots: [shot("c.png", 30), shot("b.png", 20)] },
  { key: "202611", path: "/s/202611", shots: [shot("a.png", 10)] },
  { key: null, path: "/s", shots: [shot("loose.png", 5)] },
];

async function openPage(months: unknown[] = MONTHS) {
  shots.list.mockResolvedValue({ folder: "/s", months });
  const user = userEvent.setup();
  renderApp({ screenshotFolder: "/s" });
  await user.click(within(screen.getByRole("navigation")).getByRole("button", { name: "截圖" }));
  await waitFor(() => expect(shots.list).toHaveBeenCalledWith("/s"));
  return user;
}
const items = () => screen.getAllByRole("treeitem").map((el) => el.querySelector("strong")!.textContent);
const selected = () => screen.getByRole("treeitem", { selected: true }).querySelector("strong")!.textContent;
const confirm = async (user: ReturnType<typeof userEvent.setup>, name: string) =>
  user.click(within(await screen.findByRole("alertdialog")).getByRole("button", { name }));

describe("顯示格式", () => {
  it("檔名時間、大小、月份", () => {
    expect(stampOf(new Date(2026, 0, 2, 3, 4, 5))).toBe("20260102_030405");
    expect([512, 1536, 1.5 * 1024 * 1024].map(sizeText)).toEqual(["512 B", "1.5 KB", "1.5 MB"]);
    expect(monthText("202612")).toBe("2026/12");
  });
});

describe("拍截圖", () => {
  beforeEach(() => resetPlatform());

  it("Alt+F5 在任何頁面都能拍，拍的時候藏起通知", async () => {
    let hidden: unknown;
    shots.capture.mockImplementation(async () => {
      hidden = document.documentElement.dataset.capturing;
      return shot("x.png", 1);
    });
    renderApp({ screenshotFolder: "/data" });
    await userEvent.keyboard("{F1}{Alt>}{F5}{/Alt}");
    expect(await screen.findByText("已儲存截圖：x.png")).toBeInTheDocument();
    expect(shots.capture).toHaveBeenCalledWith("/data", expect.stringMatching(/^\d{8}_\d{6}$/));
    expect(hidden).toBe("");
    expect(document.documentElement).not.toHaveAttribute("data-capturing");
  });

  it("失敗時顯示原因，之後還能再拍", async () => {
    shots.capture.mockRejectedValueOnce("磁碟已滿");
    renderApp();
    await userEvent.keyboard("{Alt>}{F5}{/Alt}");
    expect(await screen.findByText("截圖失敗：磁碟已滿")).toBeInTheDocument();
    expect(document.documentElement).not.toHaveAttribute("data-capturing");
    await userEvent.keyboard("{Alt>}{F5}{/Alt}");
    expect(await screen.findByText(/已儲存截圖/)).toBeInTheDocument();
  });
});

describe("截圖管理頁", () => {
  beforeEach(() => resetPlatform());

  it("依月份分組，只展開最新的月份並選取最新一張", async () => {
    await openPage();
    await waitFor(() => expect(items()).toEqual(["202612", "c.png", "b.png", "202611", "未分類"]));
    expect(selected()).toBe("c.png");
    expect(await screen.findByRole("img", { name: "c.png" })).toHaveAttribute("src", "blob:/s/c.png");
    expect(screen.getByText("截圖資料夾：/s · 共 4 張")).toBeInTheDocument();
  });

  it("沒有截圖時顯示快捷鍵提示", async () => {
    await openPage([]);
    expect(await screen.findByText(/按 Alt\+F5/)).toBeInTheDocument();
  });

  it("讀不到資料夾時顯示原因", async () => {
    shots.list.mockRejectedValue("拒絕存取");
    renderApp();
    await userEvent.click(within(screen.getByRole("navigation")).getByRole("button", { name: "截圖" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("無法讀取截圖：拒絕存取");
  });

  it("鍵盤操作：上下選取、展開收合、開啟、複製", async () => {
    const user = await openPage();
    (await screen.findByRole("tree")).focus();
    await user.keyboard("{ArrowDown}{Control>}c{/Control}");
    expect(shots.copy).toHaveBeenCalledWith("/s/b.png");
    expect(await screen.findByText("已將截圖複製到剪貼簿")).toBeInTheDocument();
    await user.keyboard("{Enter}");
    expect(shots.open).toHaveBeenCalledWith("/s/b.png");
    await user.keyboard("{ArrowDown}{ArrowRight}{ArrowDown}");
    expect(selected()).toBe("a.png");
    expect(items()).toEqual(["202612", "c.png", "b.png", "202611", "a.png", "未分類"]);
    await user.keyboard("{ArrowLeft}{ArrowLeft}");
    expect(selected()).toBe("202611");
    expect(items()).toEqual(["202612", "c.png", "b.png", "202611", "未分類"]);
  });

  it("刪除前先確認，刪除後選下一張", async () => {
    const user = await openPage();
    await user.click(await screen.findByRole("button", { name: "刪除" }));
    await confirm(user, "取消");
    expect(shots.delete).not.toHaveBeenCalled();

    shots.list.mockResolvedValue({ folder: "/s", months: [{ ...MONTHS[0], shots: [MONTHS[0].shots[1]] }, ...MONTHS.slice(1)] });
    await user.keyboard("{Delete}");
    await confirm(user, "刪除");
    expect(shots.delete).toHaveBeenCalledWith("/s/c.png");
    await waitFor(() => expect(selected()).toBe("b.png"));
    expect(screen.getByText("已刪除截圖：c.png")).toBeInTheDocument();
  });

  it("刪除整個月份", async () => {
    shots.deleteMonth.mockResolvedValue(2);
    const user = await openPage();
    await user.click((await screen.findAllByRole("treeitem"))[0]);
    await user.click(screen.getByRole("button", { name: "刪除整個月份" }));
    expect(screen.getByText(/要刪除「202612」的 2 張截圖嗎/)).toBeInTheDocument();
    shots.list.mockResolvedValue({ folder: "/s", months: MONTHS.slice(1) });
    await confirm(user, "刪除整個月份");
    expect(shots.deleteMonth).toHaveBeenCalledWith("/s", "202612");
    await waitFor(() => expect(items()).toEqual(["202611", "a.png", "未分類"]));
  });

  it("Esc 只關確認對話框，不離開這一頁", async () => {
    const user = await openPage();
    await user.click(await screen.findByRole("button", { name: "刪除" }));
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("alertdialog")).toBeNull();
    expect(screen.getByRole("heading", { name: "截圖管理" })).toBeInTheDocument();
  });
});

describe("截圖資料夾設定", () => {
  beforeEach(() => resetPlatform());

  it("變更後記住，還原預設清回空字串", async () => {
    shots.pickFolder.mockResolvedValueOnce(null).mockResolvedValueOnce("/data/shots");
    const user = userEvent.setup();
    renderApp();
    await user.keyboard("{Control>},{/Control}");
    await user.click(within(screen.getByRole("main")).getByRole("button", { name: /^一般/ }));
    expect(await screen.findByText(/RustSplitter \(預設\)$/)).toBeInTheDocument();
    const [change, reset] = ["變更…", "還原預設"].map((name) => screen.getByRole("button", { name }));
    expect(reset).toBeDisabled();
    await user.click(change); // 取消選擇
    expect(loadSettings().screenshotFolder).toBe("");
    await user.click(change);
    expect(await screen.findByText(/位置：\/data\/shots$/)).toBeInTheDocument();
    expect(loadSettings().screenshotFolder).toBe("/data/shots");
    await user.click(reset);
    expect(loadSettings().screenshotFolder).toBe("");
  });

  it("一般分類卡片的摘要只顯示最後一層資料夾", async () => {
    const user = userEvent.setup();
    renderApp({ screenshotFolder: "D:\\資料\\我的截圖" });
    await user.keyboard("{Control>},{/Control}");
    expect(within(screen.getByRole("main")).getByRole("button", { name: /^一般/ })).toHaveTextContent("截圖資料夾 我的截圖");
  });
});
