// 使用者設定：存在 localStorage（WebView 內每台機器、每個使用者一份）。
import type { DelimiterKind } from "./api";
import { LANGUAGES, type Language } from "./i18n";
import { ALL_THEMES, type ThemeId } from "./theme";

export interface Settings {
  language: Language;
  theme: ThemeId;
  checkUpdatesOnStartup: boolean;
  tourDone: boolean;
  delimiter: DelimiterKind;
  customDelimiter: string;
  ignoreCase: boolean;
  column: string;
  unquoteNumbers: boolean;
  itemsPerLine: number;
  chunkSize: number;
}

export const STORAGE_KEY = "rustsplitter.settings.v1";

export const defaultSettings: Settings = {
  language: "zh-TW",
  theme: "system",
  checkUpdatesOnStartup: true,
  tourDone: false,
  delimiter: "auto",
  customDelimiter: "",
  ignoreCase: false,
  column: "ima01",
  unquoteNumbers: false,
  itemsPerLine: 0,
  chunkSize: 1000,
};

const DELIMITER_KINDS: DelimiterKind[] = ["auto", "newline", "tab", "comma", "semicolon", "pipe", "whitespace", "custom"];

type Validator<T> = (v: unknown) => v is T;
const oneOf =
  <T,>(xs: readonly T[]): Validator<T> =>
  (v): v is T =>
    xs.includes(v as T);
const isBool: Validator<boolean> = (v): v is boolean => typeof v === "boolean";
const isString: Validator<string> = (v): v is string => typeof v === "string";
const intAtLeast =
  (min: number): Validator<number> =>
  (v): v is number =>
    Number.isInteger(v) && (v as number) >= min;

const validators: { [K in keyof Settings]: Validator<Settings[K]> } = {
  language: oneOf(LANGUAGES.map((l) => l.id)),
  theme: oneOf(ALL_THEMES),
  checkUpdatesOnStartup: isBool,
  tourDone: isBool,
  delimiter: oneOf(DELIMITER_KINDS),
  customDelimiter: isString,
  ignoreCase: isBool,
  column: isString,
  unquoteNumbers: isBool,
  itemsPerLine: intAtLeast(0),
  chunkSize: intAtLeast(1),
};

export function loadSettings(storage: Storage = localStorage): Settings {
  let raw: Record<string, unknown> = {};
  try {
    const parsed = JSON.parse(storage.getItem(STORAGE_KEY) ?? "{}");
    if (parsed && typeof parsed === "object") raw = parsed;
  } catch {
    // 壞檔：全部用預設
  }
  const out = { ...defaultSettings } as Record<string, unknown>;
  for (const key of Object.keys(defaultSettings) as (keyof Settings)[]) {
    if (validators[key](raw[key])) out[key] = raw[key];
  }
  return out as unknown as Settings;
}

export function saveSettings(s: Settings, storage: Storage = localStorage): void {
  storage.setItem(STORAGE_KEY, JSON.stringify(s));
}
