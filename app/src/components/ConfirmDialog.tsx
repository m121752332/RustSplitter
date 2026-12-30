import { useSettings } from "../state";

/** 無法復原的動作先確認。預設焦點在「取消」。 */
export default function ConfirmDialog({ title, text, onConfirm, onClose }: { title: string; text: string; onConfirm: () => void; onClose: () => void }) {
  const { t } = useSettings();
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
      <div role="alertdialog" aria-modal="true" aria-label={title} tabIndex={-1} className="modal confirm card" onClick={(e) => e.stopPropagation()}>
        <h2>{title}</h2>
        <p>{text}</p>
        <div className="actions">
          <button type="button" autoFocus onClick={onClose}>
            {t("shortcut.cancel")}
          </button>
          <button type="button" className="danger-outline" onClick={onConfirm}>
            {title}
          </button>
        </div>
      </div>
    </div>
  );
}
