import { SettingCard, SettingExpander, Switch } from "../../components/SettingCard";
import { DEV_FONT_SIZES, type DevFontSize } from "../../font";
import type { MessageKey } from "../../i18n";
import { useSettings } from "../../state";
import { useShortcuts } from "../../useShortcuts";

/** 開發者設置：開發者模式與開發者工具文字大小。 */
export default function DevSettings() {
  const { settings, update, t } = useSettings();
  const key = useShortcuts().keyText("devtools");
  const state = t(settings.devMode ? "settings.on" : "settings.off");
  return (
    <SettingExpander open icon="code" title={t("settings.dev.options")} desc={t("settings.dev.options.desc", { key })} value={`${t("settings.dev.mode")} ${state}`}>
      <SettingCard nested icon="code" title={t("settings.dev.mode")} desc={t("settings.dev.mode.desc", { key })}>
        <Switch label={t("settings.dev.mode")} checked={settings.devMode} onChange={(v) => update({ devMode: v })} />
        <strong aria-hidden>{state}</strong>
      </SettingCard>
      <SettingCard nested icon="textSize" title={t("settings.dev.fontSize")} desc={t("settings.dev.fontSize.desc")}>
        <select
          aria-label={t("settings.dev.fontSize")}
          disabled={!settings.devMode}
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
