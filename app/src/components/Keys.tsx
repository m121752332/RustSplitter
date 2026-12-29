import { Fragment } from "react";
import { keyCaps } from "../shortcuts";
import { useSettings } from "../state";

/** 一個動作的所有組合鍵，畫成按鍵帽；多組之間用「或」隔開。 */
export default function Keys({ keys, mac }: { keys: string[]; mac: boolean }) {
  const { t } = useSettings();
  if (keys.length === 0) return <span className="muted">{t("shortcut.none")}</span>;
  return (
    <span className="keys">
      {keys.map((combo, i) => (
        <Fragment key={combo}>
          {i > 0 && <small className="muted">{t("shortcut.or")}</small>}
          <span className="combo">
            {keyCaps(combo, mac).map((cap) => (
              <kbd key={cap}>{cap}</kbd>
            ))}
          </span>
        </Fragment>
      ))}
    </span>
  );
}
