// 與 Rust core 的 IPC 契約。形狀由 crates/core/tests/ipc_contract.rs 鎖定，兩邊要一起改。
import { invoke } from "@tauri-apps/api/core";

export type Delimiter =
  | { kind: "auto" }
  | { kind: "newline" }
  | { kind: "tab" }
  | { kind: "comma" }
  | { kind: "semicolon" }
  | { kind: "pipe" }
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
