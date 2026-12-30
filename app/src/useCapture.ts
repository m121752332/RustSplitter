import { useCallback, useRef } from "react";
import { useToasts } from "./components/Toasts";
import { screenshots, type Shot } from "./platform";
import { errorText, stampOf } from "./screenshots";
import { useSettings } from "./state";

/** 等畫面重畫完。視窗縮到最小時不會重畫，所以另外設上限。 */
const nextPaint = () =>
  new Promise<void>((done) => {
    setTimeout(done, 200);
    requestAnimationFrame(() => requestAnimationFrame(() => done()));
  });

/** 拍下目前的畫面，用通知顯示結果。拍的瞬間先隱藏通知（App.css 的 [data-capturing]）。 */
export function useCapture(onCaptured: (shot: Shot) => void): () => Promise<void> {
  const { settings, t } = useSettings();
  const toasts = useToasts();
  const busy = useRef(false);

  return useCallback(async () => {
    if (busy.current) return;
    busy.current = true;
    const root = document.documentElement;
    root.dataset.capturing = "";
    let error: unknown;
    let shot: Shot | undefined;
    try {
      await nextPaint();
      shot = await screenshots.capture(settings.screenshotFolder, stampOf(new Date()));
    } catch (e) {
      error = e;
    } finally {
      delete root.dataset.capturing;
      busy.current = false;
    }
    if (shot) {
      onCaptured(shot);
      toasts.show(t("toast.shotSaved", { name: shot.name }));
    } else toasts.show(t("toast.shotFailed", { message: errorText(error) }), "error");
  }, [settings.screenshotFolder, t, toasts, onCaptured]);
}
