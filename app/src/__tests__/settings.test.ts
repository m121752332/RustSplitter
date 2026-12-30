import { beforeEach, describe, expect, it } from "vitest";
import { defaultSettings, loadSettings, saveSettings, STORAGE_KEY } from "../settings";

describe("settings", () => {
  beforeEach(() => localStorage.clear());

  it("沒有存檔時用預設值（繁中、跟隨系統、ima01）", () => {
    const s = loadSettings();
    expect(s).toEqual(defaultSettings);
    expect(s.language).toBe("zh-TW");
    expect(s.theme).toBe("system");
    expect(s.column).toBe("ima01");
    expect(s.tourDone).toBe(false);
    expect(s.delimiter).toBe("pipe");
    expect(s.showSqlPanel).toBe(true);
    expect(s.compactTitleBar).toBe(false);
    expect(s.toastPosition).toBe("bottomRight");
    expect(s.toastMax).toBe(3);
  });

  it("存了再讀回來", () => {
    saveSettings({ ...defaultSettings, language: "ja", column: "oea01" });
    expect(loadSettings()).toMatchObject({ language: "ja", column: "oea01" });
  });

  it("舊版存檔少欄位時補預設值", () => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ language: "en" }));
    expect(loadSettings()).toEqual({ ...defaultSettings, language: "en" });
  });

  it("壞掉的 JSON 或不認得的值回到預設", () => {
    localStorage.setItem(STORAGE_KEY, "{oops");
    expect(loadSettings()).toEqual(defaultSettings);
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ language: "xx", theme: "neon", chunkSize: -5, delimiter: "auto", font: 1, fontSize: 99, density: "tiny", devFontSize: 11, compactTitleBar: 1, toastPosition: "center", toastMax: 6 }));
    expect(loadSettings()).toEqual(defaultSettings);
  });
});
