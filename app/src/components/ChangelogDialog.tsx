import { CHANGELOG, changeText } from "../changelog";
import { useSettings } from "../state";
import { Icon } from "./Icons";

export default function ChangelogDialog({ onClose }: { onClose: () => void }) {
  const { settings, t } = useSettings();
  return (
    <div
      className="modal-backdrop"
      onClick={onClose}
      onKeyDown={(e) => {
        if (e.key !== "Escape") return;
        // 只關對話框，不要觸發 App 的「Esc 回工具頁」。
        e.stopPropagation();
        onClose();
      }}
    >
      {/* tabIndex：點到文字時焦點留在對話框內，Esc 才收得到。 */}
      <div role="dialog" aria-modal="true" aria-label={t("changelog.title")} tabIndex={-1} className="modal changelog card" onClick={(e) => e.stopPropagation()}>
        <div className="pane-head">
          <h2>{t("changelog.title")}</h2>
          <button type="button" className="icon-btn ghost" autoFocus aria-label={t("tool.close")} title={t("tool.close")} onClick={onClose}>
            <Icon name="x" />
          </button>
        </div>
        <div className="changelog-list">
          {CHANGELOG.map((r, i) => (
            <details key={r.version} open={i === 0}>
              <summary>
                <span>{`v${r.version} · ${r.date}`}</span>
                {i === 0 && <span className="chip tech">{t("changelog.latest")}</span>}
                <Icon name="chevronDown" className="chevron" />
              </summary>
              <ul>
                {r.changes.map((c) => (
                  <li key={c.en}>{changeText(c, settings.language)}</li>
                ))}
              </ul>
            </details>
          ))}
        </div>
      </div>
    </div>
  );
}
