import { useCallback, useEffect, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from "react";
import {
  appendText,
  buildSql,
  JOIN_KINDS,
  JOIN_SEPARATORS,
  pasteText,
  splitText,
  type Duplicate,
  type JoinKind,
} from "../api";
import { Icon } from "../components/Icons";
import { useToasts } from "../components/Toasts";
import { LANGUAGES, type Language, type MessageKey } from "../i18n";
import { copyText, readText } from "../platform";
import { useSettings } from "../state";
import { availableThemes, type ThemeId } from "../theme";

interface Editing {
  index: number;
  value: string;
  isNew: boolean;
}

/**
 * 工具頁，版面與行為比照 C# 版 DataSplitter：
 * 上方工具列（分隔符號／語言／主題／導覽）、左側分隔資料與 SQL 條件、右側資料表。
 * 資料表（items）是唯一的資料來源，分隔資料與 SQL 都由它推導。
 */
export default function ToolView({ debounceMs, onStartTour }: { debounceMs: number; onStartTour: () => void }) {
  const { settings, update, t, now } = useSettings();
  const toasts = useToasts();

  const [items, setItems] = useState<string[]>([]);
  const [separator, setSeparator] = useState<JoinKind>(settings.delimiter);
  const [joinedText, setJoinedText] = useState("");
  const [duplicates, setDuplicates] = useState<Duplicate[]>([]);
  const [pastedCount, setPastedCount] = useState(0);
  const [sql, setSql] = useState("");
  const [sqlError, setSqlError] = useState<string | null>(null);
  const [showSqlOptions, setShowSqlOptions] = useState(false);
  const [showDuplicates, setShowDuplicates] = useState(false);
  const [selected, setSelected] = useState<number | null>(null);
  const [editing, setEditing] = useState<Editing | null>(null);
  const userTyping = useRef(false);
  const sqlRequest = useRef(0);
  const splitRequest = useRef(0);

  const { column, itemsPerLine, unquoteNumbers, chunkSize, showSqlPanel } = settings;
  const committed = editing?.isNew ? items.filter((_, i) => i !== editing.index) : items;

  // 資料表 → 分隔資料（使用者正在輸入分隔資料時不覆寫）。
  useEffect(() => {
    if (userTyping.current) return;
    setJoinedText(committed.join(JOIN_SEPARATORS[separator]));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [items, separator, editing?.isNew]);

  // 資料表 → SQL（Rust 組字串，只採用最後一次結果）。
  const committedKey = committed.join("\u0000");
  useEffect(() => {
    const id = ++sqlRequest.current;
    if (committed.length === 0) {
      setSql("");
      setSqlError(null);
      return;
    }
    buildSql(committed, { column, itemsPerLine, unquoteNumbers, chunkSize }).then(
      (s) => id === sqlRequest.current && (setSql(s), setSqlError(null)),
      (e: Error) => id === sqlRequest.current && (setSql(""), setSqlError(e.message)),
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [committedKey, column, itemsPerLine, unquoteNumbers, chunkSize]);

  const replaceItems = useCallback((next: string[]) => {
    userTyping.current = false;
    setEditing(null);
    setSelected(null);
    setItems(next);
  }, []);

  const paste = useCallback(async () => {
    const text = await readText();
    if (!text.trim()) return toasts.show(t("toast.clipboardEmpty"), "warning");
    const r = await pasteText(text);
    replaceItems(r.items);
    setDuplicates(r.duplicates);
    setPastedCount(r.pastedCount);
    toasts.show(t("toast.pasted", { count: r.items.length }));
  }, [replaceItems, t, toasts]);

  const append = useCallback(async () => {
    const text = await readText();
    if (!text.trim()) return toasts.show(t("toast.clipboardEmpty"), "warning");
    const r = await appendText(committed, text);
    replaceItems(r.items);
    setDuplicates(r.duplicates);
    setPastedCount(committed.length + r.added + r.skipped);
    toasts.show(
      r.skipped > 0 ? t("toast.appended", { added: r.added, skipped: r.skipped }) : t("toast.appendedAll", { added: r.added }),
      r.skipped > 0 ? "warning" : "success",
    );
  }, [committed, replaceItems, t, toasts]);

  function clearAll() {
    replaceItems([]);
    setDuplicates([]);
    setPastedCount(0);
    setSeparator(settings.delimiter);
    setJoinedText("");
    toasts.show(t("toast.cleared"), "info");
  }

  // Alt+P 貼上、Alt+Shift+P 追加（與 C# 版相同）。
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (!e.altKey || e.key.toLowerCase() !== "p") return;
      e.preventDefault();
      void (e.shiftKey ? append() : paste());
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [append, paste]);

  // 直接編輯分隔資料 → 切開成資料表。
  useEffect(() => {
    if (!userTyping.current) return;
    const id = ++splitRequest.current;
    const timer = setTimeout(() => {
      splitText(joinedText, { kind: separator }).then(
        (next) => {
          if (id !== splitRequest.current) return;
          setEditing(null);
          setSelected(null);
          setItems(next);
        },
        () => {},
      );
    }, debounceMs);
    return () => clearTimeout(timer);
  }, [joinedText, separator, debounceMs]);

  async function copy(text: string) {
    if (!text) return;
    await copyText(text);
    toasts.show(t("tool.copied"));
  }

  // ===== 資料表編輯 =====

  function removeAt(index: number) {
    userTyping.current = false;
    setEditing(null);
    setSelected(null);
    setItems((xs) => xs.filter((_, i) => i !== index));
  }

  function startNewRow(at: number) {
    userTyping.current = false;
    setItems((xs) => [...xs.slice(0, at), "", ...xs.slice(at)]);
    setSelected(at);
    setEditing({ index: at, value: "", isNew: true });
  }

  function commitEdit() {
    if (!editing) return;
    const value = editing.value.trim();
    const { index, isNew } = editing;
    setEditing(null);
    if (!value) {
      if (isNew) setItems((xs) => xs.filter((_, i) => i !== index));
      return;
    }
    if (items.some((x, i) => i !== index && x === value)) {
      toasts.show(t("toast.editDuplicate", { value }), "warning");
      if (isNew) setItems((xs) => xs.filter((_, i) => i !== index));
      return;
    }
    setItems((xs) => xs.map((x, i) => (i === index ? value : x)));
  }

  function cancelEdit() {
    if (editing?.isNew) setItems((xs) => xs.filter((_, i) => i !== editing.index));
    setEditing(null);
  }

  function onTableKey(e: ReactKeyboardEvent) {
    if (editing || selected === null) return;
    if (e.key === "Insert") {
      e.preventDefault();
      startNewRow(selected + 1);
    } else if (e.key === "Delete") {
      e.preventDefault();
      removeAt(selected);
    }
  }

  const sep = (k: JoinKind) => t(`delim.${k}` as MessageKey);

  return (
    <div className="tool">
      <div className="toolbar card" data-tour="toolbar">
        <div className="tb-field">
          <span aria-hidden>{t("tool.delimiter")}</span>
          <select aria-label={t("tool.delimiter")} value={separator} onChange={(e) => setSeparator(e.target.value as JoinKind)}>
            {JOIN_KINDS.map((k) => (
              <option key={k} value={k}>
                {sep(k)}
              </option>
            ))}
          </select>
        </div>
        <div className="tb-field">
          <Icon name="languages" className="accent" />
          <span aria-hidden>{t("settings.language")}</span>
          <select aria-label={t("settings.language")} value={settings.language} onChange={(e) => update({ language: e.target.value as Language })}>
            {LANGUAGES.map((l) => (
              <option key={l.id} value={l.id}>
                {l.label}
              </option>
            ))}
          </select>
        </div>
        <div className="tb-field">
          <Icon name="palette" className="accent" />
          <span aria-hidden>{t("settings.theme")}</span>
          <select aria-label={t("settings.theme")} value={settings.theme} onChange={(e) => update({ theme: e.target.value as ThemeId })}>
            {availableThemes(now).map((id) => (
              <option key={id} value={id}>
                {t(`theme.${id}` as MessageKey)}
              </option>
            ))}
          </select>
        </div>
        <span className="spacer" />
        <button type="button" className="pill accent-text" onClick={onStartTour}>
          <Icon name="compass" />
          {t("tool.guide")}
        </button>
      </div>

      <div className="panes">
        <section className="pane left card">
          <div className="joined" data-tour="joined">
            <div className="pane-head">
              <h2>
                <Icon name="database" size={18} />
                <label htmlFor="joined">{t("tool.joinedTitle")}</label>
              </h2>
              <button type="button" className="icon-btn" aria-label={t("tool.copyJoined")} title={t("tool.copyJoined")} onClick={() => copy(joinedText)}>
                <Icon name="clipboard" />
              </button>
            </div>
            <textarea
              id="joined"
              value={joinedText}
              placeholder={t("tool.joinedPlaceholder")}
              spellCheck={false}
              onChange={(e) => {
                userTyping.current = true;
                setJoinedText(e.target.value);
              }}
              onBlur={() => (userTyping.current = false)}
            />
          </div>

          <div className={`sql-block ${showSqlPanel ? "" : "collapsed"}`} data-tour="sql">
            <div className="pane-head">
              <h2>
                <Icon name="edit" size={18} />
                {showSqlPanel ? <label htmlFor="sql">{t("tool.sql")}</label> : <span>{t("tool.sql")}</span>}
              </h2>
              <div className="head-actions">
                {showSqlPanel && (
                  <>
                    <button
                      type="button"
                      className={`icon-btn ${showSqlOptions ? "on" : ""}`}
                      aria-label={t("tool.sqlOptions")}
                      aria-expanded={showSqlOptions}
                      title={t("tool.sqlOptions")}
                      onClick={() => setShowSqlOptions((v) => !v)}
                    >
                      <Icon name="sliders" />
                    </button>
                    <button type="button" className="icon-btn" aria-label={t("tool.copy")} title={t("tool.copy")} onClick={() => copy(sql)} disabled={!sql}>
                      <Icon name="clipboard" />
                    </button>
                  </>
                )}
                <button
                  type="button"
                  className="icon-btn"
                  aria-label={showSqlPanel ? t("tool.hideSql") : t("tool.showSql")}
                  title={showSqlPanel ? t("tool.hideSql") : t("tool.showSql")}
                  onClick={() => update({ showSqlPanel: !showSqlPanel })}
                >
                  <Icon name={showSqlPanel ? "eyeOff" : "eye"} />
                </button>
              </div>
            </div>
            {showSqlPanel && (
              <>
                {showSqlOptions && (
                  <div className="sql-options">
                    <label>
                      <span>{t("tool.column")}</span>
                      <input value={column} spellCheck={false} onChange={(e) => update({ column: e.target.value })} />
                    </label>
                    <div className="sql-options-row">
                      <label>
                        <span>{t("tool.itemsPerLine")}</span>
                        <input
                          type="number"
                          min={0}
                          value={itemsPerLine}
                          onChange={(e) => {
                            const n = Number(e.target.value);
                            if (Number.isInteger(n) && n >= 0) update({ itemsPerLine: n });
                          }}
                        />
                      </label>
                      <label className="check">
                        <input type="checkbox" checked={unquoteNumbers} onChange={(e) => update({ unquoteNumbers: e.target.checked })} />
                        {t("tool.unquote")}
                      </label>
                    </div>
                    <small className="muted">{t("tool.sqlHint")}</small>
                  </div>
                )}
                {sqlError && (
                  <p role="alert" className="error">
                    {sqlError}
                  </p>
                )}
                <textarea id="sql" className="sql-out" readOnly value={sql} spellCheck={false} />
              </>
            )}
          </div>
        </section>

        <section className="pane right card">
          <div className="actions-bar" data-tour="paste">
            <button type="button" className="success" onClick={paste}>
              <Icon name="clipboard" />
              {t("tool.paste")}
            </button>
            <button type="button" onClick={append}>
              <Icon name="clipboardPlus" />
              {t("tool.append")}
            </button>
            <span className="spacer" />
            <button type="button" onClick={() => setShowDuplicates(true)} disabled={duplicates.length === 0}>
              <Icon name="list" />
              {t("tool.duplicatesCount", { count: duplicates.length })}
            </button>
            <button type="button" className="danger-outline" onClick={clearAll}>
              <Icon name="x" />
              {t("tool.clear")}
            </button>
          </div>

          <div className="grid" tabIndex={-1} onKeyDown={onTableKey}>
            <table aria-label={t("tool.listTitle")}>
              <thead>
                <tr>
                  <th className="no">{t("tool.rowNo")}</th>
                  <th>
                    <span className="th-content">
                      <Icon name="edit" />
                      {t("tool.content")}
                    </span>
                  </th>
                  <th className="total">
                    <span className="badge">{t("tool.total", { count: committed.length })}</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {items.map((value, i) => (
                  <tr
                    key={`${i}-${value}`}
                    className={selected === i ? "selected" : undefined}
                    aria-selected={selected === i}
                    onClick={() => setSelected(i)}
                  >
                    <td className="no">{i + 1}</td>
                    <td className="value" onDoubleClick={() => setEditing({ index: i, value, isNew: false })}>
                      {editing?.index === i ? (
                        <input
                          aria-label={t("tool.content")}
                          autoFocus
                          value={editing.value}
                          onChange={(e) => setEditing({ ...editing, value: e.target.value })}
                          onKeyDown={(e) => {
                            if (e.key === "Enter") {
                              e.preventDefault();
                              commitEdit();
                            } else if (e.key === "Escape") {
                              e.preventDefault();
                              e.stopPropagation();
                              cancelEdit();
                            }
                          }}
                          onBlur={commitEdit}
                        />
                      ) : (
                        value
                      )}
                    </td>
                    <td className="row-actions">
                      <button type="button" className="icon-btn ghost" title={t("tool.removeRow")} onClick={(e) => (e.stopPropagation(), removeAt(i))}>
                        <Icon name="x" size={14} />
                        <span className="sr-only">{t("tool.removeRow")}</span>
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {items.length === 0 && (
              <div className="empty">
                <p>{t("tool.empty")}</p>
                <p>{t("tool.emptyHint")}</p>
              </div>
            )}
          </div>
          <button type="button" className="add-row" onClick={() => startNewRow(items.length)}>
            <Icon name="plus" />
            {t("tool.addRow")}
          </button>
        </section>
      </div>

      {showDuplicates && (
        <div className="modal-backdrop" onClick={() => setShowDuplicates(false)}>
          <div role="dialog" aria-modal="true" aria-label={t("tool.dupTitle")} className="modal card" onClick={(e) => e.stopPropagation()}>
            <h2>{t("tool.dupTitle")}</h2>
            <p className="muted">{t("tool.dupSummary", { pasted: pastedCount, kinds: duplicates.length })}</p>
            <ul className="dup-list">
              {duplicates.map((d) => (
                <li key={d.value}>
                  <span>{d.value}</span>
                  <span className="badge">× {d.count}</span>
                </li>
              ))}
            </ul>
            <div className="actions">
              <span className="spacer" />
              <button type="button" className="primary" autoFocus onClick={() => setShowDuplicates(false)}>
                {t("tool.close")}
              </button>
            </div>
          </div>
        </div>
      )}
      {toasts.host}
    </div>
  );
}
