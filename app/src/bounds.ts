// 量測元素位置給 Rust 端用（內建瀏覽器、最大化按鈕）。

/** 實體像素。 */
export interface PhysicalBounds {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** 換算成實體像素；先算兩側邊緣再相減，右緣和下緣才不會因為四捨五入差 1px。 */
export const boundsOf = (el: HTMLElement): PhysicalBounds => {
  const rect = el.getBoundingClientRect();
  const px = (v: number) => Math.round(v * window.devicePixelRatio);
  const x = px(rect.left);
  const y = px(rect.top);
  return { x, y, width: Math.max(0, px(rect.right) - x), height: Math.max(0, px(rect.bottom) - y) };
};

/**
 * 框的大小改變時通知。優先觀察實體像素：縮放比例改變時（換螢幕、改 Windows 文字大小）CSS 尺寸可能不變。
 * WebKit（macOS、Linux）不支援，但它的子視窗會自己跟著縮放，觀察 CSS 尺寸就夠。
 */
export function observeSize(el: HTMLElement, callback: () => void): ResizeObserver {
  const observer = new ResizeObserver(callback);
  try {
    observer.observe(el, { box: "device-pixel-content-box" });
  } catch {
    observer.observe(el);
  }
  return observer;
}
