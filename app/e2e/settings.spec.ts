import { expect, test } from "./fixtures";

const LANGUAGES = ["zh-TW", "zh-CN", "en", "ja", "ko"];

for (const language of LANGUAGES) {
  test(`分類卡片的摘要在最小視窗與最大字體不跑版 ${language}`, async ({ app }) => {
    await app.evaluate(
      (s) => localStorage.setItem("rustsplitter.settings.v1", JSON.stringify(s)),
      { tourDone: true, checkUpdatesOnStartup: false, language, fontSize: 24, font: "ExtremelyLongFontFamilyNameWithoutAnySpaces", column: "a_very_long_column_name_without_spaces_001" },
    );
    await app.reload();
    await app.setViewportSize({ width: 720, height: 480 });
    await app.keyboard.press("Control+,");
    const spill = await app.locator(".cat").evaluateAll((cards) =>
      cards.flatMap((c) => [...c.querySelectorAll("*")].filter((el) => el.getBoundingClientRect().right > c.getBoundingClientRect().right).map((el) => el.textContent)),
    );
    expect(spill).toEqual([]);
    await app.keyboard.press("F1");
    await app.locator(".help").waitFor();
    expect(await app.locator(".content").evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(0);
  });
}

test("字體大小預設展開，展開與收合有動畫，收合後 Tab 跳過內容", async ({ app }) => {
  await app.keyboard.press("Control+,");
  await app.locator(".cat").nth(1).click();
  const header = app.getByRole("button", { name: /^字體大小/ });
  const body = app.locator(".expander-body");
  const height = () => body.evaluate((el) => el.getBoundingClientRect().height);
  expect(await height()).toBeGreaterThan(40);
  await header.click();
  expect(await body.evaluate((el) => el.getAnimations().length)).toBeGreaterThan(0);
  await expect.poll(height).toBe(0);
  await header.click();
  await expect.poll(height).toBeGreaterThan(40);
  await header.click();
  await expect.poll(height).toBe(0);
  await expect(body).toBeHidden();
  await header.focus();
  await app.keyboard.press("Tab");
  expect(await body.evaluate((el) => el.contains(document.activeElement))).toBe(false);
});

test("減少動態效果時直接收合", async ({ app }) => {
  await app.emulateMedia({ reducedMotion: "reduce" });
  await app.keyboard.press("Control+,");
  await app.locator(".cat").nth(1).click();
  await app.getByRole("button", { name: /^字體大小/ }).click();
  expect(await app.locator(".expander-body").evaluate((el) => el.getAnimations().length)).toBe(0);
});

test("換分類時從最上面開始顯示，Alt+← 返回", async ({ app }) => {
  await app.setViewportSize({ width: 720, height: 480 });
  await app.keyboard.press("Control+,");
  const content = app.locator(".content");
  await content.evaluate((el) => (el.scrollTop = el.scrollHeight));
  await app.locator(".cat").nth(2).click();
  expect(await content.evaluate((el) => el.scrollTop)).toBe(0);
  await app.keyboard.press("Alt+ArrowLeft");
  await expect(app.locator(".cat")).toHaveCount(6);
});

test("用瀏覽器開啟的說明套用目前的主題，外觀和程式內一致", async ({ app, context }) => {
  await app.evaluate(() =>
    localStorage.setItem("rustsplitter.settings.v1", JSON.stringify({ tourDone: true, checkUpdatesOnStartup: false, theme: "dark", fontSize: 18, helpViewer: "browser" })),
  );
  await app.reload();
  await app.locator(".shell").waitFor();
  await app.keyboard.press("F1");
  await expect.poll(() => app.evaluate(() => typeof (window as any).__helpHtml)).toBe("string");
  await expect(app.locator(".help")).toHaveCount(0);
  const html = await app.evaluate(() => (window as any).__helpHtml as string);
  const page = await context.newPage();
  await page.setContent(html);
  const styles = (p: typeof app) =>
    p.evaluate(() =>
      [".help h1", ".help kbd", ".help td", ".help .tip", ".help .mock-side", ".help .sql", ".help .icon"].map((s) => {
        const c = getComputedStyle(document.querySelector(s)!);
        return [s, c.color, c.backgroundColor, c.fontSize, c.padding, c.borderTopWidth];
      }),
    );
  const outside = await styles(page);
  expect(await page.evaluate(() => getComputedStyle(document.documentElement).backgroundColor)).toBe("rgb(1, 4, 9)");
  await app.evaluate(() => localStorage.setItem("rustsplitter.settings.v1", JSON.stringify({ tourDone: true, checkUpdatesOnStartup: false, theme: "dark", fontSize: 18 })));
  await app.reload();
  await app.locator(".shell").waitFor();
  await app.keyboard.press("F1");
  await app.locator(".help").waitFor();
  expect(outside).toEqual(await styles(app));
});
