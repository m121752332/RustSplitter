import { useEffect, useRef, useState } from "react";
import { Icon, type IconName } from "../components/Icons";
import { browser, GITHUB_URL, openExternal, type BrowserAction, type BrowserBounds } from "../platform";
import { useSettings } from "../state";

const boundsOf = (el: HTMLElement): BrowserBounds => {
  const { x, y, width, height } = el.getBoundingClientRect();
  return { x, y, width, height };
};

const NAV: { action: BrowserAction; icon: IconName }[] = [
  { action: "back", icon: "arrowLeft" },
  { action: "forward", icon: "arrowRight" },
  { action: "home", icon: "home" },
  { action: "reload", icon: "reload" },
];

/**
 * 內建瀏覽器（版面參考 UniGetUI）：這裡只畫工具列和空白框，
 * 網頁是 Rust 端疊在框上的子 WebView，所以框的位置改變時要通知它。
 */
export default function GitHubView() {
  const { t } = useSettings();
  const host = useRef<HTMLDivElement>(null);
  const [loading, setLoading] = useState(true);
  const [unavailable, setUnavailable] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    const el = host.current;
    if (!el) return;
    let alive = true;
    const unlisten = browser.onLoading((v) => alive && setLoading(v));
    browser.open(boundsOf(el)).catch(() => {
      if (!alive) return;
      setUnavailable(true);
      setLoading(false);
    });
    const observer = new ResizeObserver(() => {
      browser.setBounds(boundsOf(el)).catch(() => {});
    });
    observer.observe(el);
    return () => {
      alive = false;
      observer.disconnect();
      unlisten.then((off) => off(), () => {});
      browser.close().catch(() => {});
    };
  }, []);

  const report = (e: unknown) => setError(t("browser.failed", { message: e instanceof Error ? e.message : String(e) }));

  async function openInSystemBrowser() {
    setError("");
    try {
      await openExternal(unavailable ? GITHUB_URL : await browser.currentUrl());
    } catch (e) {
      report(e);
    }
  }

  function navigate(action: BrowserAction) {
    setError("");
    browser.act(action).catch(report);
  }

  return (
    <section className="browser" aria-label={t("nav.github")}>
      <div className="browser-bar">
        {!unavailable && (
          <div className="browser-nav">
            {NAV.map(({ action, icon }) => (
              <button
                key={action}
                type="button"
                aria-label={t(`browser.${action}`)}
                title={t(`browser.${action}`)}
                onClick={() => navigate(action)}
              >
                <Icon name={icon} />
              </button>
            ))}
          </div>
        )}
        <span className="spacer" />
        {!unavailable && (
          <button type="button" onClick={openInSystemBrowser}>
            {t("browser.external")}
          </button>
        )}
      </div>
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      <div className={`browser-progress ${loading ? "on" : ""}`} aria-hidden />
      <div ref={host} className="browser-host">
        {unavailable && (
          <div className="browser-fallback">
            <p>{t("browser.unavailable")}</p>
            <button type="button" className="primary" onClick={openInSystemBrowser}>
              {t("browser.external")}
            </button>
          </div>
        )}
      </div>
    </section>
  );
}
