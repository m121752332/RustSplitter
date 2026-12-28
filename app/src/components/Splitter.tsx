import { useRef, type KeyboardEvent, type PointerEvent } from "react";

interface SplitterProps {
  /** "vertical"：直的分隔條，左右拖；"horizontal"：橫的分隔條，上下拖。 */
  orientation: "vertical" | "horizontal";
  label: string;
  /** 拖曳開始時量出目前尺寸（px）。 */
  measure: () => number;
  /** 回報想要的新尺寸（px），由呼叫端限制範圍。 */
  onResize: (px: number) => void;
  /** 雙擊恢復預設。 */
  onReset: () => void;
}

const KEY_STEP = 16;

export default function Splitter({ orientation, label, measure, onResize, onReset }: SplitterProps) {
  const start = useRef<{ pos: number; size: number } | null>(null);
  const vertical = orientation === "vertical";
  const position = (e: PointerEvent) => (vertical ? e.clientX : e.clientY);

  function onKeyDown(e: KeyboardEvent) {
    const [less, more] = vertical ? ["ArrowLeft", "ArrowRight"] : ["ArrowUp", "ArrowDown"];
    if (e.key !== less && e.key !== more) return;
    e.preventDefault();
    onResize(measure() + (e.key === more ? KEY_STEP : -KEY_STEP));
  }

  return (
    <div
      role="separator"
      tabIndex={0}
      aria-label={label}
      aria-orientation={orientation}
      className={`splitter ${orientation}`}
      onPointerDown={(e) => {
        if (e.button !== 0) return;
        e.preventDefault();
        e.currentTarget.setPointerCapture(e.pointerId);
        start.current = { pos: position(e), size: measure() };
      }}
      onPointerMove={(e) => start.current && onResize(start.current.size + position(e) - start.current.pos)}
      onPointerUp={() => (start.current = null)}
      onPointerCancel={() => (start.current = null)}
      onDoubleClick={onReset}
      onKeyDown={onKeyDown}
    />
  );
}
