import { useEffect, useLayoutEffect, useRef, useState } from "react";
import type { MessageKey } from "../i18n";
import { useSettings } from "../state";
import { holeOf, placeCard, TOUR_STEPS, type Rect } from "../tour";
import { useModalKeys } from "../useModalKeys";
import { useShortcuts } from "../useShortcuts";

interface Layout {
  hole: Rect | null;
  card: { left: number; top: number };
  /** 精簡標題列的高度；遮罩從它下面開始，說明卡才不會被蓋住。 */
  offset: number;
}

/** 操作導覽：遮住整個視窗，挖空目前步驟的目標，旁邊放說明卡。 */
export default function Tour({ onClose }: { onClose: () => void }) {
  const { t } = useSettings();
  const { keyText, mac } = useShortcuts();
  const [step, setStep] = useState(0);
  const [layout, setLayout] = useState<Layout | null>(null);
  const cardRef = useRef<HTMLDivElement>(null);
  const nextRef = useRef<HTMLButtonElement>(null);
  const { id, targets } = TOUR_STEPS[step];
  const last = step === TOUR_STEPS.length - 1;

  const next = () => (last ? onClose() : setStep(step + 1));
  const prev = () => setStep(Math.max(0, step - 1));

  useModalKeys(cardRef, (e) => {
    if (e.ctrlKey || e.altKey || e.metaKey || e.isComposing) return false;
    switch (e.key) {
      case "Escape":
        onClose();
        return true;
      case "ArrowLeft":
        prev();
        return true;
      case "ArrowRight":
        if (!e.repeat) next();
        return true;
      case "Enter":
      case " ":
        // 焦點在按鈕上就讓按鈕自己處理，才能用鍵盤按「略過」和「上一步」；按住不放不連續觸發。
        if (e.target instanceof HTMLElement && cardRef.current?.contains(e.target) && e.target.matches("button")) return e.repeat;
        if (!e.repeat) next();
        return true;
      default:
        return false;
    }
  });

  // 換步驟、目標或視窗大小改變時重新量位置。
  useLayoutEffect(() => {
    const elements = targets.map((name) => document.querySelector(`[data-tour="${name}"]`)).filter((el) => el !== null);
    const place = () => {
      const card = cardRef.current;
      if (!card) return;
      const offset = document.querySelector(".titlebar")?.getBoundingClientRect().height ?? 0;
      const area = { width: window.innerWidth, height: window.innerHeight - offset };
      const rects = elements.map((el) => el.getBoundingClientRect()).map((r) => ({ left: r.left, top: r.top - offset, width: r.width, height: r.height }));
      const hole = holeOf(rects, area);
      setLayout({ offset, hole, card: placeCard(hole, { width: card.offsetWidth, height: card.offsetHeight }, area) });
    };
    place();
    const observer = new ResizeObserver(place);
    for (const el of [...elements, cardRef.current!]) observer.observe(el);
    window.addEventListener("resize", place);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", place);
    };
  }, [targets]);

  useEffect(() => nextRef.current?.focus({ preventScroll: true }), [step]);

  const hole = layout?.hole ?? { left: window.innerWidth / 2, top: window.innerHeight / 2, width: 0, height: 0 };
  // 說明裡提到的按鈕與按鍵，一律帶入目前的介面文字和快捷鍵。
  const names = {
    tools: t("nav.tools"),
    settings: t("nav.settings"),
    help: t("nav.help"),
    about: t("nav.about"),
    paste: t("tool.paste"),
    append: t("tool.append"),
    rowNo: t("tool.rowNo"),
    content: t("tool.content"),
    guide: t("tool.guide"),
    copyKey: mac ? "⌘C" : "Ctrl+C",
    helpKey: keyText("help"),
  };

  return (
    <div className="tour-backdrop" style={{ top: layout?.offset }}>
      <div className={`tour-ring ${layout?.hole ? "" : "none"}`} style={{ ...hole }} />
      <div
        ref={cardRef}
        role="dialog"
        aria-modal="true"
        aria-label={t("tour.title")}
        aria-describedby="tour-body"
        className="tour card"
        style={layout?.card}
      >
        <small className="muted">{t("tour.step", { n: step + 1, total: TOUR_STEPS.length })}</small>
        <progress max={TOUR_STEPS.length} value={step + 1} aria-hidden />
        <h2>{t(`tour.${id}.title` as MessageKey, names)}</h2>
        <p id="tour-body">{t(`tour.${id}.body` as MessageKey, names)}</p>
        <div className="actions">
          {!last && (
            <button type="button" className="link" onClick={onClose}>
              {t("tour.skip")}
            </button>
          )}
          <span className="spacer" />
          {step > 0 && (
            <button type="button" title={`${t("tour.prev")} (←)`} onClick={prev}>
              {t("tour.prev")}
            </button>
          )}
          <button type="button" ref={nextRef} className="primary" title={`${t(last ? "tour.done" : "tour.next")} (Space)`} onClick={next}>
            {t(last ? "tour.done" : "tour.next")}
          </button>
        </div>
      </div>
    </div>
  );
}
