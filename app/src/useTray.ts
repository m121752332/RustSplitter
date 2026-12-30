import { useEffect, useRef } from "react";
import { useToasts } from "./components/Toasts";
import { getAppVersion, tray } from "./platform";
import { useSettings } from "./state";

/** 工作列常駐：依設定顯示圖示與目前語言的右鍵選單，並處理選單的「檢查更新」。 */
export function useTray(onCheckUpdate: () => Promise<"none" | "found">) {
  const { settings, t } = useSettings();
  const toasts = useToasts();
  const enabled = settings.trayResident;

  useEffect(() => {
    let alive = true;
    async function apply() {
      if (!enabled) return tray.set(null);
      const version = await getAppVersion();
      // 等版本的期間設定又變了，由後一次處理。
      if (!alive) return;
      await tray.set({
        show: t("tray.show"),
        version: t("tray.version", { version }),
        checkUpdate: t("about.check"),
        restart: t("tray.restart"),
        quit: t("tray.quit"),
        tooltip: `RustSplitter v${version}`,
      });
    }
    apply().catch(() => alive && toasts.show(t("tray.failed"), "error"));
    return () => {
      alive = false;
    };
    // toasts 每次顯示通知都會變，不能當成重新套用的條件。
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled, t]);

  const check = useRef<() => void>(() => {});
  check.current = async () => {
    toasts.show(t("update.checking"), "info");
    try {
      // 有新版時由更新畫面接手。
      if ((await onCheckUpdate()) === "none") toasts.show(t("update.upToDate"), "success");
    } catch (e) {
      toasts.show(t("update.failed", { message: e instanceof Error ? e.message : String(e) }), "error");
    }
  };
  useEffect(() => {
    const stop = tray.onCheckUpdate(() => check.current());
    return () => void stop.then((unlisten) => unlisten());
  }, []);
}
