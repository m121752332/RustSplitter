import type { Page } from "@playwright/test";
import { expect, getClipboard, setClipboard, test } from "./fixtures";

const rows = (page: Page) => page.locator("tbody tr td.value");
const joined = (page: Page) => page.getByRole("textbox", { name: "PIP 分隔資料" });
const sql = (page: Page) => page.getByRole("textbox", { name: "SQL 條件" });
const nav = (page: Page, name: string) => page.locator(".sidebar").getByRole("button", { name, exact: true });

async function paste(page: Page, text: string) {
  await setClipboard(page, text);
  await page.getByRole("button", { name: "資料貼上" }).click();
}

test.describe("工具頁流程", () => {
  test("貼上、追加、複製分隔資料與 SQL、清空", async ({ app }) => {
    await paste(app, "A\nB\nA");
    await expect(rows(app)).toHaveText(["A", "B"]);
    await setClipboard(app, "B\nC");
    await app.getByRole("button", { name: "追加貼上" }).click();
    await expect(app.locator(".toast").last()).toHaveText("已追加 1 筆，略過 1 筆重複");
    await expect(joined(app)).toHaveValue("A|B|C");

    await app.getByRole("button", { name: "複製分隔資料" }).click();
    expect(await getClipboard(app)).toBe("A|B|C");
    await app.getByRole("button", { name: "複製 SQL" }).click();
    expect(await getClipboard(app)).toBe("ima01 IN ('A','B','C')");

    await app.getByRole("button", { name: "清空資料" }).click();
    await expect(rows(app)).toHaveCount(0);
    await expect(sql(app)).toHaveValue("");
  });

  test("Alt+P 貼上、Alt+Shift+P 追加", async ({ app }) => {
    await setClipboard(app, "A");
    await app.keyboard.press("Alt+p");
    await expect(rows(app)).toHaveText(["A"]);
    await setClipboard(app, "B");
    await app.keyboard.press("Alt+Shift+P");
    await expect(rows(app)).toHaveText(["A", "B"]);
  });

  test("直接輸入分隔資料會切進資料表", async ({ app }) => {
    await joined(app).fill("X|Y|Z");
    await expect(rows(app)).toHaveText(["X", "Y", "Z"]);
  });

  test("雙擊編輯、Insert 插入、Delete 刪除", async ({ app }) => {
    await paste(app, "A\nB");
    await rows(app).first().dblclick();
    await app.locator("tbody input").fill("A1");
    await app.keyboard.press("Enter");
    await expect(rows(app)).toHaveText(["A1", "B"]);

    await rows(app).first().click();
    await app.keyboard.press("Insert");
    await app.keyboard.type("M");
    await app.keyboard.press("Enter");
    await expect(rows(app)).toHaveText(["A1", "M", "B"]);

    await rows(app).nth(1).click();
    await app.keyboard.press("Delete");
    await expect(rows(app)).toHaveText(["A1", "B"]);
  });

  test("分隔符號切換會重串資料", async ({ app }) => {
    await paste(app, "A\nB");
    await app.getByRole("combobox", { name: "分隔符號" }).selectOption("comma");
    await expect(joined(app)).toHaveValue("A,B");
  });

  test("分隔條可用方向鍵調整、雙擊復原", async ({ app }) => {
    const width = async () => (await app.locator(".pane.left").boundingBox())!.width;
    const before = await width();
    const bar = app.getByRole("separator", { name: "調整左右欄寬度" });
    await bar.focus();
    await app.keyboard.press("ArrowRight");
    await app.keyboard.press("ArrowRight");
    expect((await width()) - before).toBeCloseTo(32, 0);
    await bar.dblclick();
    expect(await width()).toBeCloseTo(before, 0);
  });
});

test.describe("導覽列、設定與說明", () => {
  test("F1、Ctrl+,、Esc 切換頁面", async ({ app }) => {
    await app.keyboard.press("F1");
    await expect(app.getByRole("heading", { level: 1, name: "說明" })).toBeVisible();
    await app.keyboard.press("Control+,");
    await expect(app.getByRole("heading", { level: 1, name: "設定" })).toBeVisible();
    await app.keyboard.press("Escape");
    await expect(joined(app)).toBeVisible();
  });

  test("切換語言與主題，重開後保留", async ({ app }) => {
    await app.getByRole("combobox", { name: "主題" }).selectOption("dark");
    await app.getByRole("combobox", { name: "語言" }).selectOption("en");
    await app.reload();
    await expect(app.locator("html")).toHaveAttribute("data-theme", "dark");
    await expect(app.locator("html")).toHaveAttribute("lang", "en");
  });

  test("恢復預設值有 toast", async ({ app }) => {
    await nav(app, "設定").click();
    await app.locator(".cat").first().click();
    await app.getByRole("button", { name: "全部恢復預設" }).click();
    await expect(app.locator(".toast")).toHaveText("已恢復預設值");
  });

  test("首次啟動顯示導覽，完成後不再出現", async ({ app }) => {
    await app.evaluate(() => localStorage.setItem("rustsplitter.settings.v1", '{"checkUpdatesOnStartup":false}'));
    await app.reload();
    const tour = app.getByRole("dialog", { name: "使用導覽" });
    for (let step = 0; step < 11; step++) await tour.getByRole("button", { name: "下一步" }).click();
    await tour.getByRole("button", { name: "開始使用" }).click();
    await app.reload();
    await expect(joined(app)).toBeVisible();
    await expect(tour).toHaveCount(0);
  });

  test("切到別頁再回來，工具頁資料還在", async ({ app }) => {
    await setClipboard(app, "A\nB");
    await app.keyboard.press("Alt+p");
    const rows = app.locator(".tool tbody tr");
    await expect(rows).toHaveCount(2);
    for (const name of ["說明", "設定", "關於"]) {
      await nav(app, name).click();
      await expect(app.locator(".tool")).toBeHidden();
    }
    // 在別頁按 Alt+P 不會動到資料。
    await setClipboard(app, "X");
    await app.keyboard.press("Alt+p");
    await nav(app, "工具").click();
    await expect(rows).toHaveCount(2);
    await expect(joined(app)).toHaveValue("A|B");
  });

  test("改了預設分隔符號，回工具頁直接套用到現有資料", async ({ app }) => {
    await setClipboard(app, "A\nB");
    await app.keyboard.press("Alt+p");
    await nav(app, "設定").click();
    await app.locator(".cat", { hasText: "預設分隔符號" }).click();
    await app.getByRole("combobox", { name: "預設分隔符號" }).selectOption("comma");
    await nav(app, "工具").click();
    await expect(joined(app)).toHaveValue("A,B");
  });

  test("說明頁目錄跳到章節，常見問題可展開", async ({ app }) => {
    await app.keyboard.press("F1");
    const help = app.locator(".help");
    await help.getByRole("link", { name: "快捷鍵與設定" }).click();
    await expect(help.getByRole("heading", { name: "快捷鍵與設定" })).toBeInViewport();
    const answer = help.getByText("Oracle 的單一 IN 清單最多 1000 個值");
    await expect(answer).toBeHidden();
    await help.getByText("超過 1000 筆").click();
    await expect(answer).toBeVisible();
  });

  for (const language of ["zh-TW", "en", "ja", "ko"]) {
    test(`設定、說明與關於頁不橫向跑版 ${language}`, async ({ app }) => {
      await app.setViewportSize({ width: 720, height: 480 });
      await app.evaluate(
        (l) =>
          localStorage.setItem(
            "rustsplitter.settings.v1",
            JSON.stringify({ tourDone: true, checkUpdatesOnStartup: false, language: l }),
          ),
        language,
      );
      await app.reload();
      await app.locator(".nav-toggle").click();
      const overflow = () => app.locator(".content").evaluate((el) => el.scrollWidth - el.clientWidth);

      await app.keyboard.press("F1");
      await expect(app.locator(".help")).toBeVisible();
      expect(await overflow(), "說明").toBeLessThanOrEqual(0);
      await app.keyboard.press("Control+,");
      await expect(app.locator(".settings")).toBeVisible();
      expect(await overflow(), "設定首頁").toBeLessThanOrEqual(0);
      for (let i = 0; i < 6; i++) {
        await app.locator(".cat").nth(i).click();
        expect(await overflow(), `設定分類 ${i}`).toBeLessThanOrEqual(0);
        await app.locator(".back").click();
      }
      await app.locator(".sidebar button").last().click();
      await expect(app.locator(".about")).toBeVisible();
      expect(await overflow(), "關於").toBeLessThanOrEqual(0);
    });
  }
});
