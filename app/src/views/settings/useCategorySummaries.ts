import { useEffect, useState } from "react";
import { DEV_FONT_SIZES } from "../../font";
import { LANGUAGES, type MessageKey } from "../../i18n";
import { getAppVersion } from "../../platform";
import { useSettings } from "../../state";
import type { SettingsCategory } from "../SettingsView";

/** 分類卡片上的摘要：不用點進去就看得到目前的值。 */
export function useCategorySummaries(availableVersion?: string): Record<SettingsCategory, string> {
  const { settings: s, t } = useSettings();
  const [version, setVersion] = useState("");
  useEffect(() => {
    getAppVersion().then(setVersion, () => setVersion("?"));
  }, []);

  const onOff = (label: MessageKey, on: boolean) => `${t(label)} ${t(on ? "settings.on" : "settings.off")}`;
  const join = (...parts: (string | false | undefined)[]) => parts.filter(Boolean).join(" · ");
  const changedKeys = Object.keys(s.shortcuts).length;

  return {
    general: join(
      onOff("settings.tray", s.trayResident),
      onOff("settings.showSql", s.showSqlPanel),
      `${t("settings.defaultDelimiter")} ${t(`delim.${s.delimiter}`)}`,
      onOff("settings.titleBar", s.compactTitleBar),
      `${t("nav.help")} ${t(`helpViewer.${s.helpViewer}`)}`,
      t(`toast.position.${s.toastPosition}`),
      t("settings.summary.toasts", { count: s.toastMax }),
      // 完整路徑可能很長，只顯示最後一層資料夾名稱。
      `${t("settings.shotFolder")} ${s.screenshotFolder.split(/[\\/]/).filter(Boolean).pop() ?? t("settings.shotFolder.default")}`,
    ),
    ui: join(LANGUAGES.find((l) => l.id === s.language)?.label, t(`theme.${s.theme}`), s.font || t("font.builtIn"), `${s.fontSize} pt`, `${t("settings.density")} ${t(`density.${s.density}`)}`),
    shortcuts: changedKeys ? t("settings.summary.keysChanged", { count: changedKeys }) : t("settings.summary.keysDefault"),
    sql: join(
      s.column.trim(),
      onOff("tool.unquote", s.unquoteNumbers),
      s.itemsPerLine > 0 ? t("settings.summary.perLine", { count: s.itemsPerLine }) : t("settings.summary.noWrap"),
      t("settings.summary.chunk", { count: s.chunkSize }),
    ),
    update: join(
      version && `${t("settings.version")} v${version}`,
      availableVersion && t("about.updateTo", { version: availableVersion }),
      onOff("settings.checkUpdates", s.checkUpdatesOnStartup),
    ),
    dev: join(
      onOff("settings.dev.mode", s.devMode),
      // 浮動子視窗開啟時，位置與文字大小不作用。
      ...(s.devWindow
        ? [t("settings.dev.window")]
        : [t(`settings.dev.position.${s.devPosition}`), `${t(`settings.dev.size.${s.devFontSize}`)} (${DEV_FONT_SIZES[s.devFontSize]} pt)`]),
    ),
  };
}
