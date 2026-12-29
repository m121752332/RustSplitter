import type { ReactNode } from "react";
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

/** 可展開的設定卡片，收合時右邊仍顯示目前的值。 */
export function SettingExpander({ value, open, children, ...head }: HeadProps & { value: string; open?: boolean; children: ReactNode }) {
  return (
    <details className="setting-expander card" open={open}>
      <summary className="setting">
        <Head {...head} />
        <span className="setting-control">
          {value}
          <Icon name="chevronDown" className="chevron" />
        </span>
      </summary>
      {children}
    </details>
  );
}

export function Switch({ label, checked, onChange }: { label: string; checked: boolean; onChange: (v: boolean) => void }) {
  return <input type="checkbox" role="switch" aria-label={label} checked={checked} onChange={(e) => onChange(e.target.checked)} />;
}
