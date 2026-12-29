// 字型與字體大小：字型堆疊定義在 fonts.css，以 <html data-font="..."> 切換。
// App.css 的字級都用 rem（14px 為基準），改 <html> 的 font-size 就會整體縮放。
export const FONTS = ["noto", "jhenghei", "system", "mono"] as const;
export type FontId = (typeof FONTS)[number];

export const FONT_SIZE = { min: 12, max: 20, default: 14 } as const;
export const DEV_FONT_SIZES = [10, 12, 14, 16] as const;

export function applyFont(root: HTMLElement, font: FontId, size: number): void {
  root.dataset.font = font;
  root.style.fontSize = `${size}px`;
}
