import { useEffect, useState, version as reactVersion, type ReactNode } from "react";
import { Icon, type IconName } from "../components/Icons";
import { getAppVersion, getFrameworkVersion, getRustVersion, GITHUB_URL } from "../platform";
import { useSettings } from "../state";
import { useUpdateCheck, type UpdateCheckProps } from "../useUpdateCheck";

export interface AboutViewProps extends UpdateCheckProps {
  onReplayTour: () => void;
  onOpenGitHub: () => void;
}

/** 關於頁：上方主視覺（版本、檢查更新），下方兩張資訊卡，版面參考 DataSplitter。 */
export default function AboutView({ availableVersion, onCheckUpdate, onReplayTour, onOpenGitHub }: AboutViewProps) {
  const { t } = useSettings();
  const [version, setVersion] = useState("");
  const [rustVersion, setRustVersion] = useState("");
  const [tauriVersion, setTauriVersion] = useState("");
  const { check, checking, status, error } = useUpdateCheck({ availableVersion, onCheckUpdate });

  useEffect(() => {
    getAppVersion().then(setVersion, () => setVersion("?"));
    // 讀不到就只顯示名稱。
    getRustVersion().then(setRustVersion, () => {});
    getFrameworkVersion().then(setTauriVersion, () => {});
  }, []);

  const [repoOwner, repoName] = GITHUB_URL.replace("https://", "").split(/\/(?=[^/]+$)/);

  return (
    <div className="about">
      <header className="hero">
        <img src="/logo.png" alt="" />
        <h1>RustSplitter</h1>
        <p>{t("about.tagline")}</p>
        <div className="hero-actions">
          <button type="button" className="pill version" disabled={checking} onClick={check}>
            <Icon name="reload" size={15} />
            <span>{version && `v${version}`}</span>
            <span aria-live="polite">{status ?? t("about.check")}</span>
          </button>
          <button type="button" className="pill" onClick={onReplayTour}>
            <Icon name="compass" size={15} />
            {t("settings.replayTour")}
          </button>
        </div>
        {error && (
          <p role="alert" className="about-error">
            {error}
          </p>
        )}
      </header>
      <div className="about-cards">
        <section className="about-card">
          <h2>
            <Icon name="info" size={20} />
            {t("about.app.title")}
          </h2>
          <Item icon="copyright" title={t("about.copyright")}>
            <p>{t("about.copyright.body")}</p>
          </Item>
          <Item icon="github" title={t("about.github")}>
            <button type="button" className="link" onClick={onOpenGitHub}>
              {repoOwner}/<wbr />
              {repoName}
            </button>
          </Item>
          <Item icon="text" title={t("about.desc")}>
            <p>{t("about.desc.body")}</p>
          </Item>
        </section>
        <section className="about-card tech">
          <h2>
            <Icon name="settings" size={20} />
            {t("about.tech.title")}
          </h2>
          <Item icon="layers" title={t("about.framework")}>
            <p>{t("about.framework.body")}</p>
            <div className="chips">
              <span className="chip rust">{`Rust ${rustVersion}`.trim()}</span>
              <span className="chip tauri">{`Tauri ${tauriVersion}`.trim()}</span>
              <span className="chip react">{`React ${reactVersion}`}</span>
            </div>
          </Item>
          <Item icon="user" title={t("about.developer")}>
            <p>Tiger Tseng</p>
            <small>{t("about.developer.role")}</small>
          </Item>
        </section>
      </div>
    </div>
  );
}

function Item({ icon, title, children }: { icon: IconName; title: string; children: ReactNode }) {
  return (
    <div className="about-item">
      <span className="about-icon">
        <Icon name={icon} size={18} />
      </span>
      <div>
        <h3>{title}</h3>
        {children}
      </div>
    </div>
  );
}
