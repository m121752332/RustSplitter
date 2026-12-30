import { useMemo } from "react";
import { useToasts } from "../components/Toasts";
import { helpDocument, helpHtml } from "../help";
import "../help/help.css";
import { openHelpFile } from "../platform";
import { useSettings } from "../state";
import { useShortcuts } from "../useShortcuts";

/** 內建說明：內容是隨程式打包的 HTML（src/help/），跟著語言切換。 */
export default function HelpView() {
  const { settings, t } = useSettings();
  const { language } = settings;
  const { bindings, mac } = useShortcuts();
  const toasts = useToasts();
  const html = useMemo(() => ({ __html: helpHtml(language, bindings, mac) }), [language, bindings, mac]);

  const openInBrowser = () =>
    openHelpFile(helpDocument(language, bindings, mac)).catch((e: unknown) =>
      toasts.show(t("browser.failed", { message: e instanceof Error ? e.message : String(e) }), "error"),
    );

  return (
    <>
      <div className="help-bar">
        <button type="button" onClick={openInBrowser}>
          {t("browser.external")}
        </button>
      </div>
      <article className="help" dangerouslySetInnerHTML={html} />
    </>
  );
}
