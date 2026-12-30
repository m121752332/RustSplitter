// 使用說明：內容移植自 DataSplitter，每個語言一份 HTML（隨程式打包，離線也能看）。
// {tool.paste} 這類代號會換成語系檔的文字，介面改名時說明會自動跟著改。
import { iconSvg, type IconName } from "../components/Icons";
import { LANGUAGES, translate, type Language, type MessageKey } from "../i18n";
import { defaultKeys, keyCaps, SHORTCUT_IDS, SHORTCUTS, type Bindings, type ShortcutId } from "../shortcuts";
import en from "./en.html?raw";
import css from "./help.css?raw";
import ja from "./ja.html?raw";
import ko from "./ko.html?raw";
import mockKeys from "./mock-keys.html?raw";
import mockTool from "./mock-tool.html?raw";
import zhCN from "./zh-CN.html?raw";
import zhTW from "./zh-TW.html?raw";

const pages: Record<Language, string> = { "zh-TW": zhTW, "zh-CN": zhCN, en, ja, ko };
const mocks: Record<string, string> = { "mock.tool": mockTool, "mock.keys": mockKeys };
/** 示意圖裡「共 4 筆」「重複項 1」的數字。 */
const sample: Partial<Record<MessageKey, number>> = { "tool.total": 4, "tool.duplicatesCount": 1 };

const escapeHtml = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

const kbd = (cap: string) => `<kbd>${escapeHtml(cap)}</kbd>`;
const comboHtml = (combo: string, mac: boolean) => keyCaps(combo, mac).map(kbd).join(" + ");

/** 說明內容。bindings 是目前生效的快捷鍵，{key.paste} 這類代號會換成它。 */
export function helpHtml(lang: Language, bindings: Bindings, mac: boolean): string {
  const none = escapeHtml(translate(lang, "shortcut.none"));
  const allKeys = (id: ShortcutId, onMac: boolean) =>
    defaultKeys(id, onMac)
      .map((k) => `<span class="nobr">${comboHtml(k, onMac)}</span>`)
      .join("<br>");
  const shortcutTable = () =>
    `<table><thead><tr><th>${escapeHtml(translate(lang, "shortcut.action"))}</th><th>Windows</th><th>macOS</th></tr></thead><tbody>${SHORTCUT_IDS.map(
      (id) => `<tr><td>${escapeHtml(translate(lang, SHORTCUTS[id].label))}</td><td>${allKeys(id, false)}</td><td>${allKeys(id, true)}</td></tr>`,
    ).join("")}</tbody></table>`;
  const fill = (html: string): string =>
    html.replace(/\{([a-z]+(?:\.\w+)*)\}/gi, (_, key: string) => {
      if (key in mocks) return fill(mocks[key]);
      if (key === "shortcuts") return shortcutTable();
      if (key === "mod") return kbd(mac ? "⌘" : "Ctrl");
      if (key.startsWith("key.")) {
        const combo = bindings[key.slice(4) as ShortcutId][0];
        return combo ? comboHtml(combo, mac) : none;
      }
      if (key === "language") return LANGUAGES.find((l) => l.id === lang)!.label;
      if (key.startsWith("icon.")) return iconSvg(key.slice(5) as IconName);
      const count = sample[key as MessageKey];
      return escapeHtml(translate(lang, key as MessageKey, count === undefined ? undefined : { count }));
    });
  return fill(pages[lang]);
}

/** help.css 依賴的 App.css 全域樣式。 */
const BASE_CSS = `* { box-sizing: border-box; }
body { margin: 0; }
table { width: 100%; border-collapse: collapse; }
.card { background: var(--panel); border: 1px solid var(--line); border-radius: 10px; }
`;

/** 給預設瀏覽器看的完整網頁：內容和程式內相同，套上目前的主題、字型與字級。 */
export function helpDocument(lang: Language, bindings: Bindings, mac: boolean): string {
  const root = getComputedStyle(document.documentElement);
  const names = new Set(["--font", "--bg", "--ink", ...Array.from((css + BASE_CSS).matchAll(/var\((--[\w-]+)/g), (m) => m[1])]);
  // 字型名稱來自系統，去掉 < 才不會提早結束 <style>。
  const vars = [...names].map((name) => `${name}: ${root.getPropertyValue(name).replace(/</g, "")};`).join(" ");
  const title = escapeHtml(`${translate(lang, "nav.help")} - ${translate(lang, "app.name")}`);
  return `<!DOCTYPE html>
<html lang="${lang}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${title}</title>
<style>
:root { ${vars} color-scheme: ${root.colorScheme || "light"}; }
html { font: ${root.fontSize || "14px"}/1.5 var(--font); background: var(--bg); color: var(--ink); }
${BASE_CSS}${css}</style>
</head>
<body><article class="help">${helpHtml(lang, bindings, mac)}</article></body>
</html>
`;
}
