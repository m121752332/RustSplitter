import { SettingCard, Switch } from "../../components/SettingCard";
import { useToasts } from "../../components/Toasts";
import { LANGUAGES, type Language } from "../../i18n";
import { HELP_VIEWERS, TOAST_MAX, TOAST_POSITIONS, type HelpViewer, type ToastPosition } from "../../settings";
import { useSettings } from "../../state";
import { useShortcuts } from "../../useShortcuts";

const TOAST_COUNTS = Array.from({ length: TOAST_MAX.max - TOAST_MAX.min + 1 }, (_, i) => TOAST_MAX.min + i);

/** 一般設置：工作列常駐、SQL 區塊、語言、標題列、說明開啟方式、通知、恢復預設。 */
export default function GeneralSettings() {
  const { settings, update, reset, t } = useSettings();
  const toasts = useToasts();
  const { keyText } = useShortcuts();
  return (
    <>
      <SettingCard icon="tray" title={t("settings.tray")} desc={t("settings.tray.desc")}>
        <Switch label={t("settings.tray")} checked={settings.trayResident} onChange={(v) => update({ trayResident: v })} />
      </SettingCard>
      <SettingCard icon="eye" title={t("settings.showSql")} desc={t("settings.showSql.desc")}>
        <Switch label={t("settings.showSql")} checked={settings.showSqlPanel} onChange={(v) => update({ showSqlPanel: v })} />
      </SettingCard>
      <SettingCard icon="languages" title={t("settings.language")} desc={t("settings.language.desc")}>
        <select aria-label={t("settings.language")} value={settings.language} onChange={(e) => update({ language: e.target.value as Language })}>
          {LANGUAGES.map((l) => (
            <option key={l.id} value={l.id}>
              {l.label}
            </option>
          ))}
        </select>
      </SettingCard>
      <SettingCard icon="window" title={t("settings.titleBar")} desc={t("settings.titleBar.desc")}>
        <Switch label={t("settings.titleBar")} checked={settings.compactTitleBar} onChange={(v) => update({ compactTitleBar: v })} />
      </SettingCard>
      <SettingCard icon="book" title={t("settings.helpViewer")} desc={t("settings.helpViewer.desc", { key: keyText("help") })}>
        <select aria-label={t("settings.helpViewer")} value={settings.helpViewer} onChange={(e) => update({ helpViewer: e.target.value as HelpViewer })}>
          {HELP_VIEWERS.map((id) => (
            <option key={id} value={id}>
              {t(`helpViewer.${id}`)}
            </option>
          ))}
        </select>
      </SettingCard>
      <SettingCard icon="bell" title={t("settings.toastPosition")} desc={t("settings.toastPosition.desc")}>
        <select
          aria-label={t("settings.toastPosition")}
          value={settings.toastPosition}
          onChange={(e) => {
            update({ toastPosition: e.target.value as ToastPosition });
            // 馬上示範新的位置。
            toasts.show(t("toast.positionChanged"), "info");
          }}
        >
          {TOAST_POSITIONS.map((p) => (
            <option key={p} value={p}>
              {t(`toast.position.${p}`)}
            </option>
          ))}
        </select>
      </SettingCard>
      <SettingCard icon="list" title={t("settings.toastMax")} desc={t("settings.toastMax.desc")}>
        <select aria-label={t("settings.toastMax")} value={settings.toastMax} onChange={(e) => update({ toastMax: Number(e.target.value) })}>
          {TOAST_COUNTS.map((n) => (
            <option key={n} value={n}>
              {n}
            </option>
          ))}
        </select>
      </SettingCard>
      <SettingCard icon="undo" title={t("settings.group.reset")} desc={t("settings.reset.desc")}>
        <button type="button" className="danger" onClick={() => (reset(), toasts.show(t("toast.reset"), "info"))}>
          {t("settings.reset")}
        </button>
      </SettingCard>
    </>
  );
}
