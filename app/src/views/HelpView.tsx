import { useMemo } from "react";
import { helpHtml } from "../help";
import "../help/help.css";
import { useSettings } from "../state";
import { useShortcuts } from "../useShortcuts";

/** 內建說明：內容是隨程式打包的 HTML（src/help/），跟著語言切換。 */
export default function HelpView() {
  const { language } = useSettings().settings;
  const { bindings, mac } = useShortcuts();
  const html = useMemo(() => ({ __html: helpHtml(language, bindings, mac) }), [language, bindings, mac]);
  return <article className="help" dangerouslySetInnerHTML={html} />;
}
