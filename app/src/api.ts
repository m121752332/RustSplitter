// 與 Rust core 的 IPC 契約。形狀由 crates/core/tests/ipc_contract.rs 鎖定，兩邊要一起改。
import { invoke } from "@tauri-apps/api/core";

export type Delimiter =
  | { kind: "auto" }
  | { kind: "newline" }
  | { kind: "tab" }
  | { kind: "comma" }
  | { kind: "semicolon" }
  | { kind: "pipe" }
  | { kind: "colon" }
  | { kind: "whitespace" }
  | { kind: "custom"; value: string };

export type DelimiterKind = Delimiter["kind"];

export interface CleanOptions {
  trim: boolean;
  skipEmpty: boolean;
  dedupe: boolean;
  ignoreCase: boolean;
}

export interface SqlOptions {
  column: string;
  unquoteNumbers: boolean;
  chunkSize: number;
  itemsPerLine: number;
}

export interface ProcessOptions {
  delimiter: Delimiter;
  clean: CleanOptions;
  sql: SqlOptions;
}

export interface Duplicate {
  value: string;
  count: number;
}

export interface ProcessResult {
  delimiter: Delimiter;
  items: string[];
  duplicates: Duplicate[];
  rawCount: number;
  sql: string | null;
}

export const defaultOptions: ProcessOptions = {
  delimiter: { kind: "auto" },
  clean: { trim: true, skipEmpty: true, dedupe: true, ignoreCase: false },
  sql: { column: "ima01", unquoteNumbers: false, chunkSize: 1000, itemsPerLine: 0 },
};

export async function processText(input: string, options: ProcessOptions): Promise<ProcessResult> {
  try {
    return await invoke<ProcessResult>("process", { input, options });
  } catch (e) {
    throw e instanceof Error ? e : new Error(String(e));
  }
}

export interface PasteResult {
  items: string[];
  duplicates: Duplicate[];
  pastedCount: number;
}

export interface AppendResult {
  items: string[];
  added: number;
  skipped: number;
  duplicates: Duplicate[];
}

/** 工具頁可選的分隔符號（與 C# 版相同）以及串接用的字元。 */
export const JOIN_SEPARATORS = { pipe: "|", comma: ",", semicolon: ";", colon: ":", whitespace: " " } as const;
export type JoinKind = keyof typeof JOIN_SEPARATORS;
export const JOIN_KINDS = Object.keys(JOIN_SEPARATORS) as JoinKind[];

async function call<T>(cmd: string, args: Record<string, unknown>): Promise<T> {
  try {
    return await invoke<T>(cmd, args);
  } catch (e) {
    throw e instanceof Error ? e : new Error(String(e));
  }
}

export const pasteText = (text: string) => call<PasteResult>("paste_text", { text });
export const appendText = (existing: string[], text: string) => call<AppendResult>("append_text", { existing, text });
export const splitText = (text: string, delimiter: Delimiter) => call<string[]>("split_text", { text, delimiter });
/** 組好的 SQL 與要提醒使用者的狀態，欄位說明見 crates/core/src/sql.rs。 */
export interface SqlCondition {
  sql: string;
  groups: number;
  placeholderColumn: boolean;
  quotedAll: boolean;
}

export const buildSql = (items: string[], options: SqlOptions) => call<SqlCondition>("build_sql", { items, options });
