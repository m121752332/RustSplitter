import { useEffect, useRef, useState } from "react";
import { boundsOf, observeSize } from "../bounds";
import { appWindow, type ResizeDirection, type WindowState } from "../platform";
import { isMac } from "../shortcuts";
import { useSettings } from "../state";

const isWindows = () => /Windows/i.test(navigator.userAgent);

/** 視窗按鈕的線條，形狀沿用 DataSplitter。 */
const GLYPHS = {
  minimize: "M0.5 5h9",
  maximize: "M0.5 0.5h9v9h-9z",
  restore: "M2.5 2.5v-2h7v7h-2M0.5 2.5h7v7h-7z",
  close: "M0.5 0.5l9 9M9.5 0.5l-9 9",
} as const;

const Glyph = ({ name }: { name: keyof typeof GLYPHS }) => (
  <svg width={10} height={10} viewBox="0 0 10 10" fill="none" stroke="currentColor" aria-hidden="true">
    <path d={GLYPHS[name]} />
  </svg>
);

const ignore = () => {};

/** 視窗是否最大化或全螢幕；沒有使用精簡標題列時不追蹤。 */
function useWindowState(enabled: boolean): WindowState {
  const [state, setState] = useState<WindowState>({ maximized: false, fullscreen: false });
  useEffect(() => {
    if (!enabled) return;
    let alive = true;
    const unwatch = appWindow.watch((s) => alive && setState(s));
    return () => {
      alive = false;
      unwatch.then((off) => off(), ignore);
    };
  }, [enabled]);
  return state;
}

/**
 * 標題列空白處的拖曳與連按兩下。Windows、macOS 用 Tauri 內建的 data-tauri-drag-region；
 * Linux 不行：它一按下就交給視窗管理員移動視窗，第二下收不到，連按兩下不會最大化。
 * 所以 Linux 等滑鼠真的移動了才開始拖曳。
 */
function useDragRegion() {
  const pressed = useRef<{ x: number; y: number } | null>(null);
  if (isMac() || isWindows()) return { "data-tauri-drag-region": true };
  return {
    onMouseDown: (e: React.MouseEvent) => {
      if (e.button !== 0) return;
      e.preventDefault();
      pressed.current = { x: e.screenX, y: e.screenY };
    },
    onMouseMove: (e: React.MouseEvent) => {
      const from = pressed.current;
      if (!from) return;
      if (!(e.buttons & 1)) pressed.current = null;
      else if (Math.hypot(e.screenX - from.x, e.screenY - from.y) > 3) {
        pressed.current = null;
        appWindow.startDrag().catch(ignore);
      }
    },
    onDoubleClick: () => {
      pressed.current = null;
      appWindow.toggleMaximize().catch(ignore);
    },
  };
}

/** 把設定套用到系統視窗，並回傳版面需要的狀態。 */
export function useCompactTitleBar() {
  const compact = useSettings().settings.compactTitleBar;
  const state = useWindowState(compact);
  useEffect(() => {
    appWindow.setCompact(compact).catch(ignore);
  }, [compact]);
  // Windows 由系統處理邊緣縮放，macOS 保留原本的視窗框；Linux 拿掉標題列後沒有邊框可拖，要自己做。
  const edges = compact && !state.maximized && !state.fullscreen && !isMac() && !isWindows();
  return { compact, edges, ...state };
}

/**
 * 精簡標題列（比照 DataSplitter）：側邊欄開關、可拖曳的空白，以及視窗按鈕。
 * macOS 保留系統的紅黃綠按鈕，疊在左邊，所以不畫自己的按鈕。
 */
export default function TitleBar({ state, children }: { state: WindowState; children: React.ReactNode }) {
  const { t } = useSettings();
  const mac = isMac();
  const drag = useDragRegion();
  const bar = useRef<HTMLElement>(null);
  const maximizeButton = useRef<HTMLButtonElement>(null);
  const [hovered, setHovered] = useState(false);

  // Windows 11 要由原生視窗回報「這裡是最大化鈕」才會跳出貼齊版面選單，
  // 所以 Rust 會在這顆按鈕上疊一個看不見的子視窗，滑過的狀態由它通知。
  useEffect(() => {
    const [el, button] = [bar.current, maximizeButton.current];
    if (!isWindows() || !el || !button) return;
    let alive = true;
    const unlisten = appWindow.onMaximizeHover((v) => alive && setHovered(v));
    const observer = observeSize(el, () => {
      appWindow.setMaximizeButton(boundsOf(button)).catch(ignore);
    });
    return () => {
      alive = false;
      observer.disconnect();
      unlisten.then((off) => off(), ignore);
      appWindow.setMaximizeButton(null).catch(ignore);
    };
  }, []);

  const maximizeLabel = t(state.maximized ? "window.restore" : "window.maximize");
  return (
    <header ref={bar} className={`titlebar ${mac ? "mac" : ""} ${state.fullscreen ? "fullscreen" : ""}`}>
      {children}
      <div className="titlebar-drag" {...drag} />
      {!mac && (
        <>
          <button type="button" className="window-btn" aria-label={t("window.minimize")} title={t("window.minimize")} onClick={() => appWindow.minimize().catch(ignore)}>
            <Glyph name="minimize" />
          </button>
          <button
            ref={maximizeButton}
            type="button"
            className={`window-btn ${hovered ? "hover" : ""}`}
            aria-label={maximizeLabel}
            title={maximizeLabel}
            onClick={() => appWindow.toggleMaximize().catch(ignore)}
          >
            <Glyph name={state.maximized ? "restore" : "maximize"} />
          </button>
          <button type="button" className="window-btn close" aria-label={t("window.close")} title={`${t("window.close")} (Alt+F4)`} onClick={() => appWindow.close().catch(ignore)}>
            <Glyph name="close" />
          </button>
        </>
      )}
    </header>
  );
}

const EDGES: Record<string, ResizeDirection> = {
  n: "North",
  s: "South",
  e: "East",
  w: "West",
  ne: "NorthEast",
  nw: "NorthWest",
  se: "SouthEast",
  sw: "SouthWest",
};

/** 視窗四邊與四角的拖曳區（只有 Linux 需要）。 */
export function ResizeEdges() {
  return Object.entries(EDGES).map(([side, direction]) => (
    <div
      key={side}
      className={`resize-edge ${side}`}
      style={{ cursor: `${side}-resize` }}
      onMouseDown={(e) => {
        if (e.button !== 0) return;
        e.preventDefault();
        appWindow.startResize(direction).catch(ignore);
      }}
    />
  ));
}
