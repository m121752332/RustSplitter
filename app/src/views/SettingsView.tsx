import { useEffect, useRef, type ReactNode } from "react";
import { JOIN_KINDS, type JoinKind } from "../api";
import { Icon, type IconName } from "../components/Icons";
import type { MessageKey } from "../i18n";
import { useSettings } from "../state";
import type { UpdateCheckProps } from "../useUpdateCheck";
import { useShortcutHandlers, useShortcuts } from "../useShortcuts";
import DevSettings from "./settings/DevSettings";
import GeneralSettings from "./settings/GeneralSettings";
import ShortcutSettings from "./settings/ShortcutSettings";
import UiSettings from "./settings/UiSettings";
import UpdateSettings from "./settings/UpdateSettings";
import { useCategorySummaries } from "./settings/useCategorySummaries";

export type SettingsCategory = "general" | "ui" | "shortcuts" | "data" | "sql" | "update" | "dev";
const CATEGORIES: { id: SettingsCategory; icon: IconName }[] = [
  { id: "general", icon: "settings" },
  { id: "ui", icon: "palette" },
  { id: "shortcuts", icon: "keyboard" },
  { id: "data", icon: "list" },
  { id: "sql", icon: "database" },
  { id: "update", icon: "reload" },
  { id: "dev", icon: "code" },
];

/** 設定頁：首頁（分類卡片）→ 分類頁兩層，對應 DataSplitter 的分群設計。 */
export default function SettingsView({
  category,
  onCategory,
  ...updateProps
}: UpdateCheckProps & { category: SettingsCategory | null; onCategory: (c: SettingsCategory | null) => void }) {
  const { t } = useSettings();
  const { withKey } = useShortcuts();
  const summaries = useCategorySummaries(updateProps.availableVersion);
  const root = useRef<HTMLDivElement>(null);
  const back = () => onCategory(null);

  useShortcutHandlers({ settingsBack: back }, category !== null);
  // 滑鼠側鍵「上一頁」和快捷鍵相同。
  useEffect(() => {
    if (!category) return;
    const onMouse = (e: MouseEvent) => e.button === 3 && onCategory(null);
    window.addEventListener("mousedown", onMouse);
    return () => window.removeEventListener("mousedown", onMouse);
  }, [category, onCategory]);
  // 換頁後從最上面開始看。
  useEffect(() => {
    const scroller = root.current?.closest(".content");
    if (scroller) scroller.scrollTop = 0;
  }, [category]);

  if (!category) {
    return (
      <div className="settings" ref={root}>
        <h1>{t("settings.title")}</h1>
        <div className="cat-list">
          {CATEGORIES.map(({ id, icon }) => (
            <button key={id} type="button" className="cat card" onClick={() => onCategory(id)}>
              <Icon name={icon} size={22} />
              <span className="cat-text">
                <strong>{t(`settings.cat.${id}` as MessageKey)}</strong>
                <small>{summaries[id]}</small>
              </span>
            </button>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="settings" ref={root}>
      <div className="crumbs">
        <button type="button" className="back" aria-label={t("settings.back")} title={withKey(t("settings.back"), "settingsBack")} onClick={back}>
          {t("settings.title")}
        </button>
        <Icon name="chevronRight" size={20} />
        <h1>{t(`settings.cat.${category}` as MessageKey)}</h1>
      </div>
      {category === "general" && <GeneralSettings />}
      {category === "ui" && <UiSettings />}
      {category === "shortcuts" && <ShortcutSettings />}
      {category === "data" && <Data />}
      {category === "sql" && <Sql />}
      {category === "update" && <UpdateSettings {...updateProps} />}
      {category === "dev" && <DevSettings />}
    </div>
  );
}

function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="group card">
      <h2>{title}</h2>
      {children}
    </section>
  );
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="row">
      <span>{label}</span>
      {children}
    </label>
  );
}

function Toggle({ label, checked, onChange }: { label: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="row">
      <span>{label}</span>
      <input type="checkbox" role="switch" checked={checked} onChange={(e) => onChange(e.target.checked)} />
    </label>
  );
}

function Data() {
  const { settings, update, t } = useSettings();
  return (
    <Group title={t("settings.group.split")}>
      <Row label={t("settings.defaultDelimiter")}>
        <select value={settings.delimiter} onChange={(e) => update({ delimiter: e.target.value as JoinKind })}>
          {JOIN_KINDS.map((k) => (
            <option key={k} value={k}>
              {t(`delim.${k}` as MessageKey)}
            </option>
          ))}
        </select>
      </Row>
    </Group>
  );
}

function NumberInput({ value, min, max, onChange }: { value: number; min: number; max?: number; onChange: (v: number) => void }) {
  return (
    <input
      type="number"
      min={min}
      max={max}
      value={value}
      onChange={(e) => {
        const n = Number(e.target.value);
        if (Number.isInteger(n) && n >= min && (max === undefined || n <= max)) onChange(n);
      }}
    />
  );
}

function Sql() {
  const { settings, update, t } = useSettings();
  return (
    <>
      <Group title={t("settings.group.column")}>
        <Row label={t("tool.column")}>
          <input value={settings.column} placeholder={t("tool.columnPlaceholder")} spellCheck={false} onChange={(e) => update({ column: e.target.value })} />
        </Row>
        <Toggle label={t("tool.unquote")} checked={settings.unquoteNumbers} onChange={(v) => update({ unquoteNumbers: v })} />
      </Group>
      <Group title={t("settings.group.layout")}>
        <Row label={t("settings.itemsPerLine")}>
          <NumberInput value={settings.itemsPerLine} min={0} onChange={(v) => update({ itemsPerLine: v })} />
        </Row>
        <Row label={t("settings.chunkSize")}>
          <NumberInput value={settings.chunkSize} min={1} max={1000} onChange={(v) => update({ chunkSize: v })} />
        </Row>
      </Group>
    </>
  );
}
