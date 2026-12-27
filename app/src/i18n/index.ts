import { en } from "./en";
import { ja } from "./ja";
import { ko } from "./ko";
import { zhCN } from "./zh-CN";
import { zhTW, type Dictionary, type MessageKey } from "./zh-TW";

export type { MessageKey };

export const LANGUAGES = [
  { id: "zh-TW", label: "繁體中文" },
  { id: "zh-CN", label: "简体中文" },
  { id: "en", label: "English" },
  { id: "ja", label: "日本語" },
  { id: "ko", label: "한국어" },
] as const;

export type Language = (typeof LANGUAGES)[number]["id"];

export const dictionaries: Record<Language, Dictionary> = { "zh-TW": zhTW, "zh-CN": zhCN, en, ja, ko };

export type TParams = Record<string, string | number>;

export function translate(lang: Language, key: MessageKey, params?: TParams): string {
  const text = dictionaries[lang]?.[key] ?? zhTW[key];
  return params ? text.replace(/\{(\w+)\}/g, (m, k) => (k in params ? String(params[k]) : m)) : text;
}
