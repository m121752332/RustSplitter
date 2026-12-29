import { useState } from "react";
import { useSettings } from "./state";

export interface UpdateCheckProps {
  /** 已找到、還沒安裝的新版本。 */
  availableVersion?: string;
  onCheckUpdate: () => Promise<"none" | "found">;
}

/** 手動檢查更新的狀態與文字；status 在還沒檢查過時是 null。 */
export function useUpdateCheck({ availableVersion, onCheckUpdate }: UpdateCheckProps) {
  const { t } = useSettings();
  const [state, setState] = useState<"idle" | "checking" | "latest">("idle");
  const [error, setError] = useState<string | null>(null);

  async function check() {
    setError(null);
    setState("checking");
    try {
      setState((await onCheckUpdate()) === "none" ? "latest" : "idle");
    } catch (e) {
      setState("idle");
      setError(t("update.failed", { message: e instanceof Error ? e.message : String(e) }));
    }
  }

  const checking = state === "checking";
  const status = checking
    ? t("update.checking")
    : availableVersion
      ? t("about.updateTo", { version: availableVersion })
      : state === "latest"
        ? t("update.upToDate")
        : null;
  return { check, checking, status, error };
}
