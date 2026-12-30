// 工具頁（比照 C# 版 DataSplitter）的行為測試。
import { act, fireEvent, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

const api = vi.hoisted(() => ({
  pasteText: vi.fn(),
  appendText: vi.fn(),
  splitText: vi.fn(),
  buildSql: vi.fn(),
}));
vi.mock("../api", async (orig) => ({ ...(await orig<typeof import("../api")>()), ...api }));
vi.mock("../platform", async () => (await import("./mockPlatform")).platform);

import { loadSettings } from "../settings";
import { platform, renderApp, resetPlatform } from "./helpers";

const dup = (value: string, count: number) => ({ value, count });

function setup(settings = {}) {
  const user = userEvent.setup();
  renderApp(settings);
  return user;
}

async function pasteABC(user: ReturnType<typeof userEvent.setup>) {
  platform.readText.mockResolvedValue("A\nB\nA\nC");
  api.pasteText.mockResolvedValue({ items: ["A", "B", "C"], duplicates: [dup("A", 2)], pastedCount: 4 });
  await user.click(screen.getByRole("button", { name: "資料貼上" }));
  await screen.findByText("共 3 筆");
}

const rows = () => within(screen.getByRole("table", { name: "資料清單" })).getAllByRole("row").slice(1);
const joined = () => screen.getByLabelText("PIP 分隔資料");
const condition = (sql: string, extra = {}) => ({ sql, groups: 1, placeholderColumn: false, quotedAll: false, ...extra });
const sql = () => screen.getByLabelText("SQL 條件");

describe("工具頁", () => {
  beforeEach(() => {
    resetPlatform();
    for (const f of Object.values(api)) f.mockReset();
    api.buildSql.mockImplementation(async (items: string[], o: { column: string }) =>
      condition(`${o.column} IN (${items.map((i) => `'${i}'`).join(",")})`),
    );
    api.splitText.mockImplementation(async (text: string, d: { kind: string }) => {
      const sep = { pipe: "|", comma: ",", semicolon: ";", colon: ":", whitespace: " " }[d.kind]!;
      return [...new Set(text.split(sep).map((s) => s.trim()).filter(Boolean))];
    });
  });

  it("工具列有分隔符號、語言、主題與導覽", () => {
    setup();
    expect(screen.getByLabelText("分隔符號")).toHaveValue("pipe");
    expect(screen.getByLabelText("語言")).toHaveValue("zh-TW");
    expect(screen.getByLabelText("主題")).toHaveValue("system");
    expect(screen.getByRole("button", { name: "導覽" })).toBeInTheDocument();
  });

  it("尚無資料時顯示提示，重複項與複製停用", () => {
    setup();
    expect(screen.getByText("尚無資料")).toBeInTheDocument();
    expect(screen.getByText("共 0 筆")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "重複項 0" })).toBeDisabled();
  });

  it("資料貼上：讀剪貼簿、填資料表、串成分隔資料並組 SQL", async () => {
    const user = setup();
    await pasteABC(user);

    expect(platform.readText).toHaveBeenCalled();
    expect(api.pasteText).toHaveBeenCalledWith("A\nB\nA\nC");
    expect(rows().map((r) => r.textContent)).toEqual(["1A移除此筆", "2B移除此筆", "3C移除此筆"]);
    expect(joined()).toHaveValue("A|B|C");
    await waitFor(() => expect(sql()).toHaveValue("ima01 IN ('A','B','C')"));
    expect(screen.getByRole("button", { name: "重複項 1" })).toBeEnabled();
  });

  it("重複項視窗列出被略過的值", async () => {
    const user = setup();
    await pasteABC(user);
    await user.click(screen.getByRole("button", { name: "重複項 1" }));

    const dlg = screen.getByRole("dialog", { name: "重複項" });
    expect(within(dlg).getByText("A")).toBeInTheDocument();
    expect(within(dlg).getByText("× 2")).toBeInTheDocument();
    await user.click(within(dlg).getByRole("button", { name: "關閉" }));
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("追加貼上：接在後面並提示略過的筆數", async () => {
    const user = setup();
    await pasteABC(user);
    platform.readText.mockResolvedValue("C\nD");
    api.appendText.mockResolvedValue({ items: ["A", "B", "C", "D"], added: 1, skipped: 1, duplicates: [dup("A", 2), dup("C", 2)] });
    await user.click(screen.getByRole("button", { name: "追加貼上" }));

    expect(api.appendText).toHaveBeenCalledWith(["A", "B", "C"], "C\nD");
    expect(await screen.findByText("已追加 1 筆，略過 1 筆重複")).toBeInTheDocument();
    expect(screen.getByText("共 4 筆")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "重複項 2" })).toBeInTheDocument();
  });

  it("剪貼簿沒有文字時提示", async () => {
    const user = setup();
    platform.readText.mockResolvedValue("  ");
    await user.click(screen.getByRole("button", { name: "資料貼上" }));
    expect(await screen.findByText("剪貼簿沒有文字")).toBeInTheDocument();
    expect(api.pasteText).not.toHaveBeenCalled();
  });

  it("換分隔符號會重新串接", async () => {
    const user = setup();
    await pasteABC(user);
    await user.selectOptions(screen.getByLabelText("分隔符號"), "comma");
    expect(joined()).toHaveValue("A,B,C");
  });

  it("直接編輯分隔資料會更新資料表", async () => {
    const user = setup();
    await user.type(joined(), "x|y|x");
    await waitFor(() => expect(rows()).toHaveLength(2));
    expect(api.splitText).toHaveBeenLastCalledWith("x|y|x", { kind: "pipe" });
    await waitFor(() => expect(sql()).toHaveValue("ima01 IN ('x','y')"));
  });

  it("清空資料：回到初始狀態並提示", async () => {
    const user = setup();
    await pasteABC(user);
    await user.selectOptions(screen.getByLabelText("分隔符號"), "comma");
    await user.click(screen.getByRole("button", { name: "清空資料" }));

    expect(screen.getByText("尚無資料")).toBeInTheDocument();
    expect(joined()).toHaveValue("");
    expect(sql()).toHaveValue("");
    expect(screen.getByLabelText("分隔符號")).toHaveValue("pipe");
    expect(screen.getByText("畫面已清理回初始狀態")).toBeInTheDocument();
  });

  it("移除單筆會重排行號", async () => {
    const user = setup();
    await pasteABC(user);
    await user.click(within(rows()[0]).getByRole("button", { name: "移除此筆" }));
    expect(rows().map((r) => r.textContent)).toEqual(["1B移除此筆", "2C移除此筆"]);
    expect(joined()).toHaveValue("B|C");
  });

  it("雙擊編輯，Enter 確認；改成已存在的值會被拒絕", async () => {
    const user = setup();
    await pasteABC(user);
    await user.dblClick(within(rows()[1]).getByText("B"));
    const editor = screen.getByRole("textbox", { name: "資料內容" });
    await user.clear(editor);
    await user.type(editor, "B2{Enter}");
    expect(joined()).toHaveValue("A|B2|C");

    await user.dblClick(within(rows()[1]).getByText("B2"));
    const editor2 = screen.getByRole("textbox", { name: "資料內容" });
    await user.clear(editor2);
    await user.type(editor2, "A{Enter}");
    expect(await screen.findByText("「A」已經在資料表裡，未修改")).toBeInTheDocument();
    expect(joined()).toHaveValue("A|B2|C");
  });

  it("Esc 取消編輯", async () => {
    const user = setup();
    await pasteABC(user);
    await user.dblClick(within(rows()[0]).getByText("A"));
    await user.type(screen.getByRole("textbox", { name: "資料內容" }), "zzz{Escape}");
    expect(joined()).toHaveValue("A|B|C");
  });

  it("底部新增一筆", async () => {
    const user = setup();
    await user.click(screen.getByRole("button", { name: /新增一筆/ }));
    await user.type(screen.getByRole("textbox", { name: "資料內容" }), "N1{Enter}");
    expect(joined()).toHaveValue("N1");
  });

  it("新增後按 Enter 直接接下一筆，留白按 Enter 或按 Esc 結束", async () => {
    const user = setup();
    await user.click(screen.getByRole("button", { name: /新增一筆/ }));
    await user.keyboard("N1{Enter}N2{Enter}");
    expect(screen.getByRole("textbox", { name: "資料內容" })).toHaveFocus();
    expect(joined()).toHaveValue("N1|N2");
    await user.keyboard("{Enter}");
    expect(rows().map((r) => r.textContent)).toEqual(["1N1移除此筆", "2N2移除此筆"]);

    await user.click(screen.getByRole("button", { name: /新增一筆/ }));
    await user.keyboard("N3{Enter}{Escape}");
    expect(joined()).toHaveValue("N1|N2|N3");
    expect(rows()).toHaveLength(3);
  });

  it("新增的值重複、插在中間、修改既有列或移開焦點時，不接下一筆", async () => {
    const user = setup();
    const editor = () => screen.queryByRole("textbox", { name: "資料內容" });
    await pasteABC(user);
    await user.click(screen.getByRole("button", { name: /新增一筆/ }));
    await user.keyboard("A{Enter}");
    expect(editor()).toBeNull();
    await user.click(within(rows()[0]).getByText("A"));
    await user.keyboard("{Insert}A1{Enter}");
    expect(editor()).toBeNull();
    await user.dblClick(within(rows()[3]).getByText("C"));
    await user.keyboard("2{Enter}");
    expect(editor()).toBeNull();
    await user.click(screen.getByRole("button", { name: /新增一筆/ }));
    await user.keyboard("D");
    await user.click(document.body);
    expect(editor()).toBeNull();
    expect(joined()).toHaveValue("A|A1|B|C2|D");
  });

  it("輸入法選字的 Enter 不會確認", async () => {
    const user = setup();
    await user.click(screen.getByRole("button", { name: /新增一筆/ }));
    const input = screen.getByRole("textbox", { name: "資料內容" });
    await user.type(input, "料");
    fireEvent.keyDown(input, { key: "Enter", isComposing: true });
    fireEvent.keyDown(input, { key: "Enter", keyCode: 229 });
    expect(input).toHaveValue("料");
    expect(input).toBeInTheDocument();
  });

  it("選取某列後按 Insert 插在它下面", async () => {
    const user = setup();
    await pasteABC(user);
    await user.click(within(rows()[0]).getByText("A"));
    await user.keyboard("{Insert}");
    await user.type(screen.getByRole("textbox", { name: "資料內容" }), "A1{Enter}");
    expect(joined()).toHaveValue("A|A1|B|C");
  });

  it("SQL 選項：欄位、每行筆數、數值不加引號，並記住", async () => {
    const user = setup();
    await pasteABC(user);
    await user.click(screen.getByRole("button", { name: "SQL 選項" }));
    const col = screen.getByLabelText("欄位名稱");
    await user.clear(col);
    await user.type(col, "oea01");
    const per = screen.getByLabelText("每行筆數");
    await user.clear(per);
    await user.type(per, "2");
    await user.click(screen.getByLabelText("數值不加引號"));

    await waitFor(() =>
      expect(api.buildSql).toHaveBeenLastCalledWith(["A", "B", "C"], {
        column: "oea01",
        itemsPerLine: 2,
        unquoteNumbers: true,
        chunkSize: 1000,
      }),
    );
    expect(loadSettings()).toMatchObject({ column: "oea01", itemsPerLine: 2, unquoteNumbers: true });
    expect(screen.getByText(/超過 1000 筆會自動拆成多組 IN/)).toBeInTheDocument();
  });

  it("SQL 提醒：已拆組、暫用 col、資料不全是數字；沒事時不顯示", async () => {
    const user = setup();
    await pasteABC(user);
    await waitFor(() => expect(sql()).toHaveValue("ima01 IN ('A','B','C')"));
    expect(document.querySelector(".sql-notes")).toBeNull();

    api.buildSql.mockResolvedValue(condition("X", { groups: 2, placeholderColumn: true, quotedAll: true }));
    await user.click(screen.getByRole("button", { name: "SQL 選項" }));
    await user.clear(screen.getByLabelText("欄位名稱"));
    await waitFor(() => expect(document.querySelectorAll(".sql-notes p")).toHaveLength(3));
    expect(screen.getByText("共 3 筆，超過每組上限 1000 筆，已拆成 2 組以 OR 串接")).toBeInTheDocument();
    expect(screen.getByText(/暫用 col/)).toBeInTheDocument();
    expect(screen.getByText(/已全部加上引號/)).toBeInTheDocument();
    expect(screen.queryByRole("alert")).toBeNull();
    expect(loadSettings().column).toBe("");
  });

  it("眼睛按鈕只切換這次的畫面，不改設定", async () => {
    const user = setup();
    await user.click(screen.getByRole("button", { name: "隱藏 SQL 條件" }));
    expect(screen.queryByLabelText("SQL 條件")).toBeNull();
    expect(loadSettings().showSqlPanel).toBe(true);
    await user.click(screen.getByRole("button", { name: "顯示 SQL 條件" }));
    expect(sql()).toBeInTheDocument();
  });

  it("複製分隔資料與 SQL", async () => {
    const user = setup();
    await pasteABC(user);
    await waitFor(() => expect(sql()).toHaveValue("ima01 IN ('A','B','C')"));
    await user.click(screen.getByRole("button", { name: "複製分隔資料" }));
    expect(platform.copyText).toHaveBeenLastCalledWith("A|B|C");
    await user.click(screen.getByRole("button", { name: "複製 SQL" }));
    expect(platform.copyText).toHaveBeenLastCalledWith("ima01 IN ('A','B','C')");
    expect(screen.getAllByText("已複製").length).toBeGreaterThan(0);
  });

  it("Rust 回傳錯誤時顯示在 SQL 區", async () => {
    const user = setup();
    api.buildSql.mockRejectedValue(new Error("SQL 欄位名稱含不允許的字元：a b"));
    await pasteABC(user);
    expect(await screen.findByRole("alert")).toHaveTextContent("SQL 欄位名稱含不允許的字元：a b");
  });

  it("工具列切換語言與主題", async () => {
    const user = setup();
    await user.selectOptions(screen.getByLabelText("主題"), "dark");
    expect(document.documentElement.dataset.theme).toBe("dark");
    await user.selectOptions(screen.getByLabelText("語言"), "en");
    expect(screen.getByRole("button", { name: "Paste" })).toBeInTheDocument();
  });

  it("Alt+P 貼上、Alt+Shift+P 追加", async () => {
    const user = setup();
    platform.readText.mockResolvedValue("A");
    api.pasteText.mockResolvedValue({ items: ["A"], duplicates: [], pastedCount: 1 });
    await user.keyboard("{Alt>}p{/Alt}");
    await screen.findByText("共 1 筆");
    api.appendText.mockResolvedValue({ items: ["A", "B"], added: 1, skipped: 0, duplicates: [] });
    platform.readText.mockResolvedValue("B");
    await user.keyboard("{Alt>}{Shift>}P{/Shift}{/Alt}");
    await screen.findByText("共 2 筆");
  });

  it("預設分隔符號來自設定", () => {
    setup({ delimiter: "semicolon" });
    expect(screen.getByLabelText("分隔符號")).toHaveValue("semicolon");
  });

  it("toast 幾秒後自動消失", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      const user = setup();
      await user.click(screen.getByRole("button", { name: "清空資料" }));
      expect(screen.getByText("畫面已清理回初始狀態")).toBeInTheDocument();
      await act(async () => {
        vi.advanceTimersByTime(5000);
      });
      expect(screen.queryByText("畫面已清理回初始狀態")).toBeNull();
    } finally {
      vi.useRealTimers();
    }
  });
});
