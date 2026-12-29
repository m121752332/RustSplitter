import { describe, expect, it } from "vitest";
import pkg from "../../package.json";
import tauri from "../../src-tauri/tauri.conf.json";
import { CHANGELOG } from "../changelog";
// @ts-expect-error 發版腳本是純 JS，沒有型別
import { formatReleaseNotes } from "../../../scripts/release-notes.mjs";

describe("改版資訊", () => {
  it("最新一筆就是目前版本（改版本號時要一起補內容）", () => {
    expect(CHANGELOG[0].version).toBe(tauri.version);
    expect(pkg.version).toBe(tauri.version);
  });

  it("版本不重複，日期由新到舊，每版都有內容", () => {
    expect(new Set(CHANGELOG.map((r) => r.version)).size).toBe(CHANGELOG.length);
    const dates = CHANGELOG.map((r) => r.date);
    expect(dates).toEqual([...dates].sort().reverse());
    for (const r of CHANGELOG) expect(r.changes.length, r.version).toBeGreaterThan(0);
  });

  it("Release 說明列出該版每一項，安裝提示只有一行", () => {
    const lines: string[] = formatReleaseNotes(CHANGELOG, tauri.version).split("\n");
    const changes = CHANGELOG[0].changes.map((c) => `- ${c["zh-TW"]}`);
    expect(lines.slice(0, changes.length)).toEqual(changes);
    expect(lines.slice(changes.length).filter(Boolean)).toHaveLength(1);
  });

  it("沒有該版內容時停止發版", () => {
    expect(() => formatReleaseNotes(CHANGELOG, "9.9.9")).toThrow("9.9.9");
  });
});
