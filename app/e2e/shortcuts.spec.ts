import type { Page } from "@playwright/test";
import { expect, getClipboard, setClipboard, test } from "./fixtures";

const item = (app: Page, name: string) => app.locator(".shortcuts li", { has: app.locator(".shortcut-name", { hasText: name }) });

test("貼上、編輯、插入、刪除、複製 SQL 全程用鍵盤", async ({ app }) => {
  await setClipboard(app, "A\nB");
  await app.keyboard.press("Control+Shift+V");
  const rows = app.locator(".tool tbody tr");
  await expect(rows).toHaveCount(2);
  await rows.first().locator("td.value").click();
  await app.keyboard.press("F2");
  await app.keyboard.type("1");
  await app.keyboard.press("Enter");
  await expect(rows.first()).toContainText("A1");
  await rows.first().locator("td.value").click();
  await app.keyboard.press("Insert");
  await app.keyboard.type("C");
  await app.keyboard.press("Enter");
  await expect(rows).toHaveCount(3);
  await rows.nth(1).locator("td.value").click();
  await app.keyboard.press("Delete");
  await expect(rows).toHaveCount(2);
  await app.keyboard.press("Alt+s");
  expect(await getClipboard(app)).toBe("ima01 IN ('A1','B')");
  await app.keyboard.press("Control+Shift+Delete");
  await expect(rows).toHaveCount(0);
});

test("自訂的按鍵重新開啟後仍有效", async ({ app }) => {
  await app.getByRole("button", { name: "鍵盤快捷鍵" }).click();
  await item(app, "展開／收合側邊欄").getByRole("button", { name: /^修改/ }).click();
  await app.keyboard.press("Control+Shift+L");
  await expect(item(app, "展開／收合側邊欄")).toContainText("CtrlShiftL");
  await app.reload();
  await app.locator(".shell").waitFor();
  await app.keyboard.press("Control+b");
  await expect(app.locator(".shell")).toHaveClass(/collapsed/);
  await app.keyboard.press("Control+Shift+L");
  await expect(app.locator(".shell")).not.toHaveClass(/collapsed/);
});

for (const language of ["zh-TW", "en", "ja", "ko"]) {
  test(`最小視窗、最大字體下修改中也不橫向跑版 ${language}`, async ({ app }) => {
    await app.evaluate(
      (l) => localStorage.setItem("rustsplitter.settings.v1", JSON.stringify({ tourDone: true, checkUpdatesOnStartup: false, fontSize: 24, language: l })),
      language,
    );
    await app.reload();
    await app.setViewportSize({ width: 720, height: 480 });
    await app.keyboard.press("Control+/");
    const overflow = () => app.locator(".content").evaluate((el) => el.scrollWidth - el.clientWidth);
    // 第 4 項是複製 SQL：先按保留鍵看錯誤，再按重複的看詢問。
    await app.locator(".shortcuts li").nth(3).locator("button").last().click();
    await app.keyboard.press("Control+c");
    await expect(app.locator(".shortcuts .error")).toBeVisible();
    expect(await overflow()).toBeLessThanOrEqual(0);
    await app.keyboard.press("Alt+p");
    await expect(app.locator(".shortcuts [role=alert]")).toBeVisible();
    expect(await overflow()).toBeLessThanOrEqual(0);
  });
}
