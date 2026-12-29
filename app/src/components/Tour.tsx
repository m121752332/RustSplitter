import { useLayoutEffect, useState } from "react";
import type { MessageKey } from "../i18n";
import { useSettings } from "../state";
import { useShortcuts } from "../useShortcuts";

/** 每一步對應畫面上一個 data-tour 目標。 */
export const TOUR_STEPS = ["paste", "joined", "sql", "toolbar"] as const;

export default function Tour({ onClose }: { onClose: () => void }) {
  const { t } = useSettings();
  const { keyText } = useShortcuts();
  const [step, setStep] = useState(0);
  const [rect, setRect] = useState<DOMRect | null>(null);
  const id = TOUR_STEPS[step];
  const last = step === TOUR_STEPS.length - 1;

  useLayoutEffect(() => {
    const el = document.querySelector<HTMLElement>(`[data-tour="${id}"]`);
    el?.setAttribute("data-tour-active", "true");
    setRect(el?.getBoundingClientRect() ?? null);
    return () => el?.removeAttribute("data-tour-active");
  }, [id]);

  // 說明卡放在目標旁邊；目標在左半邊就放右側，反之放左側。
  const style: React.CSSProperties = {};
  if (rect && rect.width > 0) {
    const onLeft = rect.left + rect.width / 2 < window.innerWidth / 2;
    style.top = Math.max(16, Math.min(rect.top + 24, window.innerHeight - 220));
    if (onLeft) style.left = Math.min(rect.right + 16, window.innerWidth - 336);
    else style.right = Math.min(window.innerWidth - rect.left + 16, window.innerWidth - 336);
  }

  return (
    <div className="tour-backdrop">
      <div role="dialog" aria-modal="true" aria-label={t("tour.title")} className="tour card" style={style}>
        <small className="muted">{t("tour.step", { n: step + 1, total: TOUR_STEPS.length })}</small>
        <h2>{t(`tour.${id}.title` as MessageKey)}</h2>
        <p>{t(`tour.${id}.body` as MessageKey, { key: keyText("help") })}</p>
        <div className="actions">
          <button type="button" className="link" onClick={onClose}>
            {t("tour.skip")}
          </button>
          <span className="spacer" />
          {step > 0 && (
            <button type="button" onClick={() => setStep(step - 1)}>
              {t("tour.prev")}
            </button>
          )}
          {last ? (
            <button type="button" className="primary" onClick={onClose}>
              {t("tour.done")}
            </button>
          ) : (
            <button type="button" className="primary" onClick={() => setStep(step + 1)}>
              {t("tour.next")}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
