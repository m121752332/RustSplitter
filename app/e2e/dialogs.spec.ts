import type { Page } from "@playwright/test";
import { expect, test } from "./fixtures";

const LANGUAGES = ["zh-TW", "zh-CN", "en", "ja", "ko"];
const NOTES = [...Array.from({ length: 12 }, (_, i) => `- 第 ${i + 1} 項更新內容，說明稍微長一點，用來確認換行與捲動`), "", "結尾"].join("\n");

async function restart(app: Page, settings: object, init: object = {}) {
  await app.addInitScript((v) => Object.assign(window, v), init);
  await app.evaluate((s) => localStorage.setItem("rustsplitter.settings.v1", JSON.stringify({ tourDone: true, checkUpdatesOnStartup: false, ...s })), settings);
  await app.reload();
  await app.locator(".shell").waitFor();
}

/** 元素完整在視窗內，而且內容沒有橫向捲動。 */
async function fits(app: Page, selector: string) {
  return app.locator(selector).evaluate((el) => {
    const r = el.getBoundingClientRect();
    return r.left >= 0 && r.top >= 0 && r.right <= innerWidth && r.bottom <= innerHeight && el.scrollWidth <= el.clientWidth;
  });
}

test.describe("導覽", () => {
  for (const language of LANGUAGES) {
    for (const fontSize of [14, 24]) {
      test(`12 步在最小視窗都看得到說明，外框對準目標 ${language} ${fontSize}`, async ({ app }) => {
        await app.setViewportSize({ width: 720, height: 480 });
        await app.emulateMedia({ reducedMotion: "reduce" });
        await restart(app, { tourDone: false, language, fontSize });
        for (let step = 1; step <= 12; step++) {
          await expect(app.locator(".tour > small")).toHaveText(`${step} / 12`);
          expect(await fits(app, ".tour"), `第 ${step} 步說明卡`).toBe(true);
          await expect(app.locator(".tour button.primary"), `第 ${step} 步按鈕`).toBeInViewport({ ratio: 1 });
          if (step > 1) {
            const ring = (await app.locator(".tour-ring").boundingBox())!;
            expect(ring.width, `第 ${step} 步外框`).toBeGreaterThan(20);
            expect(ring.height, `第 ${step} 步外框`).toBeGreaterThan(20);
          }
          await app.keyboard.press(step % 2 ? "Space" : "ArrowRight");
        }
        await expect(app.locator(".tour")).toHaveCount(0);
      });
    }
  }

  test("外框框住按鈕；視窗改變大小時跟著移動，底下的按鈕點不到", async ({ app }) => {
    await restart(app, { tourDone: false });
    for (let i = 0; i < 2; i++) await app.keyboard.press("ArrowRight");
    const aligned = async () => {
      const ring = (await app.locator(".tour-ring").boundingBox())!;
      const target = (await app.locator('[data-tour="paste"]').boundingBox())!;
      return Math.max(Math.abs(target.x - 6 - ring.x), Math.abs(target.y - 6 - ring.y), Math.abs(target.width + 12 - ring.width));
    };
    await expect.poll(aligned).toBeLessThan(1);
    await app.setViewportSize({ width: 800, height: 500 });
    await expect.poll(aligned).toBeLessThan(1);

    const paste = (await app.locator('[data-tour="paste"]').boundingBox())!;
    await app.mouse.click(paste.x + 5, paste.y + 5);
    await expect(app.locator(".toast")).toHaveCount(0);
    await expect(app.locator(".tour > small")).toHaveText("3 / 12");
  });
});

test.describe("更新視窗", () => {
  const update = { rid: 1, currentVersion: "0.0.0", version: "9.9.9", date: "2026-12-30T04:00:00Z", body: NOTES, rawJson: {} };

  test("查看內容、取消、重新下載、重新啟動", async ({ app }) => {
    await restart(app, { checkUpdatesOnStartup: true }, { __update: update });
    const dialog = app.getByRole("dialog", { name: "軟體更新" });
    await expect(dialog).toContainText("發現新版本 v9.9.9");
    await expect(dialog).toContainText("87.6 MB");
    await dialog.getByRole("button", { name: "立即更新" }).click();
    await expect(dialog).toContainText("下載中 43.8 MB / 87.6 MB");
    await dialog.getByRole("button", { name: "取消" }).click();
    await dialog.getByRole("button", { name: "立即更新" }).click();
    await expect(dialog).toContainText("50%");
    await app.evaluate(() => (window as any).__finishDownload(true));
    await dialog.getByRole("button", { name: "重新啟動" }).click();
    await expect.poll(() => app.evaluate(() => (window as any).__calls)).toEqual(["update_install", "plugin:process|restart"]);
  });

  for (const language of LANGUAGES) {
    test(`最小視窗加最大字體不跑版 ${language}`, async ({ app }) => {
      await app.setViewportSize({ width: 720, height: 480 });
      await restart(app, { checkUpdatesOnStartup: true, language, fontSize: 24 }, { __update: update });
      const dialog = app.locator(".modal.update");
      await expect(dialog).toContainText("87.6 MB");
      expect(await fits(app, ".modal.update"), "有新版").toBe(true);
      await dialog.locator("button.primary").click();
      await expect(dialog.locator("progress")).toBeVisible();
      expect(await fits(app, ".modal.update"), "下載中").toBe(true);
      const buttons = await dialog.locator(".actions button").last().boundingBox();
      const box = (await dialog.boundingBox())!;
      expect(buttons!.y + buttons!.height).toBeLessThanOrEqual(box.y + box.height);
    });
  }

  test("更新後第一次啟動提示更新完成", async ({ app }) => {
    await restart(app, {}, { __updateResult: { ok: true, version: "9.9.9" } });
    const dialog = app.getByRole("dialog", { name: "更新完成" });
    await expect(dialog).toContainText("已成功更新至 v9.9.9");
    await app.keyboard.press("Enter");
    await expect(dialog).toHaveCount(0);
  });
});

test.describe("聖誕飄雪", () => {
  test.beforeEach(async ({ page }) => page.clock.setFixedTime(new Date(2026, 11, 24)));
  const tops = (app: Page) => app.locator(".flake").evaluateAll((els) => els.map((el) => el.getBoundingClientRect().top));

  test("雪花散落、往下飄，不擋滑鼠", async ({ app }) => {
    await restart(app, { theme: "christmas" });
    await expect(app.locator(".flake")).toHaveCount(12);
    const before = await tops(app);
    expect(Math.max(...before) - Math.min(...before)).toBeGreaterThan(100);
    await expect.poll(async () => (await tops(app)).some((y, i) => y > before[i] + 3)).toBe(true);
    await app.getByRole("combobox", { name: "主題" }).selectOption("light");
    await expect(app.locator(".snow")).toHaveCount(0);
  });

  test("系統關閉動畫時停在原地", async ({ app }) => {
    await app.emulateMedia({ reducedMotion: "reduce" });
    await restart(app, { theme: "christmas" });
    const before = await tops(app);
    await app.waitForTimeout(500);
    expect(await tops(app)).toEqual(before);
  });
});
