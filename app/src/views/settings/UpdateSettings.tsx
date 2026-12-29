import { useEffect, useState } from "react";
import ChangelogDialog from "../../components/ChangelogDialog";
import { Icon } from "../../components/Icons";
import { SettingCard, Switch } from "../../components/SettingCard";
import { getAppVersion } from "../../platform";
import { useSettings } from "../../state";
import { useUpdateCheck, type UpdateCheckProps } from "../../useUpdateCheck";

/** 更新設置：目前版本、檢查更新、改版資訊。 */
export default function UpdateSettings(props: UpdateCheckProps) {
  const { settings, update, t } = useSettings();
  const { check, checking, status, error } = useUpdateCheck(props);
  const [version, setVersion] = useState("");
  const [showChangelog, setShowChangelog] = useState(false);

  useEffect(() => {
    getAppVersion().then(setVersion, () => setVersion("?"));
  }, []);

  return (
    <>
      <SettingCard
        icon="info"
        title={
          <>
            {t("settings.version")} <span className="accent">{version && `v${version}`}</span>
          </>
        }
        desc={t("settings.version.desc")}
      >
        <span className="muted" aria-live="polite">
          {status}
        </span>
        <button type="button" disabled={checking} onClick={check}>
          <Icon name="reload" className="accent" />
          {t("about.check")}
        </button>
      </SettingCard>
      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}
      <SettingCard icon="reload" title={t("settings.checkUpdates")} desc={t("settings.checkUpdates.desc")}>
        <Switch label={t("settings.checkUpdates")} checked={settings.checkUpdatesOnStartup} onChange={(v) => update({ checkUpdatesOnStartup: v })} />
      </SettingCard>
      <SettingCard icon="history" title={t("changelog.title")} desc={t("changelog.desc")}>
        <button type="button" onClick={() => setShowChangelog(true)}>
          {t("changelog.view")}
        </button>
      </SettingCard>
      {showChangelog && <ChangelogDialog onClose={() => setShowChangelog(false)} />}
    </>
  );
}
