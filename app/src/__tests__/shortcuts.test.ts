import { describe, expect, it } from "vitest";
import { assignShortcut, comboOf, conflictsOf, defaultKeys, formatCombo, problemOf, resolveShortcuts, SHORTCUT_IDS } from "../shortcuts";

const press = (key: string, code: string, mods: Partial<Record<"ctrlKey" | "altKey" | "shiftKey" | "metaKey", boolean>> = {}) =>
  comboOf({ key, code, ctrlKey: false, altKey: false, shiftKey: false, metaKey: false, ...mods });

describe.each([
  ["Windows", false],
  ["macOS", true],
])("%s 預設值", (_, mac) => {
  it("沒有重複，也沒有用到系統保留或會影響打字的按鍵", () => {
    const all = SHORTCUT_IDS.flatMap((id) => defaultKeys(id, mac));
    expect(new Set(all).size).toBe(all.length);
    for (const id of SHORTCUT_IDS) for (const k of defaultKeys(id, mac)) expect(problemOf(k, id, mac), `${id} ${k}`).toBeNull();
  });
});

describe("按鍵解析", () => {
  it("修飾鍵順序固定，字母不分大小寫", () => {
    expect(press("P", "KeyP", { shiftKey: true, altKey: true })).toBe("Alt+Shift+P");
  });
  it("macOS 的 ⌥、Shift 符號與注音輸入法改看實體按鍵", () => {
    expect(press("√", "KeyV", { altKey: true, metaKey: true })).toBe("Alt+Meta+V");
    expect(press("?", "Slash", { shiftKey: true, metaKey: true })).toBe("Shift+Meta+/");
    expect(press("ㄣ", "KeyP", { altKey: true })).toBe("Alt+P");
    expect(press("+", "NumpadAdd", { ctrlKey: true })).toBe("Ctrl+=");
  });
  it("只按修飾鍵不算", () => {
    expect(press("Shift", "ShiftLeft", { shiftKey: true })).toBeNull();
  });
  it("macOS 用符號顯示，Windows 用文字", () => {
    expect(formatCombo("Alt+Shift+Meta+C", true)).toBe("⌥⇧⌘C");
    expect(formatCombo("Ctrl+Shift+Delete", false)).toBe("Ctrl+Shift+Delete");
  });
});

describe("限制", () => {
  it("擋下系統保留的按鍵，兩個平台不同", () => {
    expect(problemOf("Ctrl+C", "paste", false)).toBe("reserved");
    expect(problemOf("Ctrl+C", "paste", true)).toBeNull();
    expect(problemOf("Meta+Q", "paste", true)).toBe("reserved");
    expect(problemOf("Meta+K", "paste", false)).toBe("reserved");
  });
  it("單鍵只能用 F1～F24；資料表動作另外可用 Insert 等", () => {
    expect(problemOf("P", "paste", false)).toBe("modifier");
    expect(problemOf("Shift+P", "paste", false)).toBe("modifier");
    expect(problemOf("Delete", "paste", false)).toBe("modifier");
    expect(problemOf("F5", "paste", false)).toBeNull();
    expect(problemOf("Delete", "insertRow", false)).toBeNull();
    expect(problemOf("P", "insertRow", false)).toBe("modifier");
  });
});

describe("自訂", () => {
  it("改用別的動作的按鍵時，對方讓出來；改回預設就不留紀錄", () => {
    const taken = assignShortcut({}, "copySql", ["Alt+P"], false);
    const bindings = resolveShortcuts(taken, false);
    expect(bindings.copySql).toEqual(["Alt+P"]);
    expect(bindings.paste).toEqual(["Ctrl+Shift+V"]);
    expect(conflictsOf(bindings, "paste", defaultKeys("paste", false))).toEqual(["copySql"]);

    const back = assignShortcut(taken, "paste", defaultKeys("paste", false), false);
    expect(resolveShortcuts(back, false)).toMatchObject({ paste: ["Alt+P", "Ctrl+Shift+V"], copySql: [] });
    expect(assignShortcut(back, "copySql", ["Alt+S"], false)).toEqual({});
  });
});
