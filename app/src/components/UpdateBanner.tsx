import { useState } from "react";
import { relaunchApp, type AvailableUpdate } from "../platform";
import { useSettings } from "../state";

/** Release 說明是條列的 Markdown，通知列只有一行，只取各項內容串起來。 */
function summarize(notes: string): string {
  const items = notes.split(/\r?\n/).filter((line) => line.startsWith("- "));
  return items.length > 0 ? items.map((line) => line.slice(2)).join("；") : notes;
}

export default function UpdateBanner({ update, onDismiss }: { update: AvailableUpdate; onDismiss: () => void }) {
  const { t } = useSettings();
  const [percent, setPercent] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function install() {
    setError(null);
    setPercent(0);
    try {
      await update.install(setPercent);
      await relaunchApp();
    } catch (e) {
      setPercent(null);
      setError(t("update.failed", { message: e instanceof Error ? e.message : String(e) }));
    }
  }

  return (
    <div role="status" className="update-banner">
      <strong>{t("update.available", { version: update.version })}</strong>
      {update.notes && (
        <span className="muted notes" title={update.notes}>
          {summarize(update.notes)}
        </span>
      )}
      <span className="spacer" />
      {error && <span className="error">{error}</span>}
      {percent === null ? (
        <>
          <button type="button" className="primary" onClick={install}>
            {t("update.install")}
          </button>
          <button type="button" className="link" onClick={onDismiss}>
            {t("update.later")}
          </button>
        </>
      ) : (
        <progress max={100} value={percent} aria-label={t("update.downloading", { percent })} />
      )}
    </div>
  );
}
