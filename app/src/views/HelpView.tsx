import { useMemo } from "react";
import { helpHtml } from "../help";
import "../help/help.css";
import { useSettings } from "../state";

/** 內建說明：內容是隨程式打包的 HTML（src/help/），跟著語言切換。 */
export default function HelpView() {
  const { language } = useSettings().settings;
  const html = useMemo(() => ({ __html: helpHtml(language) }), [language]);
  return <article className="help" dangerouslySetInnerHTML={html} />;
}
