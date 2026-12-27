import { useEffect, useRef, useState } from "react";
import { writeText } from "@tauri-apps/plugin-clipboard-manager";
import {
  defaultOptions,
  processText,
  type Delimiter,
  type DelimiterKind,
  type ProcessOptions,
  type ProcessResult,
} from "./api";
import "./App.css";

const DELIMITERS: { kind: DelimiterKind; label: string }[] = [
  { kind: "auto", label: "自動偵測" },
  { kind: "newline", label: "換行" },
  { kind: "tab", label: "Tab" },
  { kind: "comma", label: "逗號 ," },
  { kind: "semicolon", label: "分號 ;" },
  { kind: "pipe", label: "直線 |" },
  { kind: "whitespace", label: "空白" },
  { kind: "custom", label: "自訂…" },
];

function toDelimiter(kind: DelimiterKind, custom: string): Delimiter {
  return kind === "custom" ? { kind, value: custom } : { kind };
}

export default function App({ debounceMs = 150 }: { debounceMs?: number }) {
  const [input, setInput] = useState("");
  const [kind, setKind] = useState<DelimiterKind>("auto");
  const [custom, setCustom] = useState("");
  const [column, setColumn] = useState(defaultOptions.sql.column);
  const [unquote, setUnquote] = useState(defaultOptions.sql.unquoteNumbers);
  const [ignoreCase, setIgnoreCase] = useState(defaultOptions.clean.ignoreCase);
  const [result, setResult] = useState<ProcessResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const requestId = useRef(0);

  useEffect(() => {
    if (!input.trim()) {
      setResult(null);
      setError(null);
      return;
    }
    const options: ProcessOptions = {
      delimiter: toDelimiter(kind, custom),
      clean: { ...defaultOptions.clean, ignoreCase },
      sql: { ...defaultOptions.sql, column, unquoteNumbers: unquote },
    };
    const id = ++requestId.current;
    const timer = setTimeout(() => {
      processText(input, options).then(
        (r) => {
          if (id !== requestId.current) return;
          setResult(r);
          setError(null);
        },
        (e: Error) => {
          if (id !== requestId.current) return;
          setResult(null);
          setError(e.message);
        },
      );
    }, debounceMs);
    return () => clearTimeout(timer);
  }, [input, kind, custom, column, unquote, ignoreCase, debounceMs]);

  useEffect(() => setCopied(false), [result]);

  async function copySql() {
    if (!result?.sql) return;
    await writeText(result.sql);
    setCopied(true);
  }

  return (
    <main className="app">
      <section className="left">
        <label htmlFor="input">貼上資料</label>
        <textarea
          id="input"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="從 Excel 或 ERP 複製後貼上"
          spellCheck={false}
        />
        {result && (
          <p className="stats">
            輸出 {result.items.length} 筆（原始 {result.rawCount} 筆）
          </p>
        )}
        {result && result.duplicates.length > 0 && (
          <ul className="dups" aria-label="重複項">
            {result.duplicates.map((d) => (
              <li key={d.value}>
                {d.value} × {d.count}
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="right">
        <fieldset className="options">
          <label>
            分隔符號
            <select value={kind} onChange={(e) => setKind(e.target.value as DelimiterKind)}>
              {DELIMITERS.map((d) => (
                <option key={d.kind} value={d.kind}>
                  {d.label}
                </option>
              ))}
            </select>
          </label>
          {kind === "custom" && (
            <label>
              自訂分隔
              <input value={custom} onChange={(e) => setCustom(e.target.value)} />
            </label>
          )}
          <label>
            欄位名稱
            <input value={column} onChange={(e) => setColumn(e.target.value)} spellCheck={false} />
          </label>
          <label className="check">
            <input type="checkbox" checked={unquote} onChange={(e) => setUnquote(e.target.checked)} />
            數字不加引號
          </label>
          <label className="check">
            <input type="checkbox" checked={ignoreCase} onChange={(e) => setIgnoreCase(e.target.checked)} />
            去重忽略大小寫
          </label>
        </fieldset>

        {error && (
          <p role="alert" className="error">
            {error}
          </p>
        )}

        <label htmlFor="sql">SQL 條件</label>
        <textarea id="sql" readOnly value={result?.sql ?? ""} spellCheck={false} />
        <div className="actions">
          <button type="button" onClick={copySql} disabled={!result?.sql}>
            複製 SQL
          </button>
          {copied && <span className="copied">已複製</span>}
        </div>
      </section>
    </main>
  );
}
