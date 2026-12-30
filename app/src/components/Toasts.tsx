import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useSettings } from "../state";
import { Icon, type IconName } from "./Icons";

const ICONS = { success: "checkCircle", info: "info", warning: "warning", error: "errorCircle" } as const satisfies Record<string, IconName>;
export type ToastSeverity = keyof typeof ICONS;

/** 淡出動畫的時間，和 App.css 的 .toast.closing 一致。 */
const CLOSE_MS = 200;

interface Toast {
  id: number;
  text: string;
  severity: ToastSeverity;
  /** 相同訊息再出現一次就加 1，讓卡片重新計時。 */
  repeat: number;
  closing?: boolean;
}

interface Toasts {
  show: (text: string, severity?: ToastSeverity) => void;
}

const ToastContext = createContext<(Toasts & { toasts: Toast[]; close: (id: number) => void; durationMs: number }) | null>(null);

/** 通知的狀態，放在 App 層級，換頁也不會消失。畫面由 ToastHost 顯示。 */
export function ToastProvider({ children, durationMs = 3000 }: { children: ReactNode; durationMs?: number }) {
  const { toastMax } = useSettings().settings;
  const [toasts, setToasts] = useState<Toast[]>([]);
  const next = useRef(1);

  const close = useCallback((id: number) => {
    setToasts((ts) => ts.map((t) => (t.id === id ? { ...t, closing: true } : t)));
    setTimeout(() => setToasts((ts) => ts.filter((t) => t.id !== id)), CLOSE_MS);
  }, []);

  const show = useCallback((text: string, severity: ToastSeverity = "success") => {
    const id = next.current++;
    setToasts((ts) => {
      const same = ts.find((t) => !t.closing && t.text === text && t.severity === severity);
      if (same) return ts.map((t) => (t === same ? { ...t, repeat: t.repeat + 1 } : t));
      return [...ts, { id, text, severity, repeat: 0 }];
    });
  }, []);

  // 超過上限時最舊的先關閉；在設定頁調低數量也會立即套用。
  useEffect(() => {
    const open = toasts.filter((t) => !t.closing);
    for (const t of open.slice(0, Math.max(0, open.length - toastMax))) close(t.id);
  }, [toasts, toastMax, close]);

  const value = useMemo(() => ({ show, toasts, close, durationMs }), [show, toasts, close, durationMs]);
  return <ToastContext.Provider value={value}>{children}</ToastContext.Provider>;
}

function useToastContext() {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error("useToasts 必須在 ToastProvider 裡使用");
  return ctx;
}

export function useToasts(): Toasts {
  const { show } = useToastContext();
  return useMemo(() => ({ show }), [show]);
}

/**
 * 通知的容器。一般放在外框，依設定的角落堆疊；
 * inline 放在工具列的空位，只顯示最新一則：GitHub 頁的網頁是疊在上面的子 WebView，會蓋住角落的通知。
 */
export function ToastHost({ inline = false }: { inline?: boolean }) {
  const { toastPosition } = useSettings().settings;
  const { toasts } = useToastContext();
  const host = useRef<HTMLDivElement>(null);
  const fromTop = !inline && toastPosition === "topRight";

  // 從右上出現時讓開工具頁的按鈕；按鈕會隨寬度與字級換行，所以要量。其他頁的按鈕是隱藏的，量到 0。
  useLayoutEffect(() => {
    const el = host.current;
    if (!el) return;
    const bar = fromTop ? document.querySelector(".actions-bar")?.getBoundingClientRect() : undefined;
    // 量到的是視窗座標，容器則從內容區上緣算起，差一個標題列的高度。
    const top = document.querySelector(".content")?.getBoundingClientRect().top ?? 0;
    el.style.marginTop = bar && bar.height > 0 ? `${Math.min(bar.bottom + 8, window.innerHeight * 0.4) - top}px` : "";
  }, [fromTop, toasts]);

  return (
    <div ref={host} className={`toast-host ${inline ? "inline" : toastPosition}`} aria-live="polite">
      {toasts.map((t) => (
        <ToastCard key={t.id} toast={t} />
      ))}
    </div>
  );
}

function ToastCard({ toast: { id, text, severity, repeat, closing } }: { toast: Toast }) {
  const { t } = useSettings();
  const { close, durationMs } = useToastContext();
  const [paused, setPaused] = useState(false);
  const card = useRef<HTMLDivElement>(null);

  // 卡片讓滑鼠穿透，才不會擋住底下的按鈕，所以收不到 mouseenter，改看游標座標。
  useEffect(() => {
    const onMove = (e: PointerEvent) => {
      const r = card.current?.getBoundingClientRect();
      setPaused(!!r && e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom);
    };
    const onLeave = () => setPaused(false);
    window.addEventListener("pointermove", onMove);
    document.documentElement.addEventListener("pointerleave", onLeave);
    return () => {
      window.removeEventListener("pointermove", onMove);
      document.documentElement.removeEventListener("pointerleave", onLeave);
    };
  }, []);

  // 滑鼠停在卡片上時暫停，移開後重新計時。
  useEffect(() => {
    if (paused || closing) return;
    const timer = setTimeout(() => close(id), durationMs);
    return () => clearTimeout(timer);
  }, [paused, closing, repeat, id, close, durationMs]);

  return (
    <div ref={card} className={`toast ${severity} ${closing ? "closing" : ""}`}>
      <Icon name={ICONS[severity]} size={18} className="toast-icon" />
      <span className="toast-text">{text}</span>
      <button type="button" className="icon-btn ghost" aria-label={t("toast.close")} title={t("toast.close")} onClick={() => close(id)}>
        <Icon name="x" size={14} />
      </button>
    </div>
  );
}
