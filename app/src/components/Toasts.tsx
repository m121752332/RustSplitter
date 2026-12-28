import { createContext, useCallback, useContext, useMemo, useRef, useState, type ReactNode } from "react";

export type ToastSeverity = "success" | "info" | "warning";
interface Toast {
  id: number;
  text: string;
  severity: ToastSeverity;
}

interface Toasts {
  show: (text: string, severity?: ToastSeverity) => void;
}

const ToastContext = createContext<Toasts | null>(null);

/** 右下角堆疊通知，3 秒後自動消失（對應 C# 版 ToastCard）。放在 App 層級，換頁也不會消失。 */
export function ToastProvider({ children, durationMs = 3000 }: { children: ReactNode; durationMs?: number }) {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const next = useRef(1);
  const show = useCallback(
    (text: string, severity: ToastSeverity = "success") => {
      const id = next.current++;
      setToasts((ts) => [...ts.slice(-3), { id, text, severity }]);
      setTimeout(() => setToasts((ts) => ts.filter((t) => t.id !== id)), durationMs);
    },
    [durationMs],
  );
  const value = useMemo(() => ({ show }), [show]);
  return (
    <ToastContext.Provider value={value}>
      {children}
      <div className="toast-host" aria-live="polite">
        {toasts.map((t) => (
          <div key={t.id} className={`toast ${t.severity}`}>
            {t.text}
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

export function useToasts(): Toasts {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error("useToasts 必須在 ToastProvider 裡使用");
  return ctx;
}
