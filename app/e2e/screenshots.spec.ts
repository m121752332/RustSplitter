import type { Page } from "@playwright/test";
import { box, expect, test } from "./fixtures";

const nav = (app: Page, name: string) => app.locator(".sidebar").getByRole("button", { name, exact: true }).click();
const addShots = (app: Page) =>
  app.evaluate(() => {
    const month = (key: string | null, days: number[]) => ({
      key,
      path: `/s/${key ?? ""}`,
      shots: days.map((d) => {
        const name = `RustSplitter_${key ?? "202601"}${d}_091500.png`;
        return { path: `/s/${key}/${name}`, name, modified: new Date(2026, 11, d, 9, 15).getTime(), size: 48213 };
      }),
    });
    (window as any).__shots = [month("202612", [30, 29, 28, 27, 26, 25]), month("202611", [24, 23]), month(null, [12])];
  });

test("拍截圖時通知不入鏡，拍好的出現在截圖頁最上面", async ({ app }) => {
  await app.getByRole("button", { name: "清空資料" }).click();
  await expect(app.locator(".toast")).toBeVisible();
  await app.keyboard.press("Alt+F5");
  await expect(app.locator(".toast").last()).toContainText("已儲存截圖：RustSplitter_");
  expect(await app.evaluate(() => (window as any).__toastsWhileCapturing)).toBe("hidden");
  await expect(app.locator(".toast-host")).toHaveCSS("visibility", "visible");

  await app.keyboard.press("Control+6");
  await expect(app.locator(".shot-row[aria-level='2']")).toHaveCount(1);
  await expect(app.locator(".shot-preview img")).toBeVisible();
  // 縮圖與預覽是真的解碼成功的圖。
  await expect.poll(() => app.locator(".shots img").evaluateAll((els) => els.map((el) => (el as HTMLImageElement).naturalWidth))).toEqual([240, 1000]);
});

test("刪除單張與整個月份", async ({ app }) => {
  await addShots(app);
  await nav(app, "截圖");
  await app.locator(".shot-tree").focus();
  await app.keyboard.press("Delete");
  await app.getByRole("alertdialog").getByRole("button", { name: "刪除" }).click();
  await expect(app.locator(".shot-row[aria-level='2']")).toHaveCount(5);
  await expect(app.locator(".shot-row[aria-selected='true']")).toContainText("20261229");
  await app.locator(".shot-row", { hasText: "2026/12 ·" }).click();
  await app.getByRole("button", { name: "刪除整個月份" }).click();
  await app.getByRole("alertdialog").getByRole("button", { name: "刪除整個月份" }).click();
  await expect(app.locator(".shot-row[aria-level='1']")).toHaveCount(2);
});

const LAYOUTS = [
  { fontSize: 14, density: "default" },
  { fontSize: 24, density: "default" },
  { fontSize: 24, density: "compact" },
];
for (const language of ["zh-TW", "zh-CN", "en", "ja", "ko"]) {
  for (const { fontSize, density } of LAYOUTS) {
    test(`最小視窗不橫向跑版，預覽與按鈕看得到 ${language} ${fontSize} ${density}`, async ({ app }) => {
      await app.evaluate(
        (s) => localStorage.setItem("rustsplitter.settings.v1", JSON.stringify({ tourDone: true, checkUpdatesOnStartup: false, ...s })),
        { language, fontSize, density, compactTitleBar: density === "compact", screenshotFolder: "/data/" + "very-long-folder-name/".repeat(6) },
      );
      await app.reload();
      await app.locator(".shell").waitFor();
      await app.setViewportSize({ width: 720, height: 480 });
      const overflow = () => app.locator(".content, .shots, .shot-detail, .shot-tree").evaluateAll((els) => Math.max(...els.map((el) => el.scrollWidth - el.clientWidth)));
      await app.locator(".nav-toggle").click();
      await app.keyboard.press("Control+6");
      await expect(app.locator(".shots-empty")).toBeVisible();
      expect(await overflow(), "沒有截圖").toBeLessThanOrEqual(0);

      await addShots(app);
      await app.keyboard.press("Control+1");
      await app.keyboard.press("Control+6");
      await expect(app.locator(".shot-preview img")).toBeVisible();
      expect(await overflow(), "選取截圖").toBeLessThanOrEqual(0);
      const [preview, image] = [await box(app, ".shot-preview"), await box(app, ".shot-preview img")];
      expect(image.y + image.height).toBeLessThanOrEqual(preview.y + preview.height);
      await app.locator(".shot-actions button").last().scrollIntoViewIfNeeded();
      await expect(app.locator(".shot-actions button").last()).toBeInViewport({ ratio: 1 });

      await app.locator(".shot-row").first().click();
      expect(await overflow(), "選取月份").toBeLessThanOrEqual(0);
      await app.locator(".shot-actions button").last().click();
      const modal = await box(app, ".modal");
      expect(modal.x >= 0 && modal.x + modal.width <= 720 && modal.y >= 0 && modal.y + modal.height <= 480).toBe(true);
      await app.keyboard.press("Escape");

      await app.keyboard.press("Control+,");
      await app.locator(".cat").first().click();
      expect(await overflow().catch(() => 0), "設定").toBeLessThanOrEqual(0);
    });
  }
}
