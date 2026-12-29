// 字型與字體大小：App.css 用 var(--font)，字級都用 rem（14px 為基準），改 <html> 就會整體套用。
// 範圍與開發者工具的字級比照 DataSplitter。
export const FONT_SIZE = { min: 10, max: 24, default: 14 } as const;
export const DEV_FONT_SIZES = { small: 8, medium: 12, large: 16 } as const;
export type DevFontSize = keyof typeof DEV_FONT_SIZES;

/** 內建字型（main.tsx 載入），也是其他字型缺字時的備援。 */
const BUILT_IN = '"Noto Sans TC Variable", "Noto Sans JP", "Noto Sans KR", system-ui, sans-serif';

export interface FontFamily {
  name: string;
  localName: string | null;
}

/** family 是空字串時使用內建字型。 */
export function applyFont(root: HTMLElement, family: string, size: number): void {
  root.style.setProperty("--font", family ? `"${family.replace(/["\\]/g, "\\$&")}", ${BUILT_IN}` : BUILT_IN);
  root.style.fontSize = `${size}px`;
}
