// 主題：CSS 變數定義在 themes.css，以 <html data-theme="..."> 切換。
export const ALL_THEMES = ["system", "dark", "light", "tiffany", "rainbow", "christmas"] as const;
export type ThemeId = (typeof ALL_THEMES)[number];
export type ResolvedTheme = Exclude<ThemeId, "system">;

const DARK_THEMES: ResolvedTheme[] = ["dark"];

const isDecember = (d: Date) => d.getMonth() === 11;

/** 設定頁可選的主題；紅白聖誕只在 12 月出現（與 DataSplitter 相同）。 */
export function availableThemes(now = new Date()): ThemeId[] {
  return ALL_THEMES.filter((t) => t !== "christmas" || isDecember(now));
}

export function resolveTheme(id: ThemeId, prefersDark: boolean, now = new Date()): ResolvedTheme {
  if (id === "system" || (id === "christmas" && !isDecember(now))) return prefersDark ? "dark" : "light";
  return id;
}

export function applyTheme(root: HTMLElement, id: ThemeId, prefersDark: boolean, now = new Date()): ResolvedTheme {
  const theme = resolveTheme(id, prefersDark, now);
  root.dataset.theme = theme;
  root.style.colorScheme = DARK_THEMES.includes(theme) ? "dark" : "light";
  return theme;
}
