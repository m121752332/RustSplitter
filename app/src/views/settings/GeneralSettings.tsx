import { useEffect, useState } from "react";
import { JOIN_KINDS, type JoinKind } from "../../api";
import { SettingCard, Switch } from "../../components/SettingCard";
import { useToasts } from "../../components/Toasts";
import { screenshots } from "../../platform";
import { errorText } from "../../screenshots";
import { HELP_VIEWERS, TOAST_MAX, TOAST_POSITIONS, type HelpViewer, type ToastPosition } from "../../settings";
import { useSettings } from "../../state";
import { useShortcuts } from "../../useShortcuts";

const TOAST_COUNTS = Array.from({ length: TOAST_MAX.max - TOAST_MAX.min + 1 }, (_, i) => TOAST_MAX.min + i);

/** 一般設置：工作列常駐、SQL 區塊、預設分隔符號、標題列、說明開啟方式、通知、恢復預設。 */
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
      <SettingCard icon="sliders" title={t("settings.defaultDelimiter")} desc={t("settings.defaultDelimiter.desc")}>
        <select aria-label={t("settings.defaultDelimiter")} value={settings.delimiter} onChange={(e) => update({ delimiter: e.target.value as JoinKind })}>
          {JOIN_KINDS.map((k) => (
            <option key={k} value={k}>
              {t(`delim.${k}`)}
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
      <ScreenshotFolder />
      <SettingCard icon="undo" title={t("settings.group.reset")} desc={t("settings.reset.desc")}>
        <button type="button" className="danger" onClick={() => (reset(), toasts.show(t("toast.reset"), "info"))}>
          {t("settings.reset")}
        </button>
      </SettingCard>
    </>
  );
}

function ScreenshotFolder() {
  const { settings, update, t } = useSettings();
  const { keyText } = useShortcuts();
  const toasts = useToasts();
  const custom = settings.screenshotFolder;
  const [folder, setFolder] = useState(custom);

  useEffect(() => {
    let alive = true;
    screenshots.folder(custom).then(
      (f) => alive && setFolder(f),
      () => alive && setFolder(custom),
    );
    return () => {
      alive = false;
    };
  }, [custom]);

  function save(screenshotFolder: string) {
    update({ screenshotFolder });
    toasts.show(t("toast.shotFolderChanged"));
  }

  async function change() {
    try {
      const picked = await screenshots.pickFolder(custom, t("settings.shotFolder.pick"));
      if (picked) save(picked);
    } catch (e) {
      toasts.show(t("shot.openFailed", { message: errorText(e) }), "error");
    }
  }

  const shown = custom ? folder : `${folder} (${t("settings.shotFolder.default")})`;
  return (
    <SettingCard icon="folder" title={t("settings.shotFolder")} desc={t("settings.shotFolder.desc", { key: keyText("capture"), folder: shown })}>
      <button type="button" onClick={change}>
        {t("settings.shotFolder.change")}
      </button>
      <button type="button" disabled={!custom} onClick={() => save("")}>
        {t("settings.shotFolder.reset")}
      </button>
    </SettingCard>
  );
}
