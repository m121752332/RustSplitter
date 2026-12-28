import { useCallback, useRef, useState } from "react";

export type ToastSeverity = "success" | "info" | "warning";
interface Toast {
  id: number;
  text: string;
  severity: ToastSeverity;
}

/** 右下角堆疊通知，3 秒後自動消失（對應 C# 版 ToastCard）。 */
export function useToasts(durationMs = 3000) {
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
  const host = (
    <div className="toast-host" aria-live="polite">
      {toasts.map((t) => (
        <div key={t.id} className={`toast ${t.severity}`}>
          {t.text}
        </div>
      ))}
    </div>
  );
  return { show, host };
}
