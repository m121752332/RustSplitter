import { expect, test } from "./fixtures";

for (const language of ["zh-TW", "zh-CN", "en", "ja", "ko"]) {
  test(`一般設定在最小視窗、最大字體時不跑版 ${language}`, async ({ app }) => {
    await app.setViewportSize({ width: 720, height: 480 });
    await app.evaluate(
      (l) =>
        localStorage.setItem(
          "rustsplitter.settings.v1",
          JSON.stringify({ tourDone: true, checkUpdatesOnStartup: false, language: l, fontSize: 24 }),
        ),
      language,
    );
    await app.reload();
    // 等監聽器掛上才能按快捷鍵。
    await app.locator(".shell").waitFor();
    await app.keyboard.press("Control+2");
    await app.getByRole("main").getByRole("button").first().click();
    const tray = app.getByRole("switch").first();
    await expect(tray).toBeInViewport({ ratio: 1 });
    expect(await app.locator(".content").evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(0);
  });
}

test("工作列常駐可以開關，重新載入後仍記得", async ({ app }) => {
  await app.keyboard.press("Control+2");
  await app.getByRole("main").getByRole("button", { name: /^一般/ }).click();
  const tray = app.getByRole("switch", { name: "工作列常駐" });
  const before = await tray.isChecked();
  await tray.click();
  await app.reload();
  // 等監聽器掛上才能按快捷鍵。
  await app.locator(".shell").waitFor();
  await app.keyboard.press("Control+2");
  await app.getByRole("main").getByRole("button", { name: /^一般/ }).click();
  await expect(tray).toBeChecked({ checked: !before });
});
