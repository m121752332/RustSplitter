import { useEffect, useRef, useState } from "react";
import { Icon, type IconName } from "../components/Icons";
import { ToastHost } from "../components/Toasts";
import { browser, GITHUB_URL, openExternal, type BrowserAction, type BrowserBounds } from "../platform";
import { useSettings } from "../state";
import { useShortcuts } from "../useShortcuts";

/** 換算成實體像素；先算兩側邊緣再相減，右緣和下緣才不會因為四捨五入差 1px。 */
const boundsOf = (el: HTMLElement): BrowserBounds => {
  const rect = el.getBoundingClientRect();
  const px = (v: number) => Math.round(v * window.devicePixelRatio);
  const x = px(rect.left);
  const y = px(rect.top);
  return { x, y, width: Math.max(0, px(rect.right) - x), height: Math.max(0, px(rect.bottom) - y) };
};

/**
 * 框的大小改變時通知。優先觀察實體像素：縮放比例改變時（換螢幕、改 Windows 文字大小）CSS 尺寸可能不變。
 * WebKit（macOS、Linux）不支援，但它的子視窗會自己跟著縮放，觀察 CSS 尺寸就夠。
 */
function observeSize(el: HTMLElement, callback: () => void): ResizeObserver {
  const observer = new ResizeObserver(callback);
  try {
    observer.observe(el, { box: "device-pixel-content-box" });
  } catch {
    observer.observe(el);
  }
  return observer;
}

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
export default function GitHubView({ onCapture }: { onCapture: () => void }) {
  const { t } = useSettings();
  const { withKey } = useShortcuts();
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
    const observer = observeSize(el, () => {
      browser.setBounds(boundsOf(el)).catch(() => {});
    });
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
        <ToastHost inline />
        {/* 網頁有焦點時收不到快捷鍵，所以這裡也放一個按鈕。 */}
        <button type="button" className="icon-btn browser-capture" aria-label={t("shot.capture")} title={withKey(t("shot.capture"), "capture")} onClick={onCapture}>
          <Icon name="camera" />
        </button>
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
