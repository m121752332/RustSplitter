import type { Page } from "@playwright/test";
import { box, expect, setClipboard, test } from "./fixtures";

const configure = async (app: Page, settings: object) => {
  await app.evaluate(
    (s) => localStorage.setItem("rustsplitter.settings.v1", JSON.stringify({ tourDone: true, checkUpdatesOnStartup: false, ...s })),
    settings,
  );
  await app.reload();
  await app.locator(".shell").waitFor();
};

const paste = async (app: Page) => {
  await setClipboard(app, Array.from({ length: 60 }, (_, i) => `A${i}`).join("\n"));
  await app.keyboard.press("Alt+p");
  await expect(app.locator("tbody tr")).toHaveCount(60);
};

test("精簡讓版面明顯更緊湊，字級不變", async ({ app }) => {
  const measure = async () => {
    await paste(app);
    return {
      row: (await box(app, "tbody tr:first-child")).height,
      sidebar: (await box(app, ".sidebar")).width,
      toolbar: (await box(app, ".toolbar")).height,
      grid: (await box(app, ".grid")).height,
      font: await app.locator("td.value").first().evaluate((el) => getComputedStyle(el).fontSize),
    };
  };
  const normal = await measure();
  await configure(app, { density: "compact" });
  const compact = await measure();
  expect(compact.font).toBe(normal.font);
  expect(compact.sidebar).toBeLessThan(normal.sidebar);
  expect(compact.toolbar).toBeLessThan(normal.toolbar * 0.8);
  // 同一個視窗看得到的筆數至少多三成。
  expect(compact.grid / compact.row).toBeGreaterThan((normal.grid / normal.row) * 1.3);
});

test("設定頁切換後立即生效，重開後保留", async ({ app }) => {
  const cat = async () => (await box(app, ".cat:first-child")).height;
  await app.keyboard.press("Control+,");
  const before = await cat();
  await app.getByRole("button", { name: /^使用者介面/ }).click();
  await app.getByRole("combobox", { name: "版面配置密度" }).selectOption({ label: "精簡" });
  await app.locator(".back").click();
  await expect(app.locator(".cat").nth(1)).toContainText("版面配置密度 精簡");
  expect(await cat()).toBeLessThan(before * 0.8);
  await app.reload();
  await expect(app.locator("html")).toHaveAttribute("data-density", "compact");
});

test("精簡時「新增一筆」仍緊接資料表下緣", async ({ app }) => {
  await configure(app, { density: "compact" });
  const [grid, add] = [await box(app, ".grid"), await box(app, ".add-row")];
  expect(Math.abs(grid.y + grid.height - add.y)).toBeLessThanOrEqual(1);
});

for (const language of ["zh-TW", "zh-CN", "en", "ja", "ko"]) {
  for (const fontSize of [10, 24]) {
    test(`精簡不橫向跑版 ${language} 字體 ${fontSize}`, async ({ app }) => {
      await configure(app, { language, fontSize, density: "compact" });
      await app.setViewportSize({ width: 720, height: 480 });
      const overflow = () => app.locator(".content").evaluate((el) => el.scrollWidth - el.clientWidth);
      expect(await overflow(), "工具").toBeLessThanOrEqual(0);
      await app.keyboard.press("Control+,");
      const count = await app.locator(".cat").count();
      for (let i = 0; i < count; i++) {
        await app.locator(".cat").nth(i).click();
        expect(await overflow(), `設定分類 ${i}`).toBeLessThanOrEqual(0);
        await app.locator(".back").click();
      }
      await app.keyboard.press("F1");
      await expect(app.locator(".help")).toBeVisible();
      expect(await overflow(), "說明").toBeLessThanOrEqual(0);
      await app.keyboard.press("Control+5");
      await expect(app.locator(".about")).toBeVisible();
      expect(await overflow(), "關於").toBeLessThanOrEqual(0);
    });
  }
}

for (const joinedPercent of [25, 75]) {
  test(`精簡時展開 SQL 選項，SQL 不被切掉 分隔 ${joinedPercent}%`, async ({ app }) => {
    await configure(app, { density: "compact", joinedPercent });
    await app.setViewportSize({ width: 720, height: 480 });
    await app.getByRole("button", { name: "SQL 選項" }).click();
    const [pane, sql] = [await box(app, ".pane.left"), await box(app, "#sql")];
    expect(sql.height).toBeGreaterThanOrEqual(40);
    expect(sql.y + sql.height).toBeLessThanOrEqual(pane.y + pane.height);
  });
}

test("精簡時通知也變矮，不超出內容區", async ({ app }) => {
  await configure(app, { density: "compact" });
  await app.getByRole("button", { name: "清空資料" }).click();
  await app.locator(".toast").evaluate((el) => Promise.all(el.getAnimations().map((a) => a.finished)));
  const [toast, content] = [await box(app, ".toast"), await box(app, ".content")];
  expect(toast.height).toBeLessThan(40);
  expect(toast.x + toast.width).toBeLessThanOrEqual(content.x + content.width);
  expect(toast.y + toast.height).toBeLessThanOrEqual(content.y + content.height);
});

test("精簡加最大字體時，導覽 12 步與更新視窗都不超出最小視窗", async ({ app }) => {
  const fits = (selector: string) =>
    app.locator(selector).evaluate((el) => {
      const r = el.getBoundingClientRect();
      return r.left >= 0 && r.top >= 0 && r.right <= innerWidth && r.bottom <= innerHeight && el.scrollWidth <= el.clientWidth;
    });
  await app.setViewportSize({ width: 720, height: 480 });
  await app.emulateMedia({ reducedMotion: "reduce" });
  await configure(app, { density: "compact", fontSize: 24, tourDone: false });
  for (let step = 1; step <= 12; step++) {
    await expect(app.locator(".tour > small")).toHaveText(`${step} / 12`);
    expect(await fits(".tour"), `第 ${step} 步說明卡`).toBe(true);
    await expect(app.locator(".tour button.primary"), `第 ${step} 步按鈕`).toBeInViewport({ ratio: 1 });
    await app.keyboard.press("ArrowRight");
  }

  await app.addInitScript(() =>
    Object.assign(window, { __update: { rid: 1, currentVersion: "0.0.0", version: "9.9.9", body: "- 更新內容\n".repeat(12), rawJson: {} } }),
  );
  await configure(app, { density: "compact", fontSize: 24, checkUpdatesOnStartup: true });
  await expect(app.locator(".modal.update")).toBeVisible();
  expect(await fits(".modal.update"), "更新視窗").toBe(true);
});

for (const language of ["zh-TW", "en"]) {
  for (const fontSize of [14, 24]) {
    test(`精簡時 SQL 提醒與選項都出現，SQL 不被切掉 ${language} 字體 ${fontSize}`, async ({ app }) => {
      await configure(app, { density: "compact", language, fontSize, column: "", chunkSize: 1, unquoteNumbers: true });
      await app.setViewportSize({ width: 720, height: 480 });
      await setClipboard(app, "A1\nB2\nC3");
      await app.keyboard.press("Alt+p");
      await expect(app.locator(".sql-notes p")).toHaveCount(3);
      await app.locator('.sql-block [aria-expanded="false"]').click();
      const left = app.locator(".pane.left");
      const [joined, block, notes] = [await box(app, "#joined"), await box(app, ".sql-block"), await box(app, ".sql-notes")];
      expect(joined.y + joined.height).toBeLessThanOrEqual(block.y);
      expect(notes.height).toBeGreaterThanOrEqual(20);
      // 最大字體放不下時，左欄可以捲到底。
      if (fontSize > 14) await left.evaluate((el) => el.scrollTo(0, el.scrollHeight));
      const [pane, sql] = [await box(app, ".pane.left"), await box(app, "#sql")];
      expect(sql.height).toBeGreaterThanOrEqual(40);
      expect(sql.y + sql.height).toBeLessThanOrEqual(pane.y + pane.height);
      expect(await left.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(0);
    });
  }
}
