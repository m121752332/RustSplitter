import type { Page } from "@playwright/test";
import { box, expect, setClipboard, test } from "./fixtures";

const configure = async (app: Page, settings: object) => {
  await app.evaluate(
    (s) => localStorage.setItem("rustsplitter.settings.v1", JSON.stringify({ tourDone: true, checkUpdatesOnStartup: false, ...s })),
    settings,
  );
  await app.reload();
};

test("內建字型有載入", async ({ app }) => {
  await app.evaluate(() => document.fonts.ready);
  const loaded = await app.evaluate(() => [...document.fonts].filter((f) => f.status === "loaded").length);
  expect(loaded).toBeGreaterThan(0);
});

for (const language of ["zh-TW", "en", "ja", "ko"]) {
  for (const fontSize of [10, 24]) {
    test(`字體 ${fontSize} 不橫向跑版 ${language}`, async ({ app }) => {
      await configure(app, { language, fontSize });
      await app.setViewportSize({ width: 720, height: 480 });
      const overflow = () => app.locator(".content").evaluate((el) => el.scrollWidth - el.clientWidth);
      expect(await overflow(), "工具").toBeLessThanOrEqual(0);
      await app.keyboard.press("Control+,");
      for (let i = 0; i < 7; i++) {
        await app.locator(".cat").nth(i).click();
        expect(await overflow(), `設定分類 ${i}`).toBeLessThanOrEqual(0);
        await app.locator(".back").click();
      }
    });
  }
}

test("字體大小會縮放整個畫面的文字", async ({ app }) => {
  const size = (s: string) => app.locator(s).first().evaluate((el) => parseFloat(getComputedStyle(el).fontSize));
  const [button, area] = [await size(".toolbar button"), await size("textarea")];
  await configure(app, { fontSize: 20 });
  expect(await size(".toolbar button")).toBeCloseTo((button * 20) / 14, 1);
  expect(await size("textarea")).toBeCloseTo((area * 20) / 14, 1);
});

test("F12 開發者工具：選取元素、不觸發按鈕、面板不蓋住內容", async ({ app }) => {
  await configure(app, { devMode: true });
  await setClipboard(app, "A\nB");
  await app.keyboard.press("F12");
  const panel = app.getByRole("region", { name: "開發者工具" });
  await expect(panel).toBeVisible();
  const [content, dev] = [await box(app, ".content"), await box(app, ".devpanel")];
  expect(content.y + content.height).toBeLessThanOrEqual(dev.y + 0.5);

  await panel.getByRole("button", { name: "選取元素" }).click();
  await app.getByRole("button", { name: "資料貼上" }).click();
  await expect(panel.locator(".dev-props h3").first()).toHaveText("button.success");
  await expect(panel.locator(".dev-node.selected")).toHaveCount(1);
  await expect(app.locator("tbody tr")).toHaveCount(0);

  // 篩選會從全部樣式裡找。
  await panel.getByRole("searchbox", { name: "篩選屬性" }).fill("letter-spacing");
  await expect(panel.getByText("letter-spacing", { exact: true })).toBeVisible();
  await app.keyboard.press("Control+Shift+C");
  await expect(panel.getByRole("button", { name: "選取元素" })).toHaveAttribute("aria-pressed", "true");
  await app.keyboard.press("Escape");
  await expect(panel.getByRole("button", { name: "選取元素" })).toHaveAttribute("aria-pressed", "false");

  // 畫面變動時元素樹跟著更新。
  await app.getByRole("button", { name: "資料貼上" }).click();
  await expect(app.locator("tbody tr")).toHaveCount(2);
  await app.keyboard.press("F12");
  await expect(panel).toHaveCount(0);
});
