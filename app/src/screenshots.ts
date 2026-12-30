// 截圖的顯示格式。檔案操作在 platform.ts。
const two = (n: number) => String(n).padStart(2, "0");

/** 檔名用的當地時間，例如 20261230_091500。 */
export const stampOf = (d: Date) =>
  `${d.getFullYear()}${two(d.getMonth() + 1)}${two(d.getDate())}_${two(d.getHours())}${two(d.getMinutes())}${two(d.getSeconds())}`;

export const timeText = (ms: number) => {
  const d = new Date(ms);
  return `${d.getFullYear()}/${two(d.getMonth() + 1)}/${two(d.getDate())} ${two(d.getHours())}:${two(d.getMinutes())}:${two(d.getSeconds())}`;
};

export function sizeText(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  return kb < 1024 ? `${kb.toFixed(1)} KB` : `${(kb / 1024).toFixed(1)} MB`;
}

/** 202612 → 2026/12 */
export const monthText = (key: string) => `${key.slice(0, 4)}/${key.slice(4)}`;

export const errorText = (e: unknown) => (e instanceof Error ? e.message : String(e));
