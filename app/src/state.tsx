import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { applyDensity } from "./density";
import { applyFont } from "./font";
import { translate, type MessageKey, type TParams } from "./i18n";
import { defaultSettings, loadSettings, saveSettings, type Settings } from "./settings";
import { applyTheme } from "./theme";

interface SettingsContextValue {
  settings: Settings;
  update: (patch: Partial<Settings>) => void;
  reset: () => void;
  t: (key: MessageKey, params?: TParams) => string;
  now: Date;
}

const SettingsContext = createContext<SettingsContextValue | null>(null);

const prefersDark = () =>
  typeof window.matchMedia === "function" && window.matchMedia("(prefers-color-scheme: dark)").matches;

export function SettingsProvider({ children, now = new Date() }: { children: ReactNode; now?: Date }) {
  const [settings, setSettings] = useState<Settings>(() => loadSettings());

  useEffect(() => saveSettings(settings), [settings]);

  useEffect(() => {
    const root = document.documentElement;
    root.lang = settings.language;
    applyTheme(root, settings.theme, prefersDark(), now);
    if (settings.theme !== "system" || typeof window.matchMedia !== "function") return;
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    const onChange = () => applyTheme(root, settings.theme, mq.matches, now);
    mq.addEventListener?.("change", onChange);
    return () => mq.removeEventListener?.("change", onChange);
  }, [settings.theme, settings.language, now]);

  useEffect(() => applyFont(document.documentElement, settings.font, settings.fontSize), [settings.font, settings.fontSize]);

  useEffect(() => applyDensity(document.documentElement, settings.density), [settings.density]);

  const update = useCallback((patch: Partial<Settings>) => setSettings((s) => ({ ...s, ...patch })), []);
  // 恢復預設時保留「已看過導覽」，避免重設後又跳出導覽。
  const reset = useCallback(() => setSettings((s) => ({ ...defaultSettings, tourDone: s.tourDone })), []);
  const t = useCallback(
    (key: MessageKey, params?: TParams) => translate(settings.language, key, params),
    [settings.language],
  );

  const value = useMemo(() => ({ settings, update, reset, t, now }), [settings, update, reset, t, now]);
  return <SettingsContext.Provider value={value}>{children}</SettingsContext.Provider>;
}

export function useSettings(): SettingsContextValue {
  const ctx = useContext(SettingsContext);
  if (!ctx) throw new Error("useSettings 必須在 SettingsProvider 裡使用");
  return ctx;
}
