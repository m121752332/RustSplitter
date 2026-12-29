import { useCallback, useEffect, useReducer, useRef, useState } from "react";
import { DEV_FONT_SIZES } from "../font";
import { useSettings } from "../state";
import { Icon } from "./Icons";

/** 一層最多列幾個子元素，避免上萬筆資料列把面板卡住。 */
const MAX_CHILDREN = 200;
const STYLES = ["display", "position", "color", "background-color", "font-family", "font-size", "font-weight", "line-height", "margin", "padding", "border", "overflow"];

const childrenOf = (el: Element, panel: Element | null) => [...el.children].filter((c) => c !== panel && c.tagName !== "SCRIPT");

const nameOf = (el: Element) =>
  el.tagName.toLowerCase() + (el.id ? `#${el.id}` : "") + [...el.classList].map((c) => `.${c}`).join("");

/**
 * 開發者工具（F12）：檢視畫面的元素樹與屬性。
 * 做在 App 裡而不是用 WebView 內建的 DevTools，三個平台行為一致，文字大小也才能由設定控制。
 */
export default function DevPanel({ onClose }: { onClose: () => void }) {
  const { settings, t } = useSettings();
  const panel = useRef<HTMLElement>(null);
  const [selected, setSelected] = useState<Element>(document.body);
  const [expanded, setExpanded] = useState<ReadonlySet<Element>>(() => new Set([document.body]));
  const [filter, setFilter] = useState("");
  const [picking, setPicking] = useState(false);
  const [hovered, setHovered] = useState<Element | null>(null);
  const [, refresh] = useReducer((n: number) => n + 1, 0);

  // 畫面變動時更新，一個影格最多一次；面板自己的變動不算，否則會無限更新。
  useEffect(() => {
    let frame = 0;
    const schedule = () => {
      frame ||= requestAnimationFrame(() => {
        frame = 0;
        refresh();
      });
    };
    const observer = new MutationObserver((records) => {
      if (records.some((r) => !panel.current?.contains(r.target))) schedule();
    });
    observer.observe(document.documentElement, { subtree: true, childList: true, attributes: true, characterData: true });
    window.addEventListener("resize", schedule);
    window.addEventListener("scroll", schedule, true);
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      window.removeEventListener("resize", schedule);
      window.removeEventListener("scroll", schedule, true);
    };
  }, []);

  const select = useCallback((el: Element) => {
    setSelected(el);
    setExpanded((s) => {
      const next = new Set(s);
      for (let p = el.parentElement; p; p = p.parentElement) next.add(p);
      return next;
    });
  }, []);

  // Ctrl+Shift+C 切換選取模式，和瀏覽器的 DevTools 相同。
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || !e.shiftKey || e.key.toLowerCase() !== "c") return;
      e.preventDefault();
      setPicking((p) => !p);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  // 選取模式：攔下畫面上的滑鼠事件，不觸發原本的按鈕。
  useEffect(() => {
    if (!picking) return;
    const outside = (e: Event) => (e.target instanceof Element && !panel.current?.contains(e.target) ? e.target : null);
    const onMove = (e: Event) => setHovered(outside(e));
    const block = (e: Event) => {
      const el = outside(e);
      if (!el) return;
      e.preventDefault();
      e.stopPropagation();
      if (e.type !== "click") return;
      select(el);
      setPicking(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.stopPropagation();
      setPicking(false);
    };
    const blocked = ["pointerdown", "mousedown", "pointerup", "mouseup", "click"];
    document.addEventListener("pointermove", onMove, true);
    document.addEventListener("keydown", onKey, true);
    for (const type of blocked) document.addEventListener(type, block, true);
    return () => {
      document.removeEventListener("pointermove", onMove, true);
      document.removeEventListener("keydown", onKey, true);
      for (const type of blocked) document.removeEventListener(type, block, true);
      setHovered(null);
    };
  }, [picking, select]);

  const toggle = (el: Element) =>
    setExpanded((s) => {
      const next = new Set(s);
      if (!next.delete(el)) next.add(el);
      return next;
    });

  // 選取的元素可能已經因為換頁而移除。
  const current = selected.isConnected ? selected : document.body;
  const rect = current.getBoundingClientRect();
  const style = getComputedStyle(current);
  const px = (n: number) => Math.round(n * 10) / 10;
  const outline = hovered ?? (current === document.body ? null : current);
  const box = outline?.getBoundingClientRect();

  const renderNode = (el: Element) => {
    const children = childrenOf(el, panel.current);
    const open = expanded.has(el);
    return (
      <li key={keyOf(el)}>
        <div className={`dev-node ${el === current ? "selected" : ""}`} onMouseEnter={() => setHovered(el)} onMouseLeave={() => setHovered(null)}>
          {children.length > 0 ? (
            <button type="button" className="dev-toggle" aria-expanded={open} aria-label={nameOf(el)} onClick={() => toggle(el)}>
              <Icon name="chevronDown" size={12} className="chevron" />
            </button>
          ) : (
            <span className="dev-toggle" />
          )}
          <button type="button" className="dev-name" aria-pressed={el === current} onClick={() => select(el)}>
            {nameOf(el)}
          </button>
        </div>
        {open && children.length > 0 && (
          <ul>
            {children.slice(0, MAX_CHILDREN).map(renderNode)}
            {children.length > MAX_CHILDREN && <li className="muted">{t("dev.more", { count: children.length - MAX_CHILDREN })}</li>}
          </ul>
        )}
      </li>
    );
  };

  // 沒有篩選時只列常用樣式；有篩選時從全部樣式裡找。
  const query = filter.trim().toLowerCase();
  const matches = (name: string) => name.toLowerCase().includes(query);
  const styleNames = query ? [...style].filter(matches) : STYLES;

  const rows = (entries: [string, string][]) =>
    entries.map(([k, v]) => (
      <div key={k}>
        <dt>{k}</dt>
        <dd>{v}</dd>
      </div>
    ));

  return (
    <section ref={panel} className="devpanel" aria-label={t("dev.title")} style={{ fontSize: DEV_FONT_SIZES[settings.devFontSize] }}>
      {box && <div className="dev-highlight" style={{ left: box.left, top: box.top, width: box.width, height: box.height }} />}
      <header>
        <strong>{t("dev.title")}</strong>
        <button type="button" className={picking ? "primary" : undefined} aria-pressed={picking} title="Ctrl+Shift+C" onClick={() => setPicking((p) => !p)}>
          <Icon name="pointer" size={14} />
          {t("dev.pick")}
        </button>
        <span className="spacer" />
        <button type="button" className="icon-btn ghost" aria-label={t("tool.close")} title={`${t("tool.close")} (F12)`} onClick={onClose}>
          <Icon name="x" />
        </button>
      </header>
      <div className="dev-body">
        <ul className="dev-tree" aria-label={t("dev.tree")}>
          {renderNode(document.body)}
        </ul>
        <div className="dev-props">
          <h3>{nameOf(current)}</h3>
          <input type="search" aria-label={t("dev.filter")} placeholder={t("dev.filter")} value={filter} spellCheck={false} onChange={(e) => setFilter(e.target.value)} />
          <dl>
            {rows([
              [t("dev.size"), `${px(rect.width)} × ${px(rect.height)}`],
              [t("dev.position"), `${px(rect.left)}, ${px(rect.top)}`],
            ])}
          </dl>
          <h3>{t("dev.attributes")}</h3>
          <dl>{rows([...current.attributes].filter((a) => matches(a.name)).map((a) => [a.name, a.value]))}</dl>
          <h3>{t("dev.styles")}</h3>
          <dl>{rows(styleNames.map((s) => [s, style.getPropertyValue(s)]))}</dl>
        </div>
      </div>
    </section>
  );
}

// 給每個 DOM 元素固定的 React key，兄弟元素增減時才不會對錯列。
const keys = new WeakMap<Element, number>();
let nextKey = 0;
function keyOf(el: Element): number {
  let key = keys.get(el);
  if (key === undefined) keys.set(el, (key = nextKey++));
  return key;
}
