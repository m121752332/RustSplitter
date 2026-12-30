import { useEffect, useRef, type RefObject } from "react";

/**
 * 導覽、更新視窗開著時接管鍵盤：按鍵不會傳到底下的快捷鍵，Tab 只在視窗內移動。
 * onKey 回傳 true 表示已處理，不再執行按鍵的預設動作。
 */
export function useModalKeys(ref: RefObject<HTMLElement | null>, onKey: (e: KeyboardEvent) => boolean): void {
  const latest = useRef(onKey);
  useEffect(() => {
    latest.current = onKey;
  });
  useEffect(() => {
    const previous = document.activeElement;
    const listener = (e: KeyboardEvent) => {
      e.stopPropagation();
      if (latest.current(e)) e.preventDefault();
      else if (e.key === "Tab") trapTab(e, ref.current);
    };
    // 捕獲階段的 window 最先收到，比 React 和快捷鍵都早。
    window.addEventListener("keydown", listener, true);
    return () => {
      window.removeEventListener("keydown", listener, true);
      if (previous instanceof HTMLElement && previous.isConnected) previous.focus({ preventScroll: true });
    };
  }, [ref]);
}

function trapTab(e: KeyboardEvent, root: HTMLElement | null): void {
  const buttons = [...(root?.querySelectorAll<HTMLElement>("button:not(:disabled)") ?? [])];
  if (buttons.length === 0) return e.preventDefault();
  const index = buttons.indexOf(document.activeElement as HTMLElement);
  const next = e.shiftKey ? (index <= 0 ? buttons.length - 1 : index - 1) : (index + 1) % buttons.length;
  e.preventDefault();
  buttons[next].focus();
}
