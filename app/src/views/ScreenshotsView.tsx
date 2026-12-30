import { useCallback, useEffect, useRef, useState, type KeyboardEvent } from "react";
import ConfirmDialog from "../components/ConfirmDialog";
import { Icon } from "../components/Icons";
import { useToasts } from "../components/Toasts";
import { screenshots, type Shot, type ShotListing, type ShotMonth } from "../platform";
import { errorText, monthText, sizeText, timeText } from "../screenshots";
import { comboOf, isMac } from "../shortcuts";
import { useSettings } from "../state";
import { useShortcuts } from "../useShortcuts";

const THUMB_WIDTH = 240;

type Row = { id: string; month: ShotMonth; shot?: Shot };
const monthId = (m: ShotMonth) => `month:${m.key ?? ""}`;
const newest = (months: ShotMonth[]) => months.flatMap((m) => m.shots).reduce<Shot | undefined>((a, b) => (a && a.modified >= b.modified ? a : b), undefined);
const totalSize = (m: ShotMonth) => sizeText(m.shots.reduce((sum, s) => sum + s.size, 0));

/**
 * 截圖管理頁，版面與操作比照 DataSplitter：左邊依月份分組，右邊預覽選取的截圖或月份。
 * latest 是剛拍好的截圖，在這一頁拍的會立即出現並選取。
 */
export default function ScreenshotsView({ latest, onCapture }: { latest: Shot | null; onCapture: () => void }) {
  const { settings, t } = useSettings();
  const { keyText, withKey } = useShortcuts();
  const toasts = useToasts();
  const folder = settings.screenshotFolder;
  const [listing, setListing] = useState<ShotListing | null>(null);
  const [error, setError] = useState("");
  const [selectedId, setSelectedId] = useState("");
  /** 使用者展開或收合過的月份；沒動過的只展開最新的一個。 */
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const [confirming, setConfirming] = useState(false);
  const tree = useRef<HTMLDivElement>(null);
  const request = useRef(0);

  /** 重新讀取。select 是想選取的項目，不在了就選最新的一張。 */
  const refresh = useCallback(
    async (select?: string) => {
      const id = ++request.current;
      try {
        const next = await screenshots.list(folder);
        if (id !== request.current) return;
        setError("");
        setListing(next);
        setSelectedId((current) => {
          const wanted = select ?? current;
          const exists = next.months.some((m) => monthId(m) === wanted || m.shots.some((s) => s.path === wanted));
          return exists ? wanted : (newest(next.months)?.path ?? "");
        });
      } catch (e) {
        if (id === request.current) setError(t("shot.loadFailed", { message: errorText(e) }));
      }
    },
    [folder, t],
  );

  useEffect(() => {
    refresh(latest?.path);
    return () => {
      request.current++;
    };
  }, [refresh, latest]);

  const months = listing?.months ?? [];
  const selectedMonth = months.find((m) => monthId(m) === selectedId);
  const owner = months.find((m) => m.shots.some((s) => s.path === selectedId));
  const selectedShot = owner?.shots.find((s) => s.path === selectedId);
  const isOpen = (m: ShotMonth) => expanded[monthId(m)] ?? (m === months[0] || m === owner);
  const rows: Row[] = months.flatMap((month) => [
    { id: monthId(month), month },
    ...(isOpen(month) ? month.shots.map((shot) => ({ id: shot.path, month, shot })) : []),
  ]);
  const titleOf = (m: ShotMonth) => m.key ?? t("shot.unsorted");
  const countOf = (m: ShotMonth) => `${t("shot.monthCount", { count: m.shots.length })} · ${totalSize(m)}`;

  // 選取的截圖所在的月份要展開才看得到；記下來，之後選別的月份時也不會自己收合。
  const ownerId = owner && monthId(owner);
  useEffect(() => {
    if (ownerId) setExpanded((e) => (e[ownerId] ? e : { ...e, [ownerId]: true }));
  }, [selectedId, ownerId]);
  useEffect(() => {
    tree.current?.querySelector('[aria-selected="true"]')?.scrollIntoView?.({ block: "nearest" });
  }, [selectedId]);

  function toggle(m: ShotMonth) {
    const open = !isOpen(m);
    setExpanded((e) => ({ ...e, [monthId(m)]: open }));
    if (!open && m === owner) setSelectedId(monthId(m));
  }

  const openWith = (action: Promise<void>) => action.catch((e) => toasts.show(t("shot.openFailed", { message: errorText(e) }), "error"));
  const activate = (row: Row) => (row.shot ? openWith(screenshots.open(row.shot.path)) : toggle(row.month));

  async function copy(shot: Shot) {
    try {
      await screenshots.copy(shot.path);
      toasts.show(t("toast.shotCopied"));
    } catch {
      toasts.show(t("toast.shotCopyFailed"), "error");
    }
  }

  async function removeSelected() {
    setConfirming(false);
    tree.current?.focus();
    if (selectedShot && owner) {
      const i = owner.shots.indexOf(selectedShot);
      const next = owner.shots[i + 1] ?? owner.shots[i - 1];
      try {
        await screenshots.delete(selectedShot.path);
        toasts.show(t("toast.shotDeleted", { name: selectedShot.name }));
        await refresh(next?.path ?? "");
      } catch {
        toasts.show(t("toast.shotDeleteFailed"), "error");
        await refresh();
      }
    } else if (selectedMonth) {
      try {
        const count = await screenshots.deleteMonth(folder, selectedMonth.key);
        toasts.show(t("toast.shotMonthDeleted", { name: titleOf(selectedMonth), count }));
      } catch (e) {
        toasts.show(t("toast.shotMonthDeleteFailed", { message: errorText(e) }), "error");
      }
      await refresh();
    }
  }

  function onKeyDown(e: KeyboardEvent) {
    const combo = comboOf(e.nativeEvent);
    const at = rows.findIndex((r) => r.id === selectedId);
    const row = rows[at] as Row | undefined;
    const select = (r?: Row) => r && setSelectedId(r.id);
    const copyCombo = isMac() ? "Meta+C" : "Ctrl+C";
    if (combo === "ArrowDown") select(rows[at + 1]);
    else if (combo === "ArrowUp") select(rows[at - 1]);
    else if (combo === "Home") select(rows[0]);
    else if (combo === "End") select(rows.at(-1));
    else if (!row) return;
    else if (combo === "Enter") activate(row);
    else if (combo === "Delete" || (isMac() && combo === "Backspace")) setConfirming(true);
    else if (combo === copyCombo && row.shot) copy(row.shot);
    else if (combo === "ArrowLeft") {
      if (row.shot) setSelectedId(monthId(row.month));
      else if (isOpen(row.month)) toggle(row.month);
    } else if (combo === "ArrowRight") {
      if (!row.shot && !isOpen(row.month)) toggle(row.month);
    } else return;
    e.preventDefault();
  }

  const rowDomId = (id: string) => `shot-row-${rows.findIndex((r) => r.id === id)}`;

  return (
    <>
      <div className="shots-page">
        <section className="shots" aria-label={t("shot.title")}>
          <div className="shots-head">
            <h1>{t("shot.title")}</h1>
            <button type="button" className="success" title={withKey(t("shot.capture"), "capture")} onClick={onCapture}>
              <Icon name="camera" />
              {t("shot.capture")}
            </button>
            <button type="button" onClick={() => openWith(screenshots.openFolder(folder))}>
              <Icon name="folder" />
              {t("shot.openFolder")}
            </button>
            <button type="button" className="icon-btn" aria-label={t("shot.refresh")} title={t("shot.refresh")} onClick={() => refresh()}>
              <Icon name="reload" />
            </button>
          </div>
          {listing && (
            <p className="muted shots-summary">
              {t("shot.summary", { folder: listing.folder, count: months.reduce((sum, m) => sum + m.shots.length, 0) })}
            </p>
          )}
          {error && (
            <p className="error" role="alert">
              {error}
            </p>
          )}
          {listing && months.length === 0 && (
            <div className="shots-empty card">
              <Icon name="images" size={44} />
              <strong>{t("shot.emptyTitle")}</strong>
              <p>{t("shot.empty", { key: keyText("capture") })}</p>
            </div>
          )}
          {months.length > 0 && (
            <div className="shots-body">
              <div
                ref={tree}
                className="shot-tree card"
                role="tree"
                aria-label={t("shot.title")}
                aria-activedescendant={selectedId ? rowDomId(selectedId) : undefined}
                tabIndex={0}
                onKeyDown={onKeyDown}
              >
                {rows.map((row) => {
                  const { id, month, shot } = row;
                  return (
                    <div
                      key={id}
                      id={rowDomId(id)}
                      className="shot-row"
                      role="treeitem"
                      aria-level={shot ? 2 : 1}
                      aria-selected={id === selectedId}
                      aria-expanded={shot ? undefined : isOpen(month)}
                      title={shot ? shot.path : month.path}
                      onClick={() => setSelectedId(id)}
                      onDoubleClick={() => activate(row)}
                    >
                      {shot ? (
                        <Thumbnail shot={shot} />
                      ) : (
                        <>
                          <button
                            type="button"
                            className="icon-btn ghost shot-toggle"
                            tabIndex={-1}
                            aria-label={t("shot.toggleMonth")}
                            title={t("shot.toggleMonth")}
                            onClick={(e) => (e.stopPropagation(), toggle(month))}
                            onDoubleClick={(e) => e.stopPropagation()}
                          >
                            <Icon name="chevronDown" className="chevron" />
                          </button>
                          <Icon name="folder" size={22} />
                        </>
                      )}
                      <span className="shot-text">
                        <strong>{shot ? shot.name : titleOf(month)}</strong>
                        {shot ? (
                          <>
                            <small>{timeText(shot.modified)}</small>
                            <small>{sizeText(shot.size)}</small>
                          </>
                        ) : (
                          <small>{month.key ? `${monthText(month.key)} · ${countOf(month)}` : countOf(month)}</small>
                        )}
                      </span>
                    </div>
                  );
                })}
              </div>
              <div className="shot-detail card">
                {selectedShot && (
                  <>
                    <div className="shot-preview">
                      <ShotImage shot={selectedShot} alt={selectedShot.name} />
                    </div>
                    <p>
                      <strong>{selectedShot.name}</strong>
                      <br />
                      <small className="muted">{`${timeText(selectedShot.modified)} · ${sizeText(selectedShot.size)}`}</small>
                    </p>
                    <div className="shot-actions">
                      <button type="button" onClick={() => copy(selectedShot)}>
                        <Icon name="clipboard" />
                        {t("shot.copy")}
                      </button>
                      <button type="button" onClick={() => openWith(screenshots.open(selectedShot.path))}>
                        <Icon name="external" />
                        {t("shot.open")}
                      </button>
                      <button type="button" onClick={() => openWith(screenshots.reveal(selectedShot.path))}>
                        <Icon name="folder" />
                        {t("shot.reveal")}
                      </button>
                      <button type="button" className="danger-outline" onClick={() => setConfirming(true)}>
                        <Icon name="trash" />
                        {t("shot.delete")}
                      </button>
                    </div>
                  </>
                )}
                {selectedMonth && (
                  <div className="shot-month">
                    <Icon name="folder" size={56} />
                    <h2>{selectedMonth.key ? `${monthText(selectedMonth.key)} (${selectedMonth.key})` : t("shot.unsorted")}</h2>
                    <strong>{countOf(selectedMonth)}</strong>
                    <p className="muted">{selectedMonth.key ? t("shot.monthFolder", { folder: selectedMonth.path }) : t("shot.unsorted.desc")}</p>
                    <div className="shot-actions">
                      <button type="button" onClick={() => openWith(screenshots.openFolder(folder, selectedMonth.key))}>
                        <Icon name="folder" />
                        {t("shot.openMonth")}
                      </button>
                      <button type="button" className="danger-outline" onClick={() => setConfirming(true)}>
                        <Icon name="trash" />
                        {t(selectedMonth.key ? "shot.deleteMonth" : "shot.delete")}
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}
        </section>
      </div>
      {confirming && (selectedShot || selectedMonth) && (
        <ConfirmDialog
          title={t(selectedMonth?.key ? "shot.deleteMonth" : "shot.delete")}
          text={
            selectedMonth
              ? t("shot.deleteMonthConfirm", { name: titleOf(selectedMonth), count: selectedMonth.shots.length })
              : t("shot.deleteConfirm")
          }
          onConfirm={removeSelected}
          onClose={() => {
            setConfirming(false);
            tree.current?.focus();
          }}
        />
      )}
    </>
  );
}

/** 從 Rust 讀圖。讀不到（檔案損毀或剛被刪掉）就留白。 */
function ShotImage({ shot, width, alt }: { shot: Shot; width?: number; alt: string }) {
  const [url, setUrl] = useState("");
  useEffect(() => {
    let alive = true;
    let current = "";
    screenshots.image(shot.path, width).then(
      (next) => {
        if (!alive) return screenshots.release(next);
        current = next;
        setUrl(next);
      },
      () => alive && setUrl(""),
    );
    return () => {
      alive = false;
      if (current) screenshots.release(current);
    };
  }, [shot.path, shot.modified, width]);
  return url ? <img src={url} alt={alt} draggable={false} /> : null;
}

/** 捲到附近才讀，一個月有很多張時不會一次全部讀進來。 */
function Thumbnail({ shot }: { shot: Shot }) {
  const box = useRef<HTMLSpanElement>(null);
  const [near, setNear] = useState(typeof IntersectionObserver === "undefined");
  useEffect(() => {
    if (near || !box.current) return;
    const observer = new IntersectionObserver((entries) => entries.some((e) => e.isIntersecting) && setNear(true), { rootMargin: "200px" });
    observer.observe(box.current);
    return () => observer.disconnect();
  }, [near]);
  return (
    <span ref={box} className="shot-thumb">
      {near && <ShotImage shot={shot} width={THUMB_WIDTH} alt="" />}
    </span>
  );
}
