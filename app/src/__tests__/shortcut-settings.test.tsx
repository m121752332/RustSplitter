import { fireEvent, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const api = vi.hoisted(() => ({ pasteText: vi.fn(), appendText: vi.fn(async () => ({ items: ["A"], added: 1, skipped: 0, duplicates: [] })), buildSql: vi.fn() }));
vi.mock("../api", async (orig) => ({ ...(await orig<typeof import("../api")>()), ...api }));
vi.mock("../platform", async () => (await import("./mockPlatform")).platform);

import { loadSettings } from "../settings";
import { platform, renderApp, resetPlatform } from "./helpers";

const row = (name: string) => screen.getByText(name, { selector: ".shortcut-name" }).closest("li")!;
const edit = (name: string) => within(row(name)).getByRole("button", { name: /^修改/ });

function openPage(settings = {}) {
  renderApp(settings);
  const user = userEvent.setup();
  fireEvent.keyDown(window, { key: "/", code: "Slash", ctrlKey: true, metaKey: false });
  return user;
}

describe("鍵盤快捷鍵設定", () => {
  beforeEach(() => {
    resetPlatform();
    platform.readText.mockImplementation(async () => "A\nB");
    api.pasteText.mockResolvedValue({ items: ["A", "B"], duplicates: [], pastedCount: 2 });
    api.buildSql.mockResolvedValue({ sql: "ima01 IN ('A','B')", groups: 1, placeholderColumn: false, quotedAll: false });
  });
  afterEach(() => vi.restoreAllMocks());

  it("改鍵後新按鍵生效、舊按鍵失效，並儲存", async () => {
    const user = openPage();
    await user.click(edit("資料貼上"));
    await user.keyboard("{Control>}{Shift>}Y{/Shift}{/Control}");
    expect(row("資料貼上")).toHaveTextContent("CtrlShiftY");
    expect(row("資料貼上")).toHaveTextContent("已變更");
    expect(loadSettings().shortcuts).toEqual({ paste: ["Ctrl+Shift+Y"] });

    await user.keyboard("{Escape}{Alt>}p{/Alt}");
    expect(platform.readText).not.toHaveBeenCalled();
    await user.keyboard("{Control>}{Shift>}Y{/Shift}{/Control}");
    expect(await screen.findByText("已貼上 2 筆")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "資料貼上" })).toHaveAttribute("title", "資料貼上 (Ctrl+Shift+Y)");
  });

  it("和其他動作重複時先詢問，同意後才改", async () => {
    const user = openPage();
    await user.click(edit("複製 SQL"));
    await user.keyboard("{Alt>}p{/Alt}");
    expect(within(row("複製 SQL")).getByRole("alert")).toHaveTextContent("Alt+P 已用於「資料貼上」");
    expect(loadSettings().shortcuts).toEqual({});
    await user.click(screen.getByRole("button", { name: "改用在這裡" }));
    expect(row("複製 SQL")).toHaveTextContent("AltP");
    expect(row("資料貼上")).not.toHaveTextContent("AltP");
  });

  it("錄製時擋下保留鍵與單一字母，Esc 只取消錄製", async () => {
    const user = openPage();
    await user.click(edit("複製 SQL"));
    await user.keyboard("{Control>}c{/Control}");
    expect(screen.getByRole("alert")).toHaveTextContent("系統保留");
    await user.keyboard("k");
    expect(screen.getByRole("alert")).toHaveTextContent("影響打字");
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("alert")).toBeNull();
    expect(screen.getByRole("heading", { name: "鍵盤快捷鍵" })).toBeInTheDocument();
    expect(loadSettings().shortcuts).toEqual({});
  });

  it("加一組、清除、單項與全部恢復預設", async () => {
    const user = openPage();
    await user.click(within(row("複製 SQL")).getByRole("button", { name: /^加一組/ }));
    await user.keyboard("{F8}");
    expect(row("複製 SQL")).toHaveTextContent("AltS或F8");
    await user.click(within(row("複製 SQL")).getByRole("button", { name: /^恢復預設/ }));
    expect(loadSettings().shortcuts).toEqual({});

    await user.click(edit("清空資料"));
    await user.click(screen.getByRole("button", { name: "清除" }));
    expect(row("清空資料")).toHaveTextContent("無");
    await user.click(screen.getByRole("button", { name: "全部恢復預設" }));
    expect(row("清空資料")).toHaveTextContent("CtrlShiftDelete");
  });

  it("文字搜尋、按鍵搜尋與只看已變更", async () => {
    const user = openPage({ shortcuts: { copySql: ["F8"] } });
    const names = () => [...document.querySelectorAll(".shortcut-name")].map((el) => el.firstChild!.textContent);
    await user.type(screen.getByRole("searchbox"), "sql");
    expect(names()).toEqual(["複製 SQL", "顯示／隱藏 SQL 條件"]);
    await user.click(screen.getByRole("button", { name: "用按鍵搜尋" }));
    await user.keyboard("{Control>}b{/Control}");
    expect(names()).toEqual(["展開／收合側邊欄"]);
    await user.click(screen.getByRole("button", { name: "用按鍵搜尋" }));
    await user.click(screen.getByRole("button", { name: "已變更" }));
    expect(names()).toEqual(["複製 SQL"]);
  });

  it("macOS 顯示 ⌘ 並使用自己的預設值", async () => {
    vi.spyOn(navigator, "userAgent", "get").mockReturnValue("Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)");
    renderApp();
    fireEvent.keyDown(window, { key: "√", code: "KeyV", altKey: true, metaKey: true });
    expect(platform.readText).toHaveBeenCalledTimes(1);
    fireEvent.keyDown(window, { key: "/", code: "Slash", metaKey: true });
    expect(row("追加貼上")).toHaveTextContent("⌥⌘V");
    expect(screen.getByText("預設值依 macOS 的使用習慣配置")).toBeInTheDocument();
  });
});

describe("在輸入框打字時", () => {
  it("Windows 的 Ctrl+Shift+V 留給純文字貼上，Alt+P 仍貼到資料表", () => {
    resetPlatform();
    renderApp();
    const joined = screen.getByLabelText("PIP 分隔資料");
    expect(fireEvent.keyDown(joined, { key: "V", code: "KeyV", ctrlKey: true, shiftKey: true })).toBe(true);
    expect(platform.readText).not.toHaveBeenCalled();
    expect(fireEvent.keyDown(joined, { key: "p", code: "KeyP", altKey: true })).toBe(false);
    expect(platform.readText).toHaveBeenCalledTimes(1);
  });
});

describe("資料表快捷鍵", () => {
  beforeEach(() => {
    resetPlatform();
    platform.readText.mockImplementation(async () => "A\nB");
    api.pasteText.mockResolvedValue({ items: ["A", "B"], duplicates: [], pastedCount: 2 });
    api.buildSql.mockResolvedValue({ sql: "", groups: 0, placeholderColumn: false, quotedAll: false });
  });

  it("F2 編輯、自訂的刪除鍵只在選取列時作用", async () => {
    renderApp({ shortcuts: { removeRow: ["Backspace"] } });
    const user = userEvent.setup();
    await user.keyboard("{Alt>}p{/Alt}");
    const cell = await screen.findByRole("cell", { name: "A" });
    await user.type(screen.getByLabelText("PIP 分隔資料"), "{Backspace}|B");
    expect(screen.getAllByRole("row")).toHaveLength(3);

    await user.click(cell.isConnected ? cell : screen.getAllByRole("cell")[1]);
    fireEvent.keyDown(document.querySelector(".grid")!, { key: "F2", code: "F2" });
    const input = screen.getByRole("textbox", { name: "資料內容" });
    await user.type(input, "X{Backspace}{Enter}");
    expect(screen.getAllByRole("row")).toHaveLength(3);
    await user.click(screen.getAllByRole("cell")[1]);
    fireEvent.keyDown(document.querySelector(".grid")!, { key: "Backspace", code: "Backspace" });
    expect(screen.getAllByRole("row")).toHaveLength(2);
  });
});
