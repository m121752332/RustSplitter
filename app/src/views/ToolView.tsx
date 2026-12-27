import { useEffect, useRef, useState } from "react";
import { processText, type Delimiter, type DelimiterKind, type ProcessOptions, type ProcessResult } from "../api";
import type { MessageKey } from "../i18n";
import { copyText } from "../platform";
import { useSettings } from "../state";

export const DELIMITER_KINDS: DelimiterKind[] = ["auto", "newline", "tab", "comma", "semicolon", "pipe", "whitespace", "custom"];

function toDelimiter(kind: DelimiterKind, custom: string): Delimiter {
  return kind === "custom" ? { kind, value: custom } : { kind };
}

/** 主畫面：貼上 → 呼叫 Rust → 顯示清單與 SQL。選項初始值來自設定。 */
export default function ToolView({ debounceMs }: { debounceMs: number }) {
  const { settings, t } = useSettings();
  const [input, setInput] = useState("");
  const [kind, setKind] = useState<DelimiterKind>(settings.delimiter);
  const [custom, setCustom] = useState(settings.customDelimiter);
  const [column, setColumn] = useState(settings.column);
  const [unquote, setUnquote] = useState(settings.unquoteNumbers);
  const [ignoreCase, setIgnoreCase] = useState(settings.ignoreCase);
  const [result, setResult] = useState<ProcessResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const requestId = useRef(0);
  const { itemsPerLine, chunkSize } = settings;

  useEffect(() => {
    if (!input.trim()) {
      setResult(null);
      setError(null);
      return;
    }
    const options: ProcessOptions = {
      delimiter: toDelimiter(kind, custom),
      clean: { trim: true, skipEmpty: true, dedupe: true, ignoreCase },
      sql: { column, unquoteNumbers: unquote, itemsPerLine, chunkSize },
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
  }, [input, kind, custom, column, unquote, ignoreCase, itemsPerLine, chunkSize, debounceMs]);

  useEffect(() => setCopied(false), [result]);

  async function copySql() {
    if (!result?.sql) return;
    await copyText(result.sql);
    setCopied(true);
  }

  return (
    <div className="tool">
      <section className="left" data-tour="input">
        <label htmlFor="input">{t("tool.input")}</label>
        <textarea
          id="input"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder={t("tool.inputPlaceholder")}
          spellCheck={false}
        />
        {result && <p className="stats">{t("tool.stats", { items: result.items.length, raw: result.rawCount })}</p>}
        {result && result.duplicates.length > 0 && (
          <ul className="dups" aria-label={t("tool.duplicates")}>
            {result.duplicates.map((d) => (
              <li key={d.value}>
                {d.value} × {d.count}
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="right">
        <fieldset className="options card" data-tour="options">
          <label>
            {t("tool.delimiter")}
            <select value={kind} onChange={(e) => setKind(e.target.value as DelimiterKind)}>
              {DELIMITER_KINDS.map((k) => (
                <option key={k} value={k}>
                  {t(`delim.${k}` as MessageKey)}
                </option>
              ))}
            </select>
          </label>
          {kind === "custom" && (
            <label>
              {t("tool.customDelimiter")}
              <input value={custom} onChange={(e) => setCustom(e.target.value)} />
            </label>
          )}
          <label>
            {t("tool.column")}
            <input value={column} onChange={(e) => setColumn(e.target.value)} spellCheck={false} />
          </label>
          <label className="check">
            <input type="checkbox" checked={unquote} onChange={(e) => setUnquote(e.target.checked)} />
            {t("tool.unquote")}
          </label>
          <label className="check">
            <input type="checkbox" checked={ignoreCase} onChange={(e) => setIgnoreCase(e.target.checked)} />
            {t("tool.ignoreCase")}
          </label>
        </fieldset>

        {error && (
          <p role="alert" className="error">
            {error}
          </p>
        )}

        <div className="sql" data-tour="sql">
          <label htmlFor="sql">{t("tool.sql")}</label>
          <textarea id="sql" readOnly value={result?.sql ?? ""} spellCheck={false} />
          <div className="actions">
            <button type="button" className="primary" onClick={copySql} disabled={!result?.sql}>
              {t("tool.copy")}
            </button>
            {copied && <span className="muted">{t("tool.copied")}</span>}
          </div>
        </div>
      </section>
    </div>
  );
}
