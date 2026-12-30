import type { Page } from "@playwright/test";
import { box, expect, setClipboard, test } from "./fixtures";

const WINDOWS = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36";
const MAC = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko)";

const configure = async (app: Page, settings: object = {}) => {
  await app.evaluate(
    (s) =>
      localStorage.setItem(
        "rustsplitter.settings.v1",
        JSON.stringify({ tourDone: true, checkUpdatesOnStartup: false, compactTitleBar: true, ...s }),
      ),
    settings,
  );
  await app.reload();
  await app.locator(".titlebar").waitFor();
};
const calls = (app: Page, cmd: string) =>
  app.evaluate((c) => (window as any).__windowCalls.filter((x: any[]) => x[0] === c).map((x: any[]) => x[1]), cmd);

test("沒有開啟時版面不變，也不留空白", async ({ app }) => {
  await expect(app.locator(".titlebar")).toHaveCount(0);
  expect((await box(app, ".sidebar")).y).toBe(0);
  expect((await box(app, ".content")).height).toBe(640);
});

for (const language of ["zh-TW", "zh-CN", "en", "ja", "ko"]) {
  for (const fontSize of [14, 24]) {
    test(`最小視窗、字體 ${fontSize} 時標題列、側邊欄與內容不重疊、不跑版 ${language}`, async ({ app }) => {
      await configure(app, { language, fontSize });
      await app.setViewportSize({ width: 720, height: 480 });
      const [bar, side, content] = [await box(app, ".titlebar"), await box(app, ".sidebar"), await box(app, ".content")];
      expect(bar).toEqual({ x: 0, y: 0, width: 720, height: 36 });
      for (const b of [side, content]) {
        expect(b.y).toBe(36);
        expect(b.y + b.height).toBe(480);
      }
      const last = await box(app, ".sidebar button >> nth=-1");
      expect(last.y + last.height).toBeLessThanOrEqual(480);
      const close = await box(app, ".window-btn.close");
      expect(close.x + close.width).toBe(720);
      const overflow = () => app.locator(".content").evaluate((el) => el.scrollWidth - el.clientWidth);
      expect(await overflow(), "工具").toBeLessThanOrEqual(0);
      await app.keyboard.press("Control+,");
      await app.locator(".cat").first().click();
      expect(await overflow(), "一般設定").toBeLessThanOrEqual(0);
    });
  }
}

for (const fontSize of [10, 24]) {
  test(`精簡密度的標題列較矮，開關和側邊欄同寬，不重疊 字體 ${fontSize}`, async ({ app }) => {
    await configure(app, { density: "compact", fontSize });
    await app.setViewportSize({ width: 720, height: 480 });
    const [bar, side, content] = [await box(app, ".titlebar"), await box(app, ".sidebar"), await box(app, ".content")];
    expect(bar).toEqual({ x: 0, y: 0, width: 720, height: 30 });
    expect(side.y).toBe(30);
    expect(content.y).toBe(30);
    expect((await box(app, ".titlebar .nav-toggle")).width).toBe(side.width);
    expect((await box(app, ".window-btn.close")).height).toBe(30);
    expect(await app.locator(".content").evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(0);
  });
}

test("視窗很矮時 SQL 內容仍在畫面內", async ({ app }) => {
  await configure(app);
  for (const height of [480, 600, 620, 640]) {
    await app.setViewportSize({ width: 720, height });
    const sql = await box(app, "#sql");
    expect(sql.height, `高度 ${height}`).toBeGreaterThanOrEqual(40);
    expect(sql.y + sql.height, `高度 ${height}`).toBeLessThanOrEqual(height);
  }
});

test("右上通知在按鈕下方，間距和沒有標題列時一樣", async ({ app }) => {
  await configure(app, { toastPosition: "topRight" });
  await app.getByRole("button", { name: "清空資料" }).click();
  const [toast, buttons] = [await box(app, ".toast"), await box(app, ".actions-bar")];
  expect(toast.y - buttons.y - buttons.height).toBeCloseTo(8, 0);
});

test("開發者工具在最下面，不蓋住標題列", async ({ app }) => {
  await configure(app, { devMode: true });
  await app.keyboard.press("F12");
  const [bar, content, dev] = [await box(app, ".titlebar"), await box(app, ".content"), await box(app, ".devpanel")];
  expect(content.y).toBe(bar.height);
  expect(content.y + content.height).toBeLessThanOrEqual(dev.y + 0.5);
  expect(dev.y + dev.height).toBeCloseTo(640, 0);
});

test("開著對話框時仍可關閉視窗", async ({ app }) => {
  await configure(app);
  await setClipboard(app, "A\nB");
  await app.keyboard.press("Control+,");
  await app.locator(".cat").nth(5).click();
  await app.getByRole("button", { name: "查看" }).click();
  await expect(app.locator(".modal")).toBeVisible();
  await app.locator(".window-btn.close").click();
  expect(await calls(app, "plugin:window|close")).toHaveLength(1);
});

test("最小視窗、最大字體時，導覽說明卡與更新視窗不被標題列蓋住", async ({ app }) => {
  await app.setViewportSize({ width: 720, height: 480 });
  await app.emulateMedia({ reducedMotion: "reduce" });
  await configure(app, { tourDone: false, fontSize: 24 });
  for (let step = 1; step <= 12; step++) {
    await expect(app.locator(".tour > small")).toHaveText(`${step} / 12`);
    const card = await box(app, ".tour");
    expect(card.y, `第 ${step} 步`).toBeGreaterThanOrEqual(36);
    expect(card.y + card.height, `第 ${step} 步`).toBeLessThanOrEqual(480);
    if (step === 3) {
      const [ring, target] = [await box(app, ".tour-ring"), await box(app, '[data-tour="paste"]')];
      expect(ring.y).toBeCloseTo(target.y - 6, 0);
      expect(ring.x).toBeCloseTo(target.x - 6, 0);
    }
    await app.keyboard.press("ArrowRight");
  }
  const update = { rid: 1, currentVersion: "0.0.0", version: "9.9.9", date: "2026-12-30T04:00:00Z", body: "- 項目\n".repeat(20), rawJson: {} };
  await app.addInitScript((u) => ((window as any).__update = u), update);
  await configure(app, { checkUpdatesOnStartup: true, fontSize: 24 });
  const dialog = await box(app, ".modal.update");
  expect(dialog.y).toBeGreaterThanOrEqual(36);
  expect(dialog.y + dialog.height).toBeLessThanOrEqual(480);
});

test("Linux 從右下角拖曳可以縮放視窗", async ({ app }) => {
  await configure(app);
  await app.mouse.move(998, 638);
  await app.mouse.down();
  await app.mouse.up();
  expect(await calls(app, "plugin:window|start_resize_dragging")).toEqual([{ label: "main", value: "SouthEast" }]);
});

test("Linux 拖曳空白處移動視窗，連按兩下最大化，單擊沒有動作", async ({ app }) => {
  await configure(app);
  await app.mouse.click(400, 15);
  await app.mouse.dblclick(600, 15);
  expect(await calls(app, "plugin:window|start_dragging")).toHaveLength(0);
  expect(await calls(app, "plugin:window|toggle_maximize")).toHaveLength(1);
  await app.mouse.move(400, 15);
  await app.mouse.down();
  await app.mouse.move(420, 15, { steps: 4 });
  expect(await calls(app, "plugin:window|start_dragging")).toHaveLength(1);
});

for (const scale of [1, 1.25, 1.5]) {
  test.describe(`Windows 縮放 ${scale}`, () => {
    test.use({ userAgent: WINDOWS, deviceScaleFactor: scale });
    test("回報的最大化按鈕位置和畫面一致，視窗變寬時更新", async ({ app }) => {
      await configure(app);
      await expect(app.locator(".resize-edge")).toHaveCount(0);
      for (const width of [1000, 803]) {
        await app.setViewportSize({ width, height: 640 });
        const b = await box(app, ".window-btn >> nth=1");
        const x = Math.round(b.x * scale);
        const expected = { x, y: 0, width: Math.round((b.x + b.width) * scale) - x, height: Math.round(36 * scale) };
        await expect.poll(async () => (await calls(app, "set_maximize_button")).at(-1)).toEqual({ bounds: expected });
      }
      // 密度改變只影響高度，也要重新回報。
      await app.evaluate(() => (document.documentElement.dataset.density = "compact"));
      await expect.poll(async () => (await calls(app, "set_maximize_button")).at(-1).bounds.height).toBe(Math.round(30 * scale));
    });
  });
}

test.describe("macOS", () => {
  test.use({ userAgent: MAC });
  test("留出紅黃綠按鈕的位置", async ({ app }) => {
    await configure(app);
    expect((await box(app, ".titlebar")).height).toBe(28);
    expect((await box(app, ".titlebar .nav-toggle")).x).toBe(78);
    await expect(app.locator(".window-btn")).toHaveCount(0);
    await configure(app, { density: "compact" });
    expect((await box(app, ".titlebar")).height).toBe(28);
    expect((await box(app, ".titlebar .nav-toggle")).x).toBe(78);
  });
});
