// 鍵盤快捷鍵：動作清單、Windows 與 macOS 的預設值、按鍵解析與顯示。
// 組合鍵存成固定順序的字串，例如 "Ctrl+Shift+V"；macOS 的 ⌘ 寫成 Meta、⌥ 寫成 Alt。
import type { MessageKey } from "./i18n";

export type ShortcutGroup = "data" | "table" | "general" | "dev";

interface ShortcutDef {
  group: ShortcutGroup;
  label: MessageKey;
  /** 預設組合鍵：Windows（Linux 相同）與 macOS。 */
  win: string[];
  mac: string[];
}

const define = <K extends string>(defs: Record<K, ShortcutDef>) => defs;

/** 順序就是設定頁與說明頁的顯示順序。 */
export const SHORTCUTS = define({
  paste: { group: "data", label: "tool.paste", win: ["Alt+P", "Ctrl+Shift+V"], mac: ["Shift+Meta+V"] },
  append: { group: "data", label: "tool.append", win: ["Alt+Shift+P"], mac: ["Alt+Meta+V"] },
  copyJoined: { group: "data", label: "tool.copyJoined", win: ["Alt+C"], mac: ["Alt+Meta+C"] },
  copySql: { group: "data", label: "tool.copy", win: ["Alt+S"], mac: ["Alt+Meta+S"] },
  copyRows: { group: "data", label: "tool.copyRows", win: ["Alt+Shift+C"], mac: ["Alt+Shift+Meta+C"] },
  copyValues: { group: "data", label: "tool.copyValues", win: ["Alt+L"], mac: ["Alt+Meta+L"] },
  duplicates: { group: "data", label: "shortcut.duplicates", win: ["Ctrl+D"], mac: ["Meta+D"] },
  toggleSql: { group: "data", label: "shortcut.toggleSql", win: ["Ctrl+J"], mac: ["Meta+J"] },
  clear: { group: "data", label: "tool.clear", win: ["Ctrl+Shift+Delete"], mac: ["Shift+Meta+Backspace"] },

  addRow: { group: "table", label: "shortcut.addRow", win: ["Ctrl+N"], mac: ["Meta+N"] },
  insertRow: { group: "table", label: "shortcut.insertRow", win: ["Insert"], mac: ["Alt+ArrowDown"] },
  editRow: { group: "table", label: "shortcut.editRow", win: ["F2"], mac: ["Enter", "F2"] },
  removeRow: { group: "table", label: "shortcut.removeRow", win: ["Delete"], mac: ["Backspace", "Delete"] },

  tools: { group: "general", label: "shortcut.tools", win: ["Ctrl+1"], mac: ["Meta+1"] },
  settings: { group: "general", label: "shortcut.settings", win: ["Ctrl+,", "Ctrl+2"], mac: ["Meta+,", "Meta+2"] },
  help: { group: "general", label: "shortcut.help", win: ["F1", "Ctrl+3"], mac: ["Shift+Meta+/", "F1", "Meta+3"] },
  github: { group: "general", label: "shortcut.github", win: ["Ctrl+4"], mac: ["Meta+4"] },
  about: { group: "general", label: "shortcut.about", win: ["Ctrl+5"], mac: ["Meta+5"] },
  screenshots: { group: "general", label: "shortcut.screenshots", win: ["Ctrl+6"], mac: ["Meta+6"] },
  // Mac 的 F5 常是媒體鍵，所以以 ⇧⌘S 為主。
  capture: { group: "general", label: "shot.capture", win: ["Alt+F5"], mac: ["Shift+Meta+S", "Alt+F5"] },
  shortcuts: { group: "general", label: "shortcut.shortcuts", win: ["Ctrl+/"], mac: ["Meta+/"] },
  settingsBack: { group: "general", label: "settings.back", win: ["Alt+ArrowLeft"], mac: ["Meta+["] },
  sidebar: { group: "general", label: "shortcut.sidebar", win: ["Ctrl+B"], mac: ["Meta+B"] },
  fontUp: { group: "general", label: "shortcut.fontUp", win: ["Ctrl+="], mac: ["Meta+="] },
  fontDown: { group: "general", label: "shortcut.fontDown", win: ["Ctrl+-"], mac: ["Meta+-"] },
  fontReset: { group: "general", label: "shortcut.fontReset", win: ["Ctrl+0"], mac: ["Meta+0"] },

  devtools: { group: "dev", label: "dev.title", win: ["F12"], mac: ["Alt+Meta+I", "F12"] },
  pick: { group: "dev", label: "dev.pick", win: ["Ctrl+Shift+C"], mac: ["Shift+Meta+C"] },
});

export type ShortcutId = keyof typeof SHORTCUTS;
export const SHORTCUT_IDS = Object.keys(SHORTCUTS) as ShortcutId[];
export const SHORTCUT_GROUPS: ShortcutGroup[] = ["data", "table", "general", "dev"];

/** 只在資料表選取某一列時作用，所以可以用 Insert、Delete 這類單鍵，不會影響打字。 */
export const ROW_SHORTCUTS: readonly ShortcutId[] = ["insertRow", "editRow", "removeRow"];

/** 使用者改過的動作；沒列出的用預設值，空陣列代表不設快捷鍵。 */
export type ShortcutOverrides = Partial<Record<ShortcutId, string[]>>;
export type Bindings = Record<ShortcutId, string[]>;

export const isMac = () => /Mac/i.test(navigator.userAgent);

export const defaultKeys = (id: ShortcutId, mac: boolean): string[] => SHORTCUTS[id][mac ? "mac" : "win"];

export const sameKeys = (a: readonly string[], b: readonly string[]) => a.length === b.length && a.every((k, i) => k === b[i]);

/** 目前生效的組合鍵。使用者指定過的優先：預設值和它相同時讓給它。 */
export function resolveShortcuts(overrides: ShortcutOverrides, mac: boolean): Bindings {
  const claimed = new Set(SHORTCUT_IDS.flatMap((id) => overrides[id] ?? []));
  return Object.fromEntries(
    SHORTCUT_IDS.map((id) => [id, overrides[id] ?? defaultKeys(id, mac).filter((k) => !claimed.has(k))]),
  ) as Bindings;
}

/** 把 keys 指定給 id，並從其他動作移除相同的組合鍵。 */
export function assignShortcut(overrides: ShortcutOverrides, id: ShortcutId, keys: string[], mac: boolean): ShortcutOverrides {
  const next: ShortcutOverrides = {};
  for (const other of SHORTCUT_IDS) {
    const current = overrides[other];
    if (other !== id && current) next[other] = current.filter((k) => !keys.includes(k));
  }
  if (!sameKeys(keys, defaultKeys(id, mac))) next[id] = keys;
  return next;
}

/** 已經使用這些組合鍵的其他動作。 */
export const conflictsOf = (bindings: Bindings, id: ShortcutId, keys: string[]) =>
  SHORTCUT_IDS.filter((other) => other !== id && bindings[other].some((k) => keys.includes(k)));

// ===== 按鍵解析 =====

type KeyLike = Pick<KeyboardEvent, "key" | "code" | "ctrlKey" | "altKey" | "shiftKey" | "metaKey">;

const NAMED = new Set([
  "Insert", "Delete", "Backspace", "Enter", "Home", "End", "PageUp", "PageDown",
  "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight",
]);
const CODE_KEYS: Record<string, string> = {
  Comma: ",", Period: ".", Slash: "/", Semicolon: ";", Quote: "'", BracketLeft: "[", BracketRight: "]",
  Backslash: "\\", Minus: "-", Equal: "=", Backquote: "`", NumpadAdd: "=", NumpadSubtract: "-",
};
const PLAIN = new Set(Object.values(CODE_KEYS));

function keyName({ key, code }: KeyLike): string | null {
  if (NAMED.has(key) || /^F([1-9]|1\d|2[0-4])$/.test(key)) return key;
  if (key === " ") return "Space";
  if (/^[a-z0-9]$/i.test(key)) return key.toUpperCase();
  if (PLAIN.has(key)) return key;
  // Shift、macOS 的 ⌥ 和注音等輸入法會讓 key 變成別的字元，改看實體按鍵。
  return /^(?:Key|Digit)(.)$/.exec(code)?.[1] ?? CODE_KEYS[code] ?? null;
}

/** 只按著修飾鍵、或不支援的按鍵回傳 null。 */
export function comboOf(e: KeyLike): string | null {
  const key = keyName(e);
  if (!key) return null;
  return [e.ctrlKey && "Ctrl", e.altKey && "Alt", e.shiftKey && "Shift", e.metaKey && "Meta", key].filter(Boolean).join("+");
}

const split = (combo: string) => combo.split("+");

// 這些由系統或文字編輯使用，改掉會讓複製、貼上、結束程式等失效。
const RESERVED = {
  win: [
    "Ctrl+C", "Ctrl+V", "Ctrl+X", "Ctrl+A", "Ctrl+Z", "Ctrl+Y", "Ctrl+Shift+Z",
    "Ctrl+Insert", "Shift+Insert", "Shift+Delete", "Ctrl+Alt+Delete", "Alt+F4", "Alt+Space",
  ],
  mac: [
    "Meta+C", "Meta+V", "Meta+X", "Meta+A", "Meta+Z", "Shift+Meta+Z", "Meta+Q", "Meta+W", "Meta+H", "Alt+Meta+H",
    "Meta+M", "Ctrl+Meta+F", "Meta+Space", "Meta+`", "Shift+Meta+3", "Shift+Meta+4", "Shift+Meta+5",
  ],
};

export type ShortcutProblem = "reserved" | "modifier";

/** 不能使用的原因；可以用時回傳 null。 */
export function problemOf(combo: string, id: ShortcutId, mac: boolean): ShortcutProblem | null {
  if (RESERVED[mac ? "mac" : "win"].includes(combo) || (!mac && split(combo).includes("Meta"))) return "reserved";
  if (/^(Shift\+)?F\d+$/.test(combo) || /(Ctrl|Alt|Meta)\+/.test(combo)) return null;
  // 單鍵（或只加 Shift）會和打字衝突，只有資料表選取列的動作能用非文字鍵。
  return ROW_SHORTCUTS.includes(id) && (combo === "Space" || NAMED.has(combo)) ? null : "modifier";
}

// ===== 顯示 =====

const SYMBOLS: Record<string, string> = { ArrowUp: "↑", ArrowDown: "↓", ArrowLeft: "←", ArrowRight: "→" };
const MAC_SYMBOLS: Record<string, string> = { Ctrl: "⌃", Alt: "⌥", Shift: "⇧", Meta: "⌘", Enter: "↩", Backspace: "⌫", Delete: "⌦" };

/** 每個按鍵帽上的文字。 */
export const keyCaps = (combo: string, mac: boolean) => split(combo).map((k) => SYMBOLS[k] ?? ((mac && MAC_SYMBOLS[k]) || k));

export const formatCombo = (combo: string, mac: boolean) => keyCaps(combo, mac).join(mac ? "" : "+");
