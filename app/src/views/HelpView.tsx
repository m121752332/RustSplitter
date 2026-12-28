import { useEffect, useState } from "react";
import { getAppVersion } from "../platform";
import { useSettings } from "../state";

const isMac = typeof navigator !== "undefined" && /Mac/i.test(navigator.platform);

/** 內建說明：內容在語系檔，跟著語言切換，離線也能看。 */
export default function HelpView({ onOpenGitHub }: { onOpenGitHub: () => void }) {
  const { t } = useSettings();
  const [version, setVersion] = useState("");
  useEffect(() => {
    getAppVersion().then(setVersion, () => setVersion("?"));
  }, []);

  const sections = [
    ["help.quick.title", "help.quick.body"],
    ["help.delim.title", "help.delim.body"],
    ["help.sql.title", "help.sql.body"],
  ] as const;
  const mod = isMac ? "⌘" : "Ctrl";

  return (
    <article className="help">
      <h1>{t("help.title")}</h1>
      {sections.map(([title, body]) => (
        <section key={title} className="card">
          <h2>{t(title)}</h2>
          <ul>
            {t(body)
              .split("\n")
              .map((line) => (
                <li key={line}>{line}</li>
              ))}
          </ul>
        </section>
      ))}
      <section className="card">
        <h2>{t("help.keys.title")}</h2>
        <dl className="keys">
          <dt>
            <kbd>F1</kbd>
          </dt>
          <dd>{t("help.keys.f1")}</dd>
          <dt>
            <kbd>{mod}</kbd> + <kbd>,</kbd>
          </dt>
          <dd>{t("help.keys.settings")}</dd>
          <dt>
            <kbd>Esc</kbd>
          </dt>
          <dd>{t("help.keys.tools")}</dd>
        </dl>
      </section>
      <section className="card">
        <h2>{t("help.about.title")}</h2>
        <p>
          {t("app.name")} <code>{version && `v${version}`}</code>
        </p>
        <button type="button" className="link" onClick={onOpenGitHub}>
          {t("settings.github")}
        </button>
      </section>
    </article>
  );
}
