import type { Locator, Page } from "@playwright/test";
import { expect, test } from "./fixtures";

const configure = async (app: Page, settings: object) => {
  await app.evaluate(
    (s) => localStorage.setItem("rustsplitter.settings.v1", JSON.stringify({ tourDone: true, checkUpdatesOnStartup: false, ...s })),
    settings,
  );
  await app.reload();
};
const nav = (app: Page, name: string) => app.locator(".sidebar").getByRole("button", { name, exact: true }).click();

/** 文字與自己底色的 WCAG 對比；沒有底色時回傳 0。 */
const contrast = (el: Locator) =>
  el.evaluate((node) => {
    const ctx = document.createElement("canvas").getContext("2d")!;
    const rgba = (color: string) => {
      ctx.clearRect(0, 0, 1, 1);
      ctx.fillStyle = color;
      ctx.fillRect(0, 0, 1, 1);
      return [...ctx.getImageData(0, 0, 1, 1).data];
    };
    const luminance = ([r, g, b]: number[]) => {
      const [x, y, z] = [r, g, b].map((v) => (v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4));
      return 0.2126 * x + 0.7152 * y + 0.0722 * z;
    };
    const style = getComputedStyle(node);
    const background = rgba(style.backgroundColor);
    if (background[3] < 255) return 0;
    const [dark, light] = [luminance(rgba(style.color)), luminance(background)].sort((a, b) => a - b);
    return (light + 0.05) / (dark + 0.05);
  });

test("版本標明角色，且沒有重新播放導覽", async ({ app }) => {
  await nav(app, "關於");
  await expect(app.locator(".stack dt")).toHaveText(["後端（資料處理）", "桌面框架（視窗）", "前端（UI 畫面）"]);
  await expect(app.locator(".stack dd")).toHaveText(["Rust 1.99.1", "Tauri 2.13.1", /^React \d+\.\d+\.\d+$/]);
  await expect(app.locator(".about").getByRole("button", { name: /導覽/ })).toHaveCount(0);
});

for (const theme of ["dark", "light", "tiffany", "rainbow", "christmas"]) {
  test(`版本與「最新」標籤看得清楚 ${theme}`, async ({ app }) => {
    await app.clock.setFixedTime(new Date(2026, 11, 25)); // 紅白聖誕只在 12 月出現
    await configure(app, { theme });
    await expect(app.locator("html")).toHaveAttribute("data-theme", theme);

    await nav(app, "關於");
    await expect(app.locator(".chip")).toHaveCount(3);
    for (const chip of await app.locator(".chip").all()) expect(await contrast(chip), (await chip.textContent())!).toBeGreaterThanOrEqual(4.5);

    await nav(app, "設定");
    await app.locator(".cat", { hasText: "更新設置" }).click();
    await app.getByRole("button", { name: "查看" }).click();
    expect(await contrast(app.locator(".changelog .chip")), "最新").toBeGreaterThanOrEqual(4.5);
  });
}

for (const language of ["zh-TW", "zh-CN", "en", "ja", "ko"]) {
  test(`最小視窗與最大字體不橫向跑版 ${language}`, async ({ app }) => {
    await app.setViewportSize({ width: 720, height: 480 });
    for (const fontSize of [14, 24]) {
      await configure(app, { language, fontSize });
      await app.locator(".nav-toggle").click();
      await app.locator(".sidebar button").last().click();
      await expect(app.locator(".about")).toBeVisible();
      const overflow = await app.locator(".about, .about-card, .hero").evaluateAll((els) => els.map((el) => el.scrollWidth - el.clientWidth));
      expect(Math.max(...overflow), `字體 ${fontSize}`).toBeLessThanOrEqual(0);
    }
  });
}
