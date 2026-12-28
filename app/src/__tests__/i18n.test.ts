import { describe, expect, it } from "vitest";
import { dictionaries, LANGUAGES, translate } from "../i18n";

describe("i18n", () => {
  const base = Object.keys(dictionaries["zh-TW"]).sort();

  it.each(LANGUAGES.map((l) => l.id))("%s 的鍵和繁中完全一致且不為空", (lang) => {
    const dict = dictionaries[lang];
    expect(Object.keys(dict).sort()).toEqual(base);
    for (const [k, v] of Object.entries(dict)) expect(v, k).not.toBe("");
  });

  it("參數替換", () => {
    expect(translate("zh-TW", "tool.total", { count: 3 })).toBe("共 3 筆");
    expect(translate("en", "tool.total", { count: 3 })).toBe("3 rows");
  });

  it("語言清單用各自的語言顯示名稱", () => {
    expect(LANGUAGES.map((l) => l.label)).toEqual(["繁體中文", "简体中文", "English", "日本語", "한국어"]);
  });
});
