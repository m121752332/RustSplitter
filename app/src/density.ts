// 版面配置密度：以 <html data-density="..."> 切換，精簡的間距寫在 compact.css。
export const DENSITIES = ["default", "compact"] as const;
export type Density = (typeof DENSITIES)[number];

export function applyDensity(root: HTMLElement, density: Density): void {
  root.dataset.density = density;
}
