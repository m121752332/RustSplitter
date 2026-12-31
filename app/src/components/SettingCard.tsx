import { useId, useState, type ReactNode } from "react";
import { Icon, type IconName } from "./Icons";

interface HeadProps {
  icon: IconName;
  title: ReactNode;
  desc: string;
}

function Head({ icon, title, desc }: HeadProps) {
  return (
    <>
      <Icon name={icon} size={20} />
      <span className="setting-text">
        <strong>{title}</strong>
        <small>{desc}</small>
      </span>
    </>
  );
}

/** 設定卡片：左邊圖示與說明，右邊控制項。放在 SettingExpander 裡時 nested。 */
export function SettingCard({ nested, children, ...head }: HeadProps & { nested?: boolean; children: ReactNode }) {
  return (
    <div className={nested ? "setting nested" : "setting card"}>
      <Head {...head} />
      <div className="setting-control">{children}</div>
    </div>
  );
}

/** 可展開的設定卡片，收合時右邊仍顯示目前的值。不用 <details>，因為 WebKit 無法播放它的展開動畫。 */
export function SettingExpander({ value, open, children, ...head }: HeadProps & { value: string; open?: boolean; children: ReactNode }) {
  const [expanded, setExpanded] = useState(open ?? false);
  const id = useId();
  return (
    <div className="setting-expander card">
      <button type="button" className="setting" aria-expanded={expanded} aria-controls={id} onClick={() => setExpanded(!expanded)}>
        <Head {...head} />
        <span className="setting-control">
          {value}
          <Icon name="chevronDown" className="chevron" />
        </span>
      </button>
      <div id={id} className="expander-body" inert={!expanded}>
        <div>{children}</div>
      </div>
    </div>
  );
}

export function Switch({ label, checked, disabled, onChange }: { label: string; disabled?: boolean; checked: boolean; onChange: (v: boolean) => void }) {
  return <input type="checkbox" role="switch" aria-label={label} checked={checked} disabled={disabled} onChange={(e) => onChange(e.target.checked)} />;
}
