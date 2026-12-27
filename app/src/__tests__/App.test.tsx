import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

const processText = vi.fn();
vi.mock("../api", async (orig) => ({
  ...(await orig<typeof import("../api")>()),
  processText: (...a: unknown[]) => processText(...a),
}));
vi.mock("../platform", async () => (await import("./mockPlatform")).platform);

import { platform, renderApp, resetPlatform } from "./helpers";
const writeText = platform.copyText;

const ok = (over: Record<string, unknown> = {}) => ({
  delimiter: { kind: "newline" },
  items: ["A001", "A002"],
  duplicates: [{ value: "A001", count: 2 }],
  rawCount: 3,
  sql: "ima01 IN ('A001','A002')",
  ...over,
});

describe("App", () => {
  beforeEach(() => {
    processText.mockReset();
    resetPlatform();
  });

  it("貼上後顯示筆數、重複項與 SQL", async () => {
    processText.mockResolvedValue(ok());
    renderApp();

    await userEvent.type(screen.getByLabelText("貼上資料"), "A001");

    expect(await screen.findByText("輸出 2 筆（原始 3 筆）")).toBeInTheDocument();
    expect(screen.getByText("A001 × 2")).toBeInTheDocument();
    expect(screen.getByLabelText("SQL 條件")).toHaveValue("ima01 IN ('A001','A002')");
  });

  it("改欄位名稱與數字選項會帶到 Rust", async () => {
    processText.mockResolvedValue(ok());
    renderApp();
    const user = userEvent.setup();

    const col = screen.getByLabelText("欄位名稱");
    await user.clear(col);
    await user.type(col, "oea01");
    await user.click(screen.getByLabelText("數字不加引號"));
    await user.type(screen.getByLabelText("貼上資料"), "1");

    await waitFor(() => {
      const [, opts] = processText.mock.lastCall!;
      expect(opts.sql).toMatchObject({ column: "oea01", unquoteNumbers: true });
    });
  });

  it("選擇分隔符號", async () => {
    processText.mockResolvedValue(ok());
    renderApp();
    const user = userEvent.setup();

    await user.selectOptions(screen.getByLabelText("分隔符號"), "comma");
    await user.type(screen.getByLabelText("貼上資料"), "a");

    await waitFor(() => expect(processText.mock.lastCall![1].delimiter).toEqual({ kind: "comma" }));
  });

  it("自訂分隔符號會帶入字串", async () => {
    processText.mockResolvedValue(ok());
    renderApp();
    const user = userEvent.setup();

    await user.selectOptions(screen.getByLabelText("分隔符號"), "custom");
    await user.type(screen.getByLabelText("自訂分隔"), "||");
    await user.type(screen.getByLabelText("貼上資料"), "a");

    await waitFor(() =>
      expect(processText.mock.lastCall![1].delimiter).toEqual({ kind: "custom", value: "||" }),
    );
  });

  it("複製 SQL 寫入剪貼簿", async () => {
    processText.mockResolvedValue(ok());
    renderApp();
    const user = userEvent.setup();
    await user.type(screen.getByLabelText("貼上資料"), "A");
    await screen.findByText("輸出 2 筆（原始 3 筆）");

    await user.click(screen.getByRole("button", { name: "複製 SQL" }));

    expect(writeText).toHaveBeenCalledWith("ima01 IN ('A001','A002')");
    expect(await screen.findByText("已複製")).toBeInTheDocument();
  });

  it("沒有結果時複製按鈕停用", () => {
    renderApp();
    expect(screen.getByRole("button", { name: "複製 SQL" })).toBeDisabled();
    expect(processText).not.toHaveBeenCalled();
  });

  it("Rust 回傳錯誤時顯示提示", async () => {
    processText.mockRejectedValue(new Error("SQL 欄位名稱不可為空"));
    renderApp();
    await userEvent.type(screen.getByLabelText("貼上資料"), "A");

    expect(await screen.findByRole("alert")).toHaveTextContent("SQL 欄位名稱不可為空");
  });

  it("只採用最後一次請求的結果（避免舊結果蓋掉新結果）", async () => {
    let resolveFirst!: (v: unknown) => void;
    processText
      .mockImplementationOnce(() => new Promise((r) => (resolveFirst = r)))
      .mockResolvedValue(ok({ items: ["NEW"], rawCount: 1, duplicates: [], sql: "ima01 IN ('NEW')" }));
    renderApp();
    const user = userEvent.setup();

    await user.type(screen.getByLabelText("貼上資料"), "x");
    await user.type(screen.getByLabelText("貼上資料"), "y");
    await screen.findByText("輸出 1 筆（原始 1 筆）");
    resolveFirst(ok({ sql: "OLD" }));

    await new Promise((r) => setTimeout(r, 10));
    expect(screen.getByLabelText("SQL 條件")).toHaveValue("ima01 IN ('NEW')");
  });
});

describe("App 與設定預設值", () => {
  beforeEach(() => {
    processText.mockReset();
    resetPlatform();
  });

  it("工具頁的初始選項來自設定", async () => {
    processText.mockResolvedValue(ok());
    renderApp({ column: "oea01", delimiter: "comma", unquoteNumbers: true, itemsPerLine: 5, chunkSize: 500 });

    expect(screen.getByLabelText("欄位名稱")).toHaveValue("oea01");
    await userEvent.type(screen.getByLabelText("貼上資料"), "a");
    await waitFor(() => {
      const [, opts] = processText.mock.lastCall!;
      expect(opts.delimiter).toEqual({ kind: "comma" });
      expect(opts.sql).toEqual({ column: "oea01", unquoteNumbers: true, itemsPerLine: 5, chunkSize: 500 });
    });
  });
});
