import type { Page } from "@playwright/test";
import { expect, test } from "./fixtures";

/** 列出超出所在欄位右緣的元素；外層出現橫向捲軸也算。 */
const overflows = (page: Page) =>
  page.evaluate(() => {
    const bad: string[] = [];
    const content = document.querySelector(".content")!;
    if (content.scrollWidth > content.clientWidth) bad.push(`橫向捲軸 +${content.scrollWidth - content.clientWidth}px`);
    for (const pane of document.querySelectorAll(".pane, .toolbar")) {
      const edge = pane.getBoundingClientRect().right;
      for (const el of pane.querySelectorAll("button, textarea, select, table, h2")) {
        const over = el.getBoundingClientRect().right - edge;
        if (over > 0.5) bad.push(`${el.tagName} "${el.textContent?.trim().slice(0, 20)}" +${Math.round(over)}px`);
      }
    }
    return bad;
  });

for (const language of ["zh-TW", "zh-CN", "en", "ja", "ko"]) {
  for (const leftWidth of [0, 220, 5000]) {
    test(`不橫向跑版 ${language} leftWidth=${leftWidth}`, async ({ app }) => {
      await app.evaluate(
        (s) => localStorage.setItem("rustsplitter.settings.v1", JSON.stringify(s)),
        { tourDone: true, checkUpdatesOnStartup: false, language, leftWidth },
      );
      await app.reload();
      for (const width of [720, 1000]) {
        await app.setViewportSize({ width, height: 640 });
        expect(await overflows(app), `寬度 ${width}`).toEqual([]);
        // 側邊欄展開時可用空間更小。
        await app.locator(".nav-toggle").click();
        expect(await overflows(app), `寬度 ${width}（側邊欄展開）`).toEqual([]);
        await app.locator(".nav-toggle").click();
      }
    });
  }
}
