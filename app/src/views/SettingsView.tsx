import { useEffect, useState, type ReactNode } from "react";
import type { DelimiterKind } from "../api";
import { LANGUAGES, type Language, type MessageKey } from "../i18n";
import { getAppVersion, GITHUB_URL, openExternal } from "../platform";
import { useSettings } from "../state";
import { availableThemes, type ThemeId } from "../theme";
import { DELIMITER_KINDS } from "./ToolView";

export type SettingsCategory = "general" | "data" | "sql" | "about";
const CATEGORIES: SettingsCategory[] = ["general", "data", "sql", "about"];
const ICONS: Record<SettingsCategory, string> = { general: "⚙", data: "✂", sql: "⌗", about: "ℹ" };

export interface SettingsViewProps {
  onReplayTour: () => void;
  onCheckUpdate: () => Promise<"none" | "found">;
}

/** 設定頁：首頁（分類卡片）→ 分類頁（分組）兩層，對應 DataSplitter 的分群設計。 */
export default function SettingsView(props: SettingsViewProps) {
  const { t } = useSettings();
  const [category, setCategory] = useState<SettingsCategory | null>(null);

  if (!category) {
    return (
      <div className="settings">
        <h1>{t("settings.title")}</h1>
        <div className="cat-list">
          {CATEGORIES.map((c) => (
            <button key={c} type="button" className="cat card" onClick={() => setCategory(c)}>
              <span className="cat-icon" aria-hidden>
                {ICONS[c]}
              </span>
              <span className="cat-text">
                <strong>{t(`settings.cat.${c}` as MessageKey)}</strong>
                <small>{t(`settings.cat.${c}.desc` as MessageKey)}</small>
              </span>
            </button>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="settings">
      <button type="button" className="link back" onClick={() => setCategory(null)}>
        <span aria-hidden>← </span>
        {t("settings.back")}
      </button>
      <h1>{t(`settings.cat.${category}` as MessageKey)}</h1>
      {category === "general" && <General />}
      {category === "data" && <Data />}
      {category === "sql" && <Sql />}
      {category === "about" && <About {...props} />}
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
  const { settings, update, t, now } = useSettings();
  return (
    <>
      <Group title={t("settings.group.appearance")}>
        <Row label={t("settings.language")}>
          <select value={settings.language} onChange={(e) => update({ language: e.target.value as Language })}>
            {LANGUAGES.map((l) => (
              <option key={l.id} value={l.id}>
                {l.label}
              </option>
            ))}
          </select>
        </Row>
        <Row label={t("settings.theme")}>
          <select value={settings.theme} onChange={(e) => update({ theme: e.target.value as ThemeId })}>
            {availableThemes(now).map((id) => (
              <option key={id} value={id}>
                {t(`theme.${id}` as MessageKey)}
              </option>
            ))}
          </select>
        </Row>
      </Group>
      <Group title={t("settings.group.startup")}>
        <Toggle
          label={t("settings.checkUpdates")}
          checked={settings.checkUpdatesOnStartup}
          onChange={(v) => update({ checkUpdatesOnStartup: v })}
        />
      </Group>
    </>
  );
}

function Data() {
  const { settings, update, t } = useSettings();
  return (
    <>
      <Group title={t("settings.group.split")}>
        <Row label={t("settings.defaultDelimiter")}>
          <select value={settings.delimiter} onChange={(e) => update({ delimiter: e.target.value as DelimiterKind })}>
            {DELIMITER_KINDS.map((k) => (
              <option key={k} value={k}>
                {t(`delim.${k}` as MessageKey)}
              </option>
            ))}
          </select>
        </Row>
        {settings.delimiter === "custom" && (
          <Row label={t("tool.customDelimiter")}>
            <input value={settings.customDelimiter} onChange={(e) => update({ customDelimiter: e.target.value })} />
          </Row>
        )}
      </Group>
      <Group title={t("settings.group.dedupe")}>
        <Toggle label={t("tool.ignoreCase")} checked={settings.ignoreCase} onChange={(v) => update({ ignoreCase: v })} />
      </Group>
    </>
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
          <input value={settings.column} spellCheck={false} onChange={(e) => update({ column: e.target.value })} />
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

function About({ onReplayTour, onCheckUpdate }: SettingsViewProps) {
  const { reset, t } = useSettings();
  const [version, setVersion] = useState("");
  const [status, setStatus] = useState<string | null>(null);

  useEffect(() => {
    getAppVersion().then(setVersion, () => setVersion("?"));
  }, []);

  async function check() {
    setStatus(t("update.checking"));
    try {
      const r = await onCheckUpdate();
      setStatus(r === "none" ? t("update.upToDate") : null);
    } catch (e) {
      setStatus(t("update.failed", { message: e instanceof Error ? e.message : String(e) }));
    }
  }

  return (
    <>
      <Group title={t("settings.group.version")}>
        <div className="row">
          <span>{t("settings.version")}</span>
          <code>{version && `v${version}`}</code>
        </div>
        <div className="row">
          <button type="button" onClick={check}>
            {t("settings.checkNow")}
          </button>
          {status && <span className="muted">{status}</span>}
        </div>
        <div className="row">
          <button type="button" className="link" onClick={() => openExternal(GITHUB_URL)}>
            {t("settings.github")}
          </button>
        </div>
      </Group>
      <Group title={t("settings.group.guide")}>
        <div className="row">
          <button type="button" onClick={onReplayTour}>
            {t("settings.replayTour")}
          </button>
          <button type="button" className="danger" onClick={reset}>
            {t("settings.reset")}
          </button>
        </div>
      </Group>
    </>
  );
}
