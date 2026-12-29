import { useState, type KeyboardEvent } from "react";
import { Icon } from "../../components/Icons";
import Keys from "../../components/Keys";
import { useToasts } from "../../components/Toasts";
import {
  assignShortcut,
  comboOf,
  conflictsOf,
  defaultKeys,
  formatCombo,
  problemOf,
  sameKeys,
  SHORTCUT_GROUPS,
  SHORTCUT_IDS,
  SHORTCUTS,
  type ShortcutId,
} from "../../shortcuts";
import { useSettings } from "../../state";
import { useShortcuts } from "../../useShortcuts";

/** 一個動作最多幾組，避免列表太長。 */
const MAX_KEYS = 3;

interface Editing {
  id: ShortcutId;
  /** true = 加一組；false = 取代原本的。 */
  add: boolean;
  error?: string;
  /** 和其他動作重複，等使用者確認。 */
  pending?: { keys: string[]; others: ShortcutId[] };
}

/** 鍵盤快捷鍵：搜尋、修改、加一組、清除、恢復預設。 */
export default function ShortcutSettings() {
  const { settings, update, t } = useSettings();
  const { mac, bindings } = useShortcuts();
  const toasts = useToasts();
  const [query, setQuery] = useState("");
  const [byKey, setByKey] = useState(false);
  const [changedOnly, setChangedOnly] = useState(false);
  const [editing, setEditing] = useState<Editing | null>(null);

  const label = (id: ShortcutId) => t(SHORTCUTS[id].label);
  const isChanged = (id: ShortcutId) => !sameKeys(bindings[id], defaultKeys(id, mac));
  const anyChanged = SHORTCUT_IDS.some(isChanged);

  const q = query.trim().toLowerCase();
  const matches = (id: ShortcutId) => {
    const texts = bindings[id].map((k) => formatCombo(k, mac).toLowerCase());
    // 按鍵搜尋要完全相同，否則按 Ctrl+1 會連 Ctrl+1x 都找出來。
    if (byKey) return !q || texts.includes(q);
    return label(id).toLowerCase().includes(q) || texts.some((s) => s.includes(q));
  };
  const visible = SHORTCUT_IDS.filter((id) => matches(id) && (!changedOnly || isChanged(id) || editing?.id === id));

  function save(id: ShortcutId, keys: string[]) {
    update({ shortcuts: assignShortcut(settings.shortcuts, id, keys, mac) });
    setEditing(null);
  }

  /** 有重複時先問，沒有就直接存。 */
  function trySave(id: ShortcutId, keys: string[], add = false) {
    const others = conflictsOf(bindings, id, keys);
    if (others.length > 0) setEditing({ id, add, pending: { keys, others } });
    else save(id, keys);
  }

  function onRecord(e: KeyboardEvent, { id, add }: Editing) {
    // Tab 留給鍵盤使用者移到「清除」「取消」。
    if (e.key === "Tab") return;
    e.preventDefault();
    e.stopPropagation();
    if (e.key === "Escape") return setEditing(null);
    const combo = comboOf(e.nativeEvent);
    if (!combo) return;
    const problem = problemOf(combo, id, mac);
    if (problem) {
      return setEditing({ id, add, error: t(`shortcut.problem.${problem}`, { key: formatCombo(combo, mac) }) });
    }
    trySave(id, add ? [...bindings[id].filter((k) => k !== combo), combo] : [combo], add);
  }

  function onSearchKey(e: KeyboardEvent) {
    if (!byKey || e.key === "Tab" || e.key === "Escape") return;
    e.preventDefault();
    e.stopPropagation();
    const combo = comboOf(e.nativeEvent);
    if (combo) setQuery(formatCombo(combo, mac));
  }

  const renderEditor = (state: Editing) => {
    const { id, error, pending } = state;
    return (
      <div className="shortcut-editor">
        {pending ? (
          <>
            <span role="alert">
              {t("shortcut.conflict", {
                key: pending.keys
                  .filter((k) => pending.others.some((o) => bindings[o].includes(k)))
                  .map((k) => formatCombo(k, mac))
                  .join(", "),
                name: pending.others.map(label).join(", "),
              })}
            </span>
            <button type="button" className="primary" autoFocus onClick={() => save(id, pending.keys)}>
              {t("shortcut.replace")}
            </button>
          </>
        ) : (
          <>
            {/* 點一下可以重新取得焦點。 */}
            <button type="button" className="recorder" autoFocus aria-label={`${label(id)}: ${t("shortcut.record")}`} onKeyDown={(e) => onRecord(e, state)}>
              {t("shortcut.record")}
            </button>
            {!state.add && bindings[id].length > 0 && (
              <button type="button" onClick={() => save(id, [])}>
                {t("shortcut.clear")}
              </button>
            )}
          </>
        )}
        <button type="button" onClick={() => setEditing(null)}>
          {t("shortcut.cancel")}
        </button>
        {error && (
          <p role="alert" className="error">
            {error}
          </p>
        )}
      </div>
    );
  };

  const rowButton = (id: ShortcutId, text: string, icon: "pencil" | "plus" | "undo", onClick: () => void) => (
    <button type="button" className="icon-btn ghost" aria-label={`${text}: ${label(id)}`} title={text} onClick={onClick}>
      <Icon name={icon} />
    </button>
  );

  return (
    <div className="shortcuts">
      <div className="shortcut-search">
        <Icon name="search" />
        <input
          type="search"
          aria-label={t("shortcut.search")}
          placeholder={t(byKey ? "shortcut.searchByKey.hint" : "shortcut.search")}
          value={query}
          spellCheck={false}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={onSearchKey}
        />
        <button
          type="button"
          className={`icon-btn ${byKey ? "on" : ""}`}
          aria-label={t("shortcut.searchByKey")}
          title={t("shortcut.searchByKey")}
          aria-pressed={byKey}
          onClick={(e) => {
            setByKey(!byKey);
            setQuery("");
            e.currentTarget.parentElement?.querySelector("input")?.focus();
          }}
        >
          <Icon name="keyboard" />
        </button>
        <button type="button" className={changedOnly ? "primary" : ""} aria-pressed={changedOnly} onClick={() => setChangedOnly(!changedOnly)}>
          {t("shortcut.changed")}
        </button>
      </div>
      <div className="shortcut-note">
        <small className="muted">{t("shortcut.platform", { os: mac ? "macOS" : "Windows" })}</small>
        <button
          type="button"
          className="link"
          disabled={!anyChanged}
          onClick={() => {
            update({ shortcuts: {} });
            setEditing(null);
            toasts.show(t("shortcut.resetDone"), "info");
          }}
        >
          {t("shortcut.resetAll")}
        </button>
      </div>

      {visible.length === 0 && <p className="muted">{t("shortcut.noMatch")}</p>}
      {SHORTCUT_GROUPS.map((group) => {
        const ids = visible.filter((id) => SHORTCUTS[id].group === group);
        if (ids.length === 0) return null;
        return (
          <section key={group} className="group card">
            <h2>{t(`shortcut.group.${group}`)}</h2>
            <ul>
              {ids.map((id) => (
                <li key={id}>
                  <span className="shortcut-name">
                    {label(id)}
                    {isChanged(id) && <span className="badge">{t("shortcut.changed")}</span>}
                  </span>
                  {editing?.id === id ? (
                    renderEditor(editing)
                  ) : (
                    <span className="shortcut-keys">
                      <Keys keys={bindings[id]} mac={mac} />
                      {isChanged(id) && rowButton(id, t("shortcut.reset"), "undo", () => trySave(id, defaultKeys(id, mac)))}
                      {bindings[id].length > 0 && bindings[id].length < MAX_KEYS && rowButton(id, t("shortcut.add"), "plus", () => setEditing({ id, add: true }))}
                      {rowButton(id, t("shortcut.edit"), "pencil", () => setEditing({ id, add: false }))}
                    </span>
                  )}
                </li>
              ))}
            </ul>
          </section>
        );
      })}
      <small className="muted">{t("shortcut.fixed")}</small>
    </div>
  );
}
