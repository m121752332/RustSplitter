// 使用者設定：存在 localStorage（WebView 內每台機器、每個使用者一份）。
import { JOIN_KINDS, type JoinKind } from "./api";
import { DENSITIES, type Density } from "./density";
import { DEV_FONT_SIZES, FONT_SIZE, type DevFontSize } from "./font";
import { LANGUAGES, type Language } from "./i18n";
import type { ShortcutOverrides } from "./shortcuts";
import { ALL_THEMES, type ThemeId } from "./theme";

export const TOAST_POSITIONS = ["bottomRight", "topRight", "bottomLeft"] as const;
export type ToastPosition = (typeof TOAST_POSITIONS)[number];
export const TOAST_MAX = { min: 1, max: 5, default: 3 };

/** 說明與 GitHub 頁在程式內顯示，還是用預設瀏覽器開啟。 */
export const HELP_VIEWERS = ["inApp", "browser"] as const;
export type HelpViewer = (typeof HELP_VIEWERS)[number];

/** 開發者工具面板的位置。 */
export const DEV_POSITIONS = ["right", "bottom"] as const;
export type DevPosition = (typeof DEV_POSITIONS)[number];

/** 工作列常駐的預設值。Linux 有些桌面不顯示系統匣圖示，視窗藏起來會不容易叫回來，所以預設關閉。 */
export const trayByDefault = (userAgent: string) => !/Linux/i.test(userAgent);

export interface Settings {
  language: Language;
  theme: ThemeId;
  checkUpdatesOnStartup: boolean;
  tourDone: boolean;
  delimiter: JoinKind;
  /** 工具頁是否顯示 SQL 條件；工具頁的眼睛按鈕只切換當次畫面，不改這裡。 */
  showSqlPanel: boolean;
  /** 隱藏系統標題列，改用自己的精簡標題列。 */
  compactTitleBar: boolean;
  helpViewer: HelpViewer;
  /** 工作列常駐：顯示系統匣圖示，按 ✕ 只收到背景。 */
  trayResident: boolean;
  toastPosition: ToastPosition;
  /** 同時最多顯示幾則通知。 */
  toastMax: number;
  /** 截圖資料夾的完整路徑；空字串 = 預設（「圖片」裡的 RustSplitter）。 */
  screenshotFolder: string;
  column: string;
  unquoteNumbers: boolean;
  itemsPerLine: number;
  chunkSize: number;
  /** 左欄寬度 px；0 = 自動。 */
  leftWidth: number;
  /** 分隔資料在左欄佔的高度百分比。 */
  joinedPercent: number;
  /** 系統字型名稱；空字串 = 內建字型。 */
  font: string;
  /** 整個 App 的字級 px。 */
  fontSize: number;
  /** 版面配置密度；只影響間距，不影響字級。 */
  density: Density;
  /** 開啟後按 F12 顯示開發者工具。 */
  devMode: boolean;
  devFontSize: DevFontSize;
  /** 開發者工具用 WebView 內建的獨立視窗；開啟時 devPosition 與 devFontSize 不作用。 */
  devWindow: boolean;
  devPosition: DevPosition;
  /** 改過的快捷鍵；沒列出的用該平台的預設值。 */
  shortcuts: ShortcutOverrides;
}

export const STORAGE_KEY = "rustsplitter.settings.v1";

export const defaultSettings: Settings = {
  language: "zh-TW",
  theme: "system",
  checkUpdatesOnStartup: true,
  tourDone: false,
  delimiter: "pipe",
  showSqlPanel: true,
  compactTitleBar: false,
  helpViewer: "inApp",
  trayResident: trayByDefault(navigator.userAgent),
  toastPosition: "bottomRight",
  toastMax: TOAST_MAX.default,
  screenshotFolder: "",
  column: "ima01",
  unquoteNumbers: false,
  itemsPerLine: 0,
  chunkSize: 1000,
  leftWidth: 0,
  joinedPercent: 55,
  font: "",
  fontSize: FONT_SIZE.default,
  density: "default",
  devMode: false,
  devFontSize: "medium",
  devWindow: false,
  devPosition: "bottom",
  shortcuts: {},
};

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
const intBetween =
  (min: number, max: number): Validator<number> =>
  (v): v is number =>
    intAtLeast(min)(v) && v <= max;

const isShortcuts: Validator<ShortcutOverrides> = (v): v is ShortcutOverrides =>
  typeof v === "object" &&
  v !== null &&
  !Array.isArray(v) &&
  Object.values(v).every((keys) => Array.isArray(keys) && keys.every(isString));

const validators: { [K in keyof Settings]: Validator<Settings[K]> } = {
  language: oneOf(LANGUAGES.map((l) => l.id)),
  theme: oneOf(ALL_THEMES),
  checkUpdatesOnStartup: isBool,
  tourDone: isBool,
  delimiter: oneOf(JOIN_KINDS),
  showSqlPanel: isBool,
  compactTitleBar: isBool,
  helpViewer: oneOf(HELP_VIEWERS),
  trayResident: isBool,
  toastPosition: oneOf(TOAST_POSITIONS),
  toastMax: intBetween(TOAST_MAX.min, TOAST_MAX.max),
  screenshotFolder: isString,
  column: isString,
  unquoteNumbers: isBool,
  itemsPerLine: intAtLeast(0),
  chunkSize: intAtLeast(1),
  leftWidth: intAtLeast(0),
  joinedPercent: intAtLeast(1),
  font: isString,
  fontSize: intBetween(FONT_SIZE.min, FONT_SIZE.max),
  density: oneOf(DENSITIES),
  devMode: isBool,
  devFontSize: oneOf(Object.keys(DEV_FONT_SIZES) as DevFontSize[]),
  devWindow: isBool,
  devPosition: oneOf(DEV_POSITIONS),
  shortcuts: isShortcuts,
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
