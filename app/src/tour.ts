// 導覽的步驟與說明卡的位置計算；畫面在 components/Tour.tsx。

/** 每一步對應畫面上的 data-tour 目標，可以有多個，框出聯集；空的代表說明卡置中。 */
export const TOUR_STEPS = [
  { id: "welcome", targets: [] },
  { id: "sidebar", targets: ["sidebar"] },
  { id: "paste", targets: ["paste"] },
  { id: "table", targets: ["table", "addRow"] },
  { id: "copyRows", targets: ["copyRows", "copyValues"] },
  { id: "delimiter", targets: ["delimiter"] },
  { id: "joined", targets: ["joined"] },
  { id: "sql", targets: ["sql"] },
  { id: "copy", targets: ["copyJoined"] },
  { id: "clear", targets: ["clear"] },
  { id: "appearance", targets: ["language", "theme"] },
  { id: "replay", targets: ["replay"] },
] as const satisfies readonly { id: string; targets: readonly string[] }[];

export interface Size {
  width: number;
  height: number;
}
export interface Rect extends Size {
  left: number;
  top: number;
}

/** 外框比目標多出的距離。 */
const PADDING = 6;
const CARD_GAP = 14;
const EDGE = 12;

/** 所有目標的聯集加上留白，不超出視窗；目標都看不到時回傳 null。 */
export function holeOf(targets: Rect[], area: Size): Rect | null {
  const visible = targets.filter((r) => r.width > 0 && r.height > 0);
  if (visible.length === 0) return null;
  const left = Math.max(0, Math.min(...visible.map((r) => r.left)) - PADDING);
  const top = Math.max(0, Math.min(...visible.map((r) => r.top)) - PADDING);
  const right = Math.min(area.width, Math.max(...visible.map((r) => r.left + r.width)) + PADDING);
  const bottom = Math.min(area.height, Math.max(...visible.map((r) => r.top + r.height)) + PADDING);
  return { left, top, width: right - left, height: bottom - top };
}

/** 依序試下方、上方、右側、左側，都放不下就疊在目標中間；沒有目標時放視窗中央。 */
export function placeCard(hole: Rect | null, card: Size, area: Size): { left: number; top: number } {
  const clamp = (v: number, size: number, max: number) => Math.min(Math.max(v, EDGE), Math.max(EDGE, max - size - EDGE));
  const x = (v: number) => clamp(v, card.width, area.width);
  const y = (v: number) => clamp(v, card.height, area.height);
  const target = hole ?? { left: 0, top: 0, ...area };
  const right = target.left + target.width;
  const bottom = target.top + target.height;

  if (hole) {
    if (bottom + CARD_GAP + card.height <= area.height - EDGE) return { left: x(target.left), top: bottom + CARD_GAP };
    if (target.top - CARD_GAP - card.height >= EDGE) return { left: x(target.left), top: target.top - CARD_GAP - card.height };
    if (right + CARD_GAP + card.width <= area.width - EDGE) return { left: right + CARD_GAP, top: y(target.top) };
    if (target.left - CARD_GAP - card.width >= EDGE) return { left: target.left - CARD_GAP - card.width, top: y(target.top) };
  }
  return { left: x(target.left + (target.width - card.width) / 2), top: y(target.top + (target.height - card.height) / 2) };
}
