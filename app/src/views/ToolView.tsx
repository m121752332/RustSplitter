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
  type SqlCondition,
} from "../api";
import { Icon } from "../components/Icons";
import Splitter from "../components/Splitter";
import { useToasts } from "../components/Toasts";
import { LANGUAGES, type Language, type MessageKey } from "../i18n";
import { copyText, readText } from "../platform";
import { defaultSettings } from "../settings";
import { useSettings } from "../state";
import { availableThemes, type ThemeId } from "../theme";
import { runShortcut, useShortcutHandlers, useShortcuts } from "../useShortcuts";

/** SQL 條件，加上組它時的筆數與每組上限，提醒文字才會和內容一致。 */
type ShownSql = SqlCondition & { count: number; limit: number };
const EMPTY_SQL: ShownSql = { sql: "", groups: 0, placeholderColumn: false, quotedAll: false, count: 0, limit: 0 };

/** Excel 貼上格式：Tab 分欄、CRLF 分列；含特殊字元的值要加引號。 */
const excelCell = (v: string) => (/[\t\r\n"]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);
/** 只複製內容時也可能貼到記事本，所以只有不加引號 Excel 會切錯的值才加。 */
const plainCell = (v: string) => (/[\t\r\n]|^"/.test(v) ? excelCell(v) : v);
/** 輸入法選字用的 Enter、Esc 不算。macOS 的 WebKit 會先結束組字才送出按鍵，只能從 keyCode 229 看出來。 */
const isComposing = (e: ReactKeyboardEvent) => e.nativeEvent.isComposing || e.keyCode === 229;
const clamp = (n: number, min: number, max: number) => Math.round(Math.min(Math.max(n, min), Math.max(min, max)));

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
export default function ToolView({
  active,
  debounceMs,
  onStartTour,
  onOpenShortcuts,
}: {
  active: boolean;
  debounceMs: number;
  onStartTour: () => void;
  onOpenShortcuts: () => void;
}) {
  const { settings, update, t, now } = useSettings();
  const toasts = useToasts();
  const { bindings, keyText, withKey } = useShortcuts();

  const [items, setItems] = useState<string[]>([]);
  const [separator, setSeparator] = useState<JoinKind>(settings.delimiter);
  const [joinedText, setJoinedText] = useState("");
  const [duplicates, setDuplicates] = useState<Duplicate[]>([]);
  const [pastedCount, setPastedCount] = useState(0);
  const [condition, setCondition] = useState(EMPTY_SQL);
  const sql = condition.sql;
  const [sqlError, setSqlError] = useState<string | null>(null);
  const [showSqlPanel, setShowSqlPanel] = useState(settings.showSqlPanel);
  const [showSqlOptions, setShowSqlOptions] = useState(false);
  const [showDuplicates, setShowDuplicates] = useState(false);
  const [selected, setSelected] = useState<number | null>(null);
  const [editing, setEditing] = useState<Editing | null>(null);
  const userTyping = useRef(false);
  const sqlRequest = useRef(0);
  const splitRequest = useRef(0);
  const panesRef = useRef<HTMLDivElement>(null);
  const leftRef = useRef<HTMLElement>(null);
  const joinedRef = useRef<HTMLDivElement>(null);
  const sqlRef = useRef<HTMLDivElement>(null);

  const { column, itemsPerLine, unquoteNumbers, chunkSize, leftWidth, joinedPercent } = settings;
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
      setCondition(EMPTY_SQL);
      setSqlError(null);
      return;
    }
    const count = committed.length;
    buildSql(committed, { column, itemsPerLine, unquoteNumbers, chunkSize }).then(
      (r) => id === sqlRequest.current && (setCondition({ ...r, count, limit: chunkSize }), setSqlError(null)),
      (e: Error) => id === sqlRequest.current && (setCondition(EMPTY_SQL), setSqlError(e.message)),
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [committedKey, column, itemsPerLine, unquoteNumbers, chunkSize]);

  const replaceItems = useCallback((next: string[]) => {
    userTyping.current = false;
    setEditing(null);
    setSelected(null);
    setItems(next);
  }, []);

  /** 讀不到文字時提示使用者並回傳 null。 */
  const readClipboard = useCallback(async () => {
    try {
      const text = await readText();
      if (text.trim()) return text;
      toasts.show(t("toast.clipboardEmpty"), "warning");
    } catch {
      toasts.show(t("toast.clipboardFailed"), "error");
    }
    return null;
  }, [t, toasts]);

  const paste = useCallback(async () => {
    const text = await readClipboard();
    if (text === null) return;
    const r = await pasteText(text);
    replaceItems(r.items);
    setDuplicates(r.duplicates);
    setPastedCount(r.pastedCount);
    toasts.show(t("toast.pasted", { count: r.items.length }));
  }, [readClipboard, replaceItems, t, toasts]);

  const append = useCallback(async () => {
    const text = await readClipboard();
    if (text === null) return;
    const r = await appendText(committed, text);
    replaceItems(r.items);
    setDuplicates(r.duplicates);
    setPastedCount(committed.length + r.added + r.skipped);
    toasts.show(
      r.skipped > 0 ? t("toast.appended", { added: r.added, skipped: r.skipped }) : t("toast.appendedAll", { added: r.added }),
      r.skipped > 0 ? "warning" : "success",
    );
  }, [committed, readClipboard, replaceItems, t, toasts]);

  function clearAll() {
    replaceItems([]);
    setDuplicates([]);
    setPastedCount(0);
    setSeparator(settings.delimiter);
    setJoinedText("");
    toasts.show(t("toast.cleared"), "info");
  }

  // 在設定頁改了預設分隔符號，回來時直接套用。
  useEffect(() => setSeparator(settings.delimiter), [settings.delimiter]);
  // 眼睛按鈕只切換當次畫面；在設定頁改了才以設定為準。
  useEffect(() => setShowSqlPanel(settings.showSqlPanel), [settings.showSqlPanel]);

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

  async function copy(text: string, done = t("tool.copied")) {
    if (!text) return toasts.show(t("toast.nothingToCopy"), "warning");
    try {
      await copyText(text);
      toasts.show(done);
    } catch {
      toasts.show(t("toast.clipboardFailed"), "error");
    }
  }

  function copyRows() {
    if (committed.length === 0) return copy("");
    const rows = committed.map((v, i) => `${i + 1}\t${excelCell(v)}`);
    const header = `${t("tool.rowNo")}\t${t("tool.content")}`;
    return copy([header, ...rows].join("\r\n"), t("toast.copiedRows", { count: committed.length }));
  }

  function copyValues() {
    return copy(committed.map(plainCell).join("\r\n"), t("toast.copiedValues", { count: committed.length }));
  }

  // ===== 分隔條 =====

  function resizeColumns(px: number) {
    const total = panesRef.current?.clientWidth ?? 0;
    update({ leftWidth: clamp(px, 220, total - 330) });
  }

  function resizeRows(px: number) {
    const total = (joinedRef.current?.offsetHeight ?? 0) + (sqlRef.current?.offsetHeight ?? 0);
    if (total > 0) update({ joinedPercent: clamp((px / total) * 100, 25, 75) });
  }

  // ===== 資料表編輯 =====

  function removeAt(index: number) {
    toasts.show(t("toast.removed", { value: items[index] }), "info");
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

  /** 拿掉沒有存入的新列，選取退回上一列，可以接著用快捷鍵。 */
  function dropNewRow(index: number) {
    setItems((xs) => xs.filter((_, i) => i !== index));
    setSelected(index > 0 ? index - 1 : null);
  }

  /** 回傳是否已存入（空白或重複時不存）。 */
  function commitEdit(): boolean {
    if (!editing) return false;
    const value = editing.value.trim();
    const { index, isNew } = editing;
    setEditing(null);
    if (!value) {
      if (isNew) dropNewRow(index);
      return false;
    }
    if (items.some((x, i) => i !== index && x === value)) {
      toasts.show(t("toast.editDuplicate", { value }), "warning");
      if (isNew) dropNewRow(index);
      return false;
    }
    if (isNew) toasts.show(t("toast.added", { value }));
    else if (items[index] !== value) toasts.show(t("toast.updated", { value }));
    setItems((xs) => xs.map((x, i) => (i === index ? value : x)));
    return true;
  }

  /** Enter 確認；在最後一列新增時直接開下一筆，方便連續輸入。 */
  function commitWithEnter() {
    const continueAdding = editing?.isNew && editing.index === items.length - 1;
    if (commitEdit() && continueAdding) startNewRow(items.length);
  }

  function cancelEdit() {
    if (editing?.isNew) dropNewRow(editing.index);
    setEditing(null);
  }

  /** 選取列的快捷鍵只在焦點位於資料表時作用。 */
  function onTableKey(e: ReactKeyboardEvent) {
    if (editing || selected === null) return;
    // 焦點在列上的按鈕時，Enter 和空白鍵是按下按鈕。
    if ((e.key === "Enter" || e.key === " ") && e.target instanceof Element && e.target.closest("button")) return;
    runShortcut(e.nativeEvent, bindings, {
      insertRow: () => startNewRow(selected + 1),
      editRow: () => setEditing({ index: selected, value: items[selected], isNew: false }),
      removeRow: () => removeAt(selected),
    });
  }

  const sqlNotes = [
    condition.groups > 1 && t("tool.sqlSplitNote", { count: condition.count, limit: condition.limit, groups: condition.groups }),
    condition.placeholderColumn && t("tool.sqlPlaceholderNote"),
    condition.quotedAll && t("tool.sqlQuotedNote"),
  ].filter((n) => n !== false);

  const toggleSql = () => setShowSqlPanel((v) => !v);
  const copySql = () => copy(sql);

  // 在別頁或開著對話框時不作用，免得看不到就改了資料。
  useShortcutHandlers(
    {
      paste,
      append,
      copyJoined: () => copy(joinedText),
      copySql,
      copyRows,
      copyValues,
      duplicates: () => duplicates.length > 0 && setShowDuplicates(true),
      toggleSql,
      clear: clearAll,
      addRow: () => !editing && startNewRow(items.length),
    },
    active && !showDuplicates,
  );

  const sep = (k: JoinKind) => t(`delim.${k}` as MessageKey);

  return (
    <div className="tool" hidden={!active}>
      <div className="toolbar card">
        <div className="tb-field" data-tour="delimiter">
          <span aria-hidden>{t("tool.delimiter")}</span>
          <select aria-label={t("tool.delimiter")} value={separator} onChange={(e) => setSeparator(e.target.value as JoinKind)}>
            {JOIN_KINDS.map((k) => (
              <option key={k} value={k}>
                {sep(k)}
              </option>
            ))}
          </select>
        </div>
        <div className="tb-field" data-tour="language">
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
        <div className="tb-field" data-tour="theme">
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
        <div className="head-actions">
          <button
            type="button"
            className="pill accent-text"
            aria-label={t("settings.cat.shortcuts")}
            title={withKey(t("shortcut.shortcuts"), "shortcuts")}
            onClick={onOpenShortcuts}
          >
            <Icon name="keyboard" />
          </button>
          <button type="button" className="pill accent-text" data-tour="replay" onClick={onStartTour}>
            <Icon name="compass" />
            {t("tool.guide")}
          </button>
        </div>
      </div>

      <div
        className="panes"
        ref={panesRef}
        style={leftWidth ? { gridTemplateColumns: `clamp(220px, ${leftWidth}px, calc(100% - 330px)) var(--splitter, 10px) minmax(0, 1fr)` } : undefined}
      >
        <section className="pane left card" ref={leftRef}>
          <div className="joined" data-tour="joined" ref={joinedRef} style={showSqlPanel ? { flexGrow: joinedPercent } : undefined}>
            <div className="pane-head">
              <h2>
                <Icon name="database" size={18} />
                <label htmlFor="joined">{t("tool.joinedTitle")}</label>
              </h2>
              <button type="button" className="icon-btn" data-tour="copyJoined" aria-label={t("tool.copyJoined")} title={withKey(t("tool.copyJoined"), "copyJoined")} onClick={() => copy(joinedText)}>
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

          {showSqlPanel && (
            <Splitter
              orientation="horizontal"
              label={t("tool.resizeRows")}
              measure={() => joinedRef.current?.offsetHeight ?? 0}
              onResize={resizeRows}
              onReset={() => update({ joinedPercent: defaultSettings.joinedPercent })}
            />
          )}

          <div
            className={`sql-block ${showSqlPanel ? "" : "collapsed"}`}
            data-tour="sql"
            ref={sqlRef}
            style={showSqlPanel ? { flexGrow: 100 - joinedPercent } : undefined}
          >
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
                    <button type="button" className="icon-btn" aria-label={t("tool.copy")} title={withKey(t("tool.copy"), "copySql")} onClick={copySql} disabled={!sql}>
                      <Icon name="clipboard" />
                    </button>
                  </>
                )}
                <button
                  type="button"
                  className="icon-btn"
                  aria-label={showSqlPanel ? t("tool.hideSql") : t("tool.showSql")}
                  title={withKey(showSqlPanel ? t("tool.hideSql") : t("tool.showSql"), "toggleSql")}
                  onClick={toggleSql}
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
                      <input value={column} placeholder={t("tool.columnPlaceholder")} spellCheck={false} onChange={(e) => update({ column: e.target.value })} />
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
                {sqlNotes.length > 0 && (
                  <div role="status" className="sql-notes">
                    {sqlNotes.map((n) => (
                      <p key={n}>{n}</p>
                    ))}
                  </div>
                )}
                <textarea id="sql" className="sql-out" readOnly value={sql} spellCheck={false} />
              </>
            )}
          </div>
        </section>

        <Splitter
          orientation="vertical"
          label={t("tool.resizeColumns")}
          measure={() => leftRef.current?.offsetWidth ?? 0}
          onResize={resizeColumns}
          onReset={() => update({ leftWidth: defaultSettings.leftWidth })}
        />

        <section className="pane right card">
          <div className="actions-bar">
            <button type="button" className="success" data-tour="paste" title={withKey(t("tool.paste"), "paste")} onClick={paste}>
              <Icon name="clipboard" />
              {t("tool.paste")}
            </button>
            <button type="button" title={withKey(t("tool.append"), "append")} onClick={append}>
              <Icon name="clipboardPlus" />
              <span className="btn-text">{t("tool.append")}</span>
            </button>
            <button type="button" title={`${t("tool.duplicatesCount", { count: duplicates.length })}\n${withKey(t("shortcut.duplicates"), "duplicates")}`} onClick={() => setShowDuplicates(true)} disabled={duplicates.length === 0}>
              <Icon name="list" />
              <span className="btn-text">{t("tool.duplicatesCount", { count: duplicates.length })}</span>
              {duplicates.length > 0 && (
                <span className="corner-badge" aria-hidden>
                  {duplicates.length > 99 ? "99+" : duplicates.length}
                </span>
              )}
            </button>
            <button type="button" className="danger-outline" data-tour="clear" title={withKey(t("tool.clear"), "clear")} onClick={clearAll}>
              <Icon name="x" />
              <span className="btn-text">{t("tool.clear")}</span>
            </button>
          </div>

          <div className="grid" data-tour="table" tabIndex={-1} onKeyDown={onTableKey}>
            <table aria-label={t("tool.listTitle")}>
              <thead>
                <tr>
                  <th className="no">
                    <button type="button" className="copy-rows" data-tour="copyRows" aria-label={t("tool.copyRows")} title={withKey(t("tool.copyRows"), "copyRows")} onClick={copyRows}>
                      {t("tool.rowNo")}
                      <Icon name="clipboard" size={13} />
                    </button>
                  </th>
                  <th>
                    <button type="button" className="copy-rows" data-tour="copyValues" aria-label={t("tool.copyValues")} title={withKey(t("tool.copyValues"), "copyValues")} onClick={copyValues}>
                      {t("tool.content")}
                      <Icon name="clipboard" size={13} />
                    </button>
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
                            if (isComposing(e)) return;
                            if (e.key === "Enter") {
                              e.preventDefault();
                              commitWithEnter();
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
                      <button type="button" className="icon-btn ghost" title={withKey(t("tool.removeRow"), "removeRow")} onClick={(e) => (e.stopPropagation(), removeAt(i))}>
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
          <button type="button" className="add-row" data-tour="addRow" title={withKey(t("shortcut.addRow"), "addRow")} onClick={() => startNewRow(items.length)}>
            <Icon name="plus" />
            {t("tool.addRow", { key: keyText("insertRow") })}
          </button>
        </section>
      </div>

      {showDuplicates && (
        <div
          className="modal-backdrop"
          onClick={() => setShowDuplicates(false)}
          onKeyDown={(e) => {
            if (e.key !== "Escape") return;
            e.stopPropagation();
            setShowDuplicates(false);
          }}
        >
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
    </div>
  );
}
