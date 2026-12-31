import { SettingCard, SettingExpander, Switch } from "../../components/SettingCard";
import { DEV_FONT_SIZES, type DevFontSize } from "../../font";
import type { MessageKey } from "../../i18n";
import { DEV_POSITIONS, type DevPosition } from "../../settings";
import { useSettings } from "../../state";
import { useShortcuts } from "../../useShortcuts";

/** 開發者設置：開發者模式、浮動子視窗、開發者工具的顯示位置與文字大小。 */
export default function DevSettings() {
  const { settings, update, t } = useSettings();
  const key = useShortcuts().keyText("devtools");
  /** 顯示位置與文字大小只影響主視窗裡的面板。 */
  const panel = settings.devMode && !settings.devWindow;
  const state = t(settings.devMode ? "settings.on" : "settings.off");
  return (
    <SettingExpander open icon="code" title={t("settings.dev.options")} desc={t("settings.dev.options.desc", { key })} value={`${t("settings.dev.mode")} ${state}`}>
      <SettingCard nested icon="code" title={t("settings.dev.mode")} desc={t("settings.dev.mode.desc", { key })}>
        <Switch label={t("settings.dev.mode")} checked={settings.devMode} onChange={(v) => update({ devMode: v })} />
        <strong aria-hidden>{state}</strong>
      </SettingCard>
      <SettingCard nested icon="window" title={t("settings.dev.window")} desc={t("settings.dev.window.desc", { key })}>
        <Switch label={t("settings.dev.window")} disabled={!settings.devMode} checked={settings.devWindow} onChange={(v) => update({ devWindow: v })} />
      </SettingCard>
      <SettingCard nested icon="panelRight" title={t("settings.dev.position")} desc={t("settings.dev.position.desc")}>
        <select
          aria-label={t("settings.dev.position")}
          disabled={!panel}
          value={settings.devPosition}
          onChange={(e) => update({ devPosition: e.target.value as DevPosition })}
        >
          {DEV_POSITIONS.map((p) => (
            <option key={p} value={p}>
              {t(`settings.dev.position.${p}`)}
            </option>
          ))}
        </select>
      </SettingCard>
      <SettingCard nested icon="textSize" title={t("settings.dev.fontSize")} desc={t("settings.dev.fontSize.desc")}>
        <select
          aria-label={t("settings.dev.fontSize")}
          disabled={!panel}
          value={settings.devFontSize}
          onChange={(e) => update({ devFontSize: e.target.value as DevFontSize })}
        >
          {(Object.keys(DEV_FONT_SIZES) as DevFontSize[]).map((size) => (
            <option key={size} value={size}>
              {t(`settings.dev.size.${size}` as MessageKey)} ({DEV_FONT_SIZES[size]} pt)
            </option>
          ))}
        </select>
      </SettingCard>
    </SettingExpander>
  );
}
