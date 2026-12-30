import type { Page } from "@playwright/test";
import { box, expect, setClipboard, test } from "./fixtures";

const configure = async (app: Page, settings: object) => {
  await app.evaluate(
    (s) => localStorage.setItem("rustsplitter.settings.v1", JSON.stringify({ tourDone: true, checkUpdatesOnStartup: false, ...s })),
    settings,
  );
  await app.reload();
};
/** 停在通知上，量測時才不會消失。 */
const settle = async (app: Page) => {
  const b = await box(app, ".toast >> nth=-1");
  await app.mouse.move(b.x + 20, b.y + b.height / 2);
  await app.locator(".toast").evaluateAll((els) => Promise.all(els.flatMap((el) => el.getAnimations().map((a) => a.finished))));
};

for (const expanded of [false, true]) {
  for (const toastPosition of ["bottomRight", "topRight", "bottomLeft"]) {
    test(`通知在 ${toastPosition}，不蓋住側邊欄與按鈕（側邊欄${expanded ? "展開" : "收合"}）`, async ({ app }) => {
      await configure(app, { toastPosition });
      if (expanded) await app.locator(".nav-toggle").click();
      await app.getByRole("button", { name: "複製分隔資料" }).click();
      await app.getByRole("button", { name: "清空資料" }).click();
      await expect(app.locator(".toast")).toHaveCount(2);
      await settle(app);
      const [older, newer] = [await box(app, ".toast >> nth=0"), await box(app, ".toast >> nth=1")];
      const [content, buttons] = [await box(app, ".content"), await box(app, ".actions-bar")];
      const right = content.x + content.width;
      if (toastPosition === "bottomLeft") expect(newer.x - content.x).toBeCloseTo(16, 0);
      else expect(right - newer.x - newer.width).toBeCloseTo(16, 0);
      if (toastPosition === "topRight") {
        expect(newer.y).toBeGreaterThanOrEqual(buttons.y + buttons.height);
        expect(older.y).toBeGreaterThan(newer.y);
      } else {
        expect(content.height - newer.y - newer.height).toBeCloseTo(16, 0);
        expect(older.y).toBeLessThan(newer.y);
      }
    });
  }
}

for (const language of ["zh-TW", "zh-CN", "en", "ja", "ko"]) {
  test(`最小視窗、最大字體時通知不超出畫面 ${language}`, async ({ app }) => {
    await configure(app, { language, fontSize: 24, toastPosition: "bottomLeft" });
    await setClipboard(app, "X".repeat(300));
    await app.keyboard.press("Alt+p");
    await app.locator("tbody td.no").click();
    await app.keyboard.press("Delete");
    await expect(app.locator(".toast")).toHaveCount(2);
    await app.setViewportSize({ width: 720, height: 480 });
    await settle(app);
    for (const i of [0, 1]) {
      const [t, x] = [await box(app, `.toast >> nth=${i}`), await box(app, `.toast button >> nth=${i}`)];
      expect(t.y).toBeGreaterThanOrEqual(0);
      expect(t.x + t.width).toBeLessThanOrEqual(720);
      expect(x.x + x.width).toBeLessThanOrEqual(t.x + t.width);
    }
  });
}

test("工具頁隱藏 SQL 只影響當次畫面，設定頁關掉才會記住", async ({ app }) => {
  await app.getByRole("button", { name: "隱藏 SQL 條件" }).click();
  await expect(app.locator("#sql")).toHaveCount(0);
  await app.reload();
  await expect(app.locator("#sql")).toBeVisible();
  await configure(app, { showSqlPanel: false });
  await expect(app.locator("#sql")).toHaveCount(0);
});

test("通知不擋住底下的按鈕，滑鼠停留時不消失", async ({ app }) => {
  await app.getByRole("button", { name: "清空資料" }).click();
  await settle(app);
  await app.waitForTimeout(3500);
  await expect(app.locator(".toast")).toBeVisible();
  const b = await box(app, ".toast");
  const hit = await app.evaluate(([x, y]) => !!document.elementFromPoint(x, y)?.closest(".toast"), [b.x + 20, b.y + b.height / 2]);
  expect(hit).toBe(false);
});
