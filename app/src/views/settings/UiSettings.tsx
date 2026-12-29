import { SettingCard, SettingExpander } from "../../components/SettingCard";
import { FONT_SIZE, FONTS, type FontId } from "../../font";
import type { MessageKey } from "../../i18n";
import { useSettings } from "../../state";
import { availableThemes, type ThemeId } from "../../theme";

/** 使用者介面偏好設置：主題、字型、字體大小。 */
export default function UiSettings() {
  const { settings, update, t, now } = useSettings();
  return (
    <>
      <SettingCard icon="palette" title={t("settings.theme")} desc={t("settings.theme.desc")}>
        <select aria-label={t("settings.theme")} value={settings.theme} onChange={(e) => update({ theme: e.target.value as ThemeId })}>
          {availableThemes(now).map((id) => (
            <option key={id} value={id}>
              {t(`theme.${id}` as MessageKey)}
            </option>
          ))}
        </select>
      </SettingCard>
      <SettingCard icon="font" title={t("settings.font")} desc={t("settings.font.desc")}>
        <select aria-label={t("settings.font")} value={settings.font} onChange={(e) => update({ font: e.target.value as FontId })}>
          {FONTS.map((id) => (
            <option key={id} value={id}>
              {t(`font.${id}` as MessageKey)}
            </option>
          ))}
        </select>
      </SettingCard>
      <SettingExpander icon="textSize" title={t("settings.fontSize")} desc={t("settings.fontSize.desc")} value={`${settings.fontSize} px`}>
        <div className="setting nested font-size">
          <span aria-hidden>{FONT_SIZE.min}</span>
          <input
            type="range"
            aria-label={t("settings.fontSize")}
            aria-valuetext={`${settings.fontSize} px`}
            min={FONT_SIZE.min}
            max={FONT_SIZE.max}
            value={settings.fontSize}
            onChange={(e) => update({ fontSize: Number(e.target.value) })}
          />
          <span aria-hidden>{FONT_SIZE.max}</span>
          <button type="button" disabled={settings.fontSize === FONT_SIZE.default} onClick={() => update({ fontSize: FONT_SIZE.default })}>
            {t("settings.fontSize.reset", { size: FONT_SIZE.default })}
          </button>
        </div>
      </SettingExpander>
    </>
  );
}
