import type { ReactNode } from "react";
import { JOIN_KINDS, type JoinKind } from "../api";
import { Icon, type IconName } from "../components/Icons";
import { useToasts } from "../components/Toasts";
import { LANGUAGES, type Language, type MessageKey } from "../i18n";
import { useSettings } from "../state";
import type { UpdateCheckProps } from "../useUpdateCheck";
import { useShortcuts } from "../useShortcuts";
import DevSettings from "./settings/DevSettings";
import ShortcutSettings from "./settings/ShortcutSettings";
import UiSettings from "./settings/UiSettings";
import UpdateSettings from "./settings/UpdateSettings";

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
  const { keyText } = useShortcuts();

  if (!category) {
    return (
      <div className="settings">
        <h1>{t("settings.title")}</h1>
        <div className="cat-list">
          {CATEGORIES.map(({ id, icon }) => (
            <button key={id} type="button" className="cat card" onClick={() => onCategory(id)}>
              <Icon name={icon} size={22} />
              <span className="cat-text">
                <strong>{t(`settings.cat.${id}` as MessageKey)}</strong>
                <small>{t(`settings.cat.${id}.desc` as MessageKey, { key: keyText("devtools") })}</small>
              </span>
            </button>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="settings">
      <div className="crumbs">
        <button type="button" className="back" aria-label={t("settings.back")} title={t("settings.back")} onClick={() => onCategory(null)}>
          {t("settings.title")}
        </button>
        <Icon name="chevronRight" size={20} />
        <h1>{t(`settings.cat.${category}` as MessageKey)}</h1>
      </div>
      {category === "general" && <General />}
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

function General() {
  const { settings, update, reset, t } = useSettings();
  const toasts = useToasts();
  return (
    <>
      <Group title={t("settings.language")}>
        <Row label={t("settings.language")}>
          <select value={settings.language} onChange={(e) => update({ language: e.target.value as Language })}>
            {LANGUAGES.map((l) => (
              <option key={l.id} value={l.id}>
                {l.label}
              </option>
            ))}
          </select>
        </Row>
      </Group>
      <Group title={t("settings.group.reset")}>
        <div className="row">
          <button type="button" className="danger" onClick={() => (reset(), toasts.show(t("toast.reset"), "info"))}>
            {t("settings.reset")}
          </button>
        </div>
      </Group>
    </>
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
      <Toggle label={t("tool.showSql")} checked={settings.showSqlPanel} onChange={(v) => update({ showSqlPanel: v })} />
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
