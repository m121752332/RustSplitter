import { useCallback, useEffect, useMemo, useRef } from "react";
import { comboOf, formatCombo, isMac, resolveShortcuts, type Bindings, type ShortcutId } from "./shortcuts";
import { useSettings } from "./state";

/** 目前平台上生效的快捷鍵。 */
export function useShortcuts() {
  const { settings, t } = useSettings();
  const mac = isMac();
  const bindings = useMemo(() => resolveShortcuts(settings.shortcuts, mac), [settings.shortcuts, mac]);
  /** 第一組組合鍵的文字；沒有設定時是「無」。 */
  const keyText = useCallback(
    (id: ShortcutId) => (bindings[id][0] ? formatCombo(bindings[id][0], mac) : t("shortcut.none")),
    [bindings, mac, t],
  );
  /** 按鈕的提示文字，例如「資料貼上 (Alt+P)」。 */
  const withKey = useCallback(
    (label: string, id: ShortcutId) => (bindings[id].length > 0 ? `${label} (${keyText(id)})` : label),
    [bindings, keyText],
  );
  return { mac, bindings, keyText, withKey };
}

export type ShortcutHandlers = Partial<Record<ShortcutId, () => void>>;

const TEXT_FIELD = "textarea:not([readonly]), input:not([readonly], [type=checkbox], [type=range])";

/** 執行符合按鍵的動作。 */
export function runShortcut(e: KeyboardEvent, bindings: Bindings, handlers: ShortcutHandlers): void {
  // AltGr 在 Windows 會同時送出 Ctrl 與 Alt，那是在打字。
  if (e.defaultPrevented || e.isComposing || (!isMac() && e.getModifierState("AltGraph"))) return;
  const combo = comboOf(e);
  if (!combo) return;
  // Windows 的 WebView 用 Ctrl+Shift+V 貼上純文字；正在輸入時留給輸入框，免得整張資料表被換掉。
  if (combo === "Ctrl+Shift+V" && !isMac() && e.target instanceof Element && e.target.matches(TEXT_FIELD)) return;
  const id = (Object.keys(handlers) as ShortcutId[]).find((k) => bindings[k].includes(combo));
  if (!id) return;
  e.preventDefault();
  if (!e.repeat) handlers[id]!();
}

/** 在整個視窗監聽快捷鍵。 */
export function useShortcutHandlers(handlers: ShortcutHandlers, enabled = true): void {
  const { bindings } = useShortcuts();
  const latest = useRef({ bindings, handlers });
  useEffect(() => {
    latest.current = { bindings, handlers };
  });
  useEffect(() => {
    if (!enabled) return;
    const onKey = (e: KeyboardEvent) => runShortcut(e, latest.current.bindings, latest.current.handlers);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [enabled]);
}
