import { useEffect, useState } from "react";
import { SettingCard, SettingExpander } from "../../components/SettingCard";
import { DENSITIES, type Density } from "../../density";
import { FONT_SIZE, type FontFamily } from "../../font";
import { LANGUAGES, type Language, type MessageKey } from "../../i18n";
import { listFonts } from "../../platform";
import { useSettings } from "../../state";
import { availableThemes, type ThemeId } from "../../theme";

/** 使用者介面偏好設置：語言、主題、字型、字體大小、版面配置密度。 */
export default function UiSettings() {
  const { settings, update, t, now } = useSettings();
  const [fonts, setFonts] = useState<FontFamily[]>([]);
  useEffect(() => {
    // 讀不到就只有內建字型可選。
    listFonts().then(setFonts, () => {});
  }, []);
  // 清單還沒載入、或字型已移除時，仍要顯示目前選的字型。
  const missing = settings.font !== "" && !fonts.some((f) => f.name === settings.font);
  return (
    <>
      <SettingCard icon="languages" title={t("settings.language")} desc={t("settings.language.desc")}>
        <select aria-label={t("settings.language")} value={settings.language} onChange={(e) => update({ language: e.target.value as Language })}>
          {LANGUAGES.map((l) => (
            <option key={l.id} value={l.id}>
              {l.label}
            </option>
          ))}
        </select>
      </SettingCard>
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
        <select aria-label={t("settings.font")} value={settings.font} onChange={(e) => update({ font: e.target.value })}>
          <option value="">{t("font.builtIn")}</option>
          {missing && <option value={settings.font}>{settings.font}</option>}
          {fonts.map(({ name, localName }) => (
            <option key={name} value={name}>
              {localName ? `${localName} (${name})` : name}
            </option>
          ))}
        </select>
      </SettingCard>
      <SettingExpander open icon="textSize" title={t("settings.fontSize")} desc={t("settings.fontSize.desc")} value={`${settings.fontSize} pt`}>
        <div className="setting nested font-size">
          <span aria-hidden>{FONT_SIZE.min}</span>
          <input
            type="range"
            aria-label={t("settings.fontSize")}
            aria-valuetext={`${settings.fontSize} pt`}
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
      <SettingCard icon="rows" title={t("settings.density")} desc={t("settings.density.desc")}>
        <select aria-label={t("settings.density")} value={settings.density} onChange={(e) => update({ density: e.target.value as Density })}>
          {DENSITIES.map((id) => (
            <option key={id} value={id}>
              {t(`density.${id}`)}
            </option>
          ))}
        </select>
      </SettingCard>
    </>
  );
}
