import { describe, expect, it } from "vitest";
import pkg from "../../package.json";
import tauri from "../../src-tauri/tauri.conf.json";
import { CHANGELOG, changeText } from "../changelog";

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

  it("中文語系看中文，其他語系看英文", () => {
    const text = { zh: "中", en: "E" };
    expect(changeText(text, "zh-CN")).toBe("中");
    expect(changeText(text, "ja")).toBe("E");
  });
});
