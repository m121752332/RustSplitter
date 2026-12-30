import { useEffect, useRef, useState } from "react";
import { getAppVersion, GITHUB_URL, openExternal, relaunchApp, type AvailableUpdate, type DownloadProgress, type UpdateResult } from "../platform";
import { useSettings } from "../state";
import { useModalKeys } from "../useModalKeys";
import { Icon, type IconName } from "./Icons";

const messageOf = (e: unknown) => (e instanceof Error ? e.message : String(e));

export function formatSize(bytes: number): string {
  const mb = bytes / 1024 / 1024;
  return mb >= 1 ? `${mb.toFixed(1)} MB` : `${Math.round(bytes / 1024)} KB`;
}

/** Release 說明是簡單的 Markdown，只有條列和段落。 */
function Notes({ text }: { text: string }) {
  const lines = text.split(/\r?\n/).filter((line) => line.trim() !== "");
  const items = lines.filter((line) => line.startsWith("- "));
  const paragraphs = lines.filter((line) => !line.startsWith("- "));
  return (
    <>
      {items.length > 0 && (
        <ul>
          {items.map((line, i) => (
            <li key={i}>{line.slice(2)}</li>
          ))}
        </ul>
      )}
      {paragraphs.map((line, i) => (
        <p key={i}>{line}</p>
      ))}
    </>
  );
}

type Stage = "available" | "downloading" | "ready" | "installing" | "error";

const ICONS: Record<Stage, IconName> = { available: "arrowUp", downloading: "arrowDown", ready: "check", installing: "check", error: "alert" };

/** 軟體更新視窗：看內容 → 下載（可取消）→ 重新啟動。 */
export default function UpdateDialog({ update, onClose }: { update: AvailableUpdate; onClose: () => void }) {
  const { settings, t } = useSettings();
  const [stage, setStage] = useState<Stage>("available");
  const [progress, setProgress] = useState<DownloadProgress | null>(null);
  const [error, setError] = useState("");
  const [current, setCurrent] = useState<string | null>(null);
  const [size, setSize] = useState<number | null>(null);
  const ref = useRef<HTMLDivElement>(null);
  const primary = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    let alive = true;
    getAppVersion().then((v) => alive && setCurrent(v), () => {});
    // 查不到大小就不顯示，不影響更新。
    update.size().then((n) => alive && setSize(n), () => {});
    return () => {
      alive = false;
    };
  }, [update]);

  // 停用的按鈕會失去焦點，換階段時移回主要按鈕；下載中則是「取消」。
  useEffect(() => {
    const target = primary.current?.disabled ? ref.current?.querySelector<HTMLElement>("button:not(:disabled)") : primary.current;
    target?.focus({ preventScroll: true });
  }, [stage]);

  async function download() {
    setProgress(null);
    setStage("downloading");
    try {
      setStage((await update.download(setProgress)) ? "ready" : "available");
    } catch (e) {
      setError(messageOf(e));
      setStage("error");
    }
  }

  async function restart() {
    setStage("installing");
    try {
      await update.install();
      await relaunchApp();
    } catch (e) {
      setError(messageOf(e));
      setStage("error");
    }
  }

  /** 次要按鈕與 Esc：下載中是取消下載，其他時候關閉視窗。 */
  function dismiss() {
    if (stage === "installing") return;
    // 關閉時也要呼叫，釋放已下載的安裝檔。
    void update.cancel().catch(() => {});
    if (stage !== "downloading") onClose();
  }

  useModalKeys(ref, (e) => {
    if (e.key !== "Escape") return false;
    dismiss();
    return true;
  });

  const percent = progress?.total ? Math.min(100, Math.floor((progress.received / progress.total) * 100)) : null;
  const facts = [
    current && t("update.current", { version: current }),
    update.date && t("update.published", { date: new Date(update.date).toLocaleDateString(settings.language) }),
    size && formatSize(size),
  ].filter(Boolean);

  return (
    <div className="modal-backdrop">
      <div ref={ref} role="dialog" aria-modal="true" aria-label={t("update.title")} className="modal update card">
        <div className="update-head">
          <span className="update-icon">
            <Icon name={ICONS[stage]} size={24} />
          </span>
          <div>
            <h2>{stage === "ready" || stage === "installing" ? t("update.ready") : t("update.available", { version: update.version })}</h2>
            <small className="muted">{facts.join(" · ")}</small>
          </div>
        </div>

        <section className="update-notes" aria-label={t("update.notes")} tabIndex={-1}>
          <h3>{t("update.notes")}</h3>
          {update.notes?.trim() ? <Notes text={update.notes} /> : <p className="muted">{t("update.noNotes")}</p>}
        </section>

        {stage === "downloading" && (
          <div className="update-progress">
            <progress max={100} value={percent ?? undefined} aria-label={t("update.title")} />
            <small className="muted">
              {progress
                ? t("update.downloading", {
                    received: formatSize(progress.received),
                    total: progress.total ? formatSize(progress.total) : "?",
                    speed: formatSize(progress.bytesPerSecond),
                  })
                : t("update.connecting")}
            </small>
            {percent !== null && <strong>{percent}%</strong>}
          </div>
        )}
        {stage === "ready" && <p role="status">{t("update.readyBody", { version: update.version, restart: t("update.restart") })}</p>}
        {stage === "installing" && <p role="status">{t("update.applying")}</p>}
        {stage === "error" && (
          <p role="alert" className="error">
            {t("update.installFailed", { message: error })}
          </p>
        )}

        <div className="actions">
          {stage === "error" && (
            <button type="button" className="link" onClick={() => void openExternal(`${GITHUB_URL}/releases/latest`).catch(() => {})}>
              {t("update.downloadPage")}
            </button>
          )}
          <span className="spacer" />
          <button type="button" disabled={stage === "installing"} onClick={dismiss}>
            {t(stage === "downloading" ? "update.cancel" : stage === "error" ? "tool.close" : "update.later")}
          </button>
          <button
            ref={primary}
            type="button"
            className="primary"
            disabled={stage === "downloading" || stage === "installing"}
            onClick={stage === "ready" ? restart : download}
          >
            {t(
              stage === "ready" || stage === "installing"
                ? "update.restart"
                : stage === "downloading"
                  ? "update.updating"
                  : stage === "error"
                    ? "update.retry"
                    : "update.install",
            )}
          </button>
        </div>
      </div>
    </div>
  );
}

/** 更新後第一次啟動時的提示。 */
export function UpdateResultDialog({ result, onClose }: { result: UpdateResult; onClose: () => void }) {
  const { t } = useSettings();
  const ref = useRef<HTMLDivElement>(null);
  useModalKeys(ref, (e) => {
    if (e.key !== "Escape") return false;
    onClose();
    return true;
  });
  const title = t(result.ok ? "update.done" : "update.incomplete");
  return (
    <div className="modal-backdrop">
      <div ref={ref} role="dialog" aria-modal="true" aria-label={title} className="modal update card">
        <div className="update-head">
          <span className={`update-icon ${result.ok ? "" : "bad"}`}>
            <Icon name={result.ok ? "check" : "alert"} size={24} />
          </span>
          <div>
            <h2>{title}</h2>
            <p>{t(result.ok ? "update.doneBody" : "update.incompleteBody", { version: result.version })}</p>
          </div>
        </div>
        <div className="actions">
          <span className="spacer" />
          <button type="button" className="primary" autoFocus onClick={onClose}>
            {t("update.ok")}
          </button>
        </div>
      </div>
    </div>
  );
}
