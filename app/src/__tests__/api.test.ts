import { beforeEach, describe, expect, it, vi } from "vitest";

const invoke = vi.fn();
vi.mock("@tauri-apps/api/core", () => ({ invoke: (...a: unknown[]) => invoke(...a) }));

import { defaultOptions, processText } from "../api";

describe("processText", () => {
  beforeEach(() => {
    invoke.mockReset();
  });

  it("把輸入與選項原樣傳給 Rust 的 process 指令", async () => {
    const result = { delimiter: { kind: "newline" }, items: ["A"], duplicates: [], rawCount: 1, sql: "ima01 IN ('A')" };
    invoke.mockResolvedValue(result);

    await expect(processText("A", defaultOptions)).resolves.toEqual(result);
    expect(invoke).toHaveBeenCalledWith("process", { input: "A", options: defaultOptions });
  });

  it("Rust 端的錯誤字串轉成 Error", async () => {
    invoke.mockRejectedValue("每組 IN 的上限必須大於 0");
    await expect(processText("A", defaultOptions)).rejects.toThrow("每組 IN 的上限必須大於 0");
  });

  it("預設選項和 Rust 端一致（ima01、1000 筆一組）", () => {
    expect(defaultOptions.sql.column).toBe("ima01");
    expect(defaultOptions.sql.chunkSize).toBe(1000);
    expect(defaultOptions.delimiter).toEqual({ kind: "auto" });
  });
});
