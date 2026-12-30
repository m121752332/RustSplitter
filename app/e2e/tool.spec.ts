import { box, expect, getClipboard, setClipboard, test } from "./fixtures";

const SIZES = [
  { width: 1000, height: 640 },
  { width: 720, height: 480 },
  { width: 1600, height: 900 },
];

async function drag(page: import("@playwright/test").Page, name: string, dx: number, dy: number) {
  const b = (await page.getByRole("separator", { name }).boundingBox())!;
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
  await page.mouse.down();
  await page.mouse.move(b.x + b.width / 2 + dx, b.y + b.height / 2 + dy, { steps: 5 });
  await page.mouse.up();
}

for (const size of SIZES) {
  test(`隱藏 SQL 後版面不跑版 ${size.width}x${size.height}`, async ({ app }) => {
    await app.setViewportSize(size);
    await app.getByRole("button", { name: "隱藏 SQL 條件" }).click();

    const pane = await box(app, ".pane.left");
    const head = await box(app, ".sql-block .pane-head");
    const joined = await box(app, "#joined");
    expect(head.y + head.height).toBeLessThanOrEqual(pane.y + pane.height);
    expect(joined.y + joined.height).toBeLessThanOrEqual(head.y);

    await app.getByRole("button", { name: "顯示 SQL 條件" }).click();
    const sql = await box(app, "#sql");
    expect(sql.height).toBeGreaterThanOrEqual(40);
  });
}

test("拖動直向分隔條改變左欄寬度，重開後保留", async ({ app }) => {
  const before = (await box(app, ".pane.left")).width;
  await drag(app, "調整左右欄寬度", 100, 0);
  const after = (await box(app, ".pane.left")).width;
  expect(after - before).toBeGreaterThan(80);
  await app.reload();
  expect(Math.abs((await box(app, ".pane.left")).width - after)).toBeLessThan(3);
});

test("拖動橫向分隔條改變分隔資料與 SQL 的高度", async ({ app }) => {
  const before = (await box(app, ".joined")).height;
  await drag(app, "調整分隔資料與 SQL 高度", 0, 60);
  expect((await box(app, ".joined")).height - before).toBeGreaterThan(40);
});

test("分隔條拖到底仍保留兩側可用空間", async ({ app }) => {
  await drag(app, "調整左右欄寬度", 2000, 0);
  expect((await box(app, ".pane.right")).width).toBeGreaterThanOrEqual(300);
  await drag(app, "調整左右欄寬度", -2000, 0);
  expect((await box(app, ".pane.left")).width).toBeGreaterThanOrEqual(200);
});

test("複製行號與內容，可直接貼到 Excel", async ({ app }) => {
  await setClipboard(app, "A01\nB02");
  await app.getByRole("button", { name: "資料貼上" }).click();
  await app.getByRole("button", { name: "複製行號與內容" }).click();
  expect(await getClipboard(app)).toBe("行號\t資料內容\r\n1\tA01\r\n2\tB02");
  await expect(app.locator(".toast").last()).toHaveText("已複製 2 筆（含行號）");
});

test("只複製資料內容，不含行號與標題列", async ({ app }) => {
  await setClipboard(app, 'A01\n5" 管\n"X"');
  await app.getByRole("button", { name: "資料貼上" }).click();
  await app.getByRole("button", { name: "只複製資料內容" }).click();
  // 開頭是引號的值不加引號的話，Excel 會把它的引號吃掉。
  expect(await getClipboard(app)).toBe('A01\r\n5" 管\r\n"""X"""');
  await expect(app.locator(".toast").last()).toHaveText("已複製 3 筆（不含行號）");

  await setClipboard(app, "");
  await app.keyboard.press("Alt+l");
  expect(await getClipboard(app)).toContain("A01");
});

test("連續新增：每次按 Enter 都捲到新的一列並可直接輸入", async ({ app }) => {
  await app.setViewportSize({ width: 720, height: 480 });
  await app.getByRole("button", { name: /新增一筆/ }).click();
  for (let i = 1; i <= 20; i++) {
    await app.keyboard.type(`N${i}`);
    await app.keyboard.press("Enter");
  }
  const editor = app.getByRole("textbox", { name: "資料內容" });
  await expect(editor).toBeFocused();
  await expect(editor).toBeInViewport({ ratio: 1 });
  await app.keyboard.press("Enter");
  await expect(app.locator("tbody tr")).toHaveCount(20);
  await expect(app.locator("#joined")).toHaveValue(/^N1\|N2\|.*\|N20$/);
});

for (const language of ["zh-TW", "zh-CN", "en", "ja", "ko"]) {
  for (const fontSize of [14, 24]) {
    test(`右欄太窄時按鈕只剩圖示 ${language} 字體 ${fontSize}`, async ({ app }) => {
      await app.setViewportSize({ width: 720, height: 480 });
      await app.evaluate(
        (s) => localStorage.setItem("rustsplitter.settings.v1", JSON.stringify(s)),
        { tourDone: true, checkUpdatesOnStartup: false, language, fontSize, leftWidth: 5000 },
      );
      await app.reload();
      await app.evaluate(() => {
        const internals = (window as any).__TAURI_INTERNALS__;
        const original = internals.invoke;
        internals.invoke = async (cmd: string, args: unknown) => {
          const r = await original(cmd, args);
          return cmd === "paste_text" ? { ...r, duplicates: [{ value: "A", count: 2 }] } : r;
        };
      });
      await setClipboard(app, "A\nA\nB");
      await app.keyboard.press("Alt+p");
      await expect(app.locator(".corner-badge")).toHaveText("1");
      await expect(app.locator(".corner-badge")).toBeVisible();

      const buttons = await app.locator(".actions-bar button").evaluateAll((els) =>
        els.map((el) => ({ top: el.getBoundingClientRect().top, width: el.getBoundingClientRect().width, title: el.getAttribute("title"), text: el.textContent })),
      );
      expect(new Set(buttons.map((b) => b.top)).size, "排成一排").toBe(1);
      for (const b of buttons.slice(1)) {
        expect(b.width).toBeLessThan(50);
        expect(b.title, "提示與讀出的名稱仍有文字").not.toBe("");
        expect(b.text).not.toBe("");
      }
      expect(await app.locator(".grid").evaluate((el) => el.scrollWidth - el.clientWidth), "表頭放得下").toBeLessThanOrEqual(0);

      await app.setViewportSize({ width: 1600, height: 900 });
      await app.locator(".splitter.vertical").dblclick();
      await expect(app.locator(".corner-badge")).toBeHidden();
      expect((await app.locator(".actions-bar button").nth(1).boundingBox())!.width).toBeGreaterThan(50);
    });
  }
}

test("沒有內容可複製時用 toast 提示", async ({ app }) => {
  await app.getByRole("button", { name: "複製分隔資料" }).click();
  await expect(app.locator(".toast")).toHaveText("沒有可複製的內容");
});

test("新增與刪除列有 toast", async ({ app }) => {
  await app.getByRole("button", { name: /新增一筆/ }).click();
  await app.keyboard.type("Z9");
  await app.keyboard.press("Enter");
  await expect(app.locator(".toast").last()).toHaveText("已新增「Z9」");
  await app.keyboard.press("Escape");
  await app.getByRole("button", { name: "移除此筆" }).click();
  await expect(app.locator(".toast").last()).toHaveText("已移除「Z9」");
});

test("剪貼簿讀取失敗時用 toast 提示", async ({ app }) => {
  await app.evaluate(() => {
    const internals = (window as any).__TAURI_INTERNALS__;
    internals.invoke = async () => {
      throw new Error("boom");
    };
  });
  await app.getByRole("button", { name: "資料貼上" }).click();
  await expect(app.locator(".toast")).toContainText("剪貼簿存取失敗");
});

for (const size of SIZES) {
  for (const joinedPercent of [25, 55, 75]) {
    test(`展開 SQL 選項時 SQL 不被切掉 ${size.width}x${size.height} 分隔 ${joinedPercent}%`, async ({ app }) => {
      await app.setViewportSize(size);
      await app.evaluate(
        (s) => localStorage.setItem("rustsplitter.settings.v1", JSON.stringify(s)),
        { tourDone: true, checkUpdatesOnStartup: false, joinedPercent },
      );
      await app.reload();
      await app.getByRole("button", { name: "SQL 選項" }).click();

      const pane = await box(app, ".pane.left");
      const block = await box(app, ".sql-block");
      const options = await box(app, ".sql-options");
      const sql = await box(app, "#sql");
      const joined = await box(app, "#joined");
      expect(sql.height).toBeGreaterThanOrEqual(40);
      expect(joined.height).toBeGreaterThanOrEqual(20);
      expect(options.y + options.height).toBeLessThanOrEqual(sql.y);
      expect(sql.y + sql.height).toBeLessThanOrEqual(block.y + block.height + 0.5);
      expect(block.y + block.height).toBeLessThanOrEqual(pane.y + pane.height);
    });
  }
}

test("toast 可以按 X 立即關閉，只關掉那一則", async ({ app }) => {
  await app.getByRole("button", { name: "複製分隔資料" }).click();
  await app.getByRole("button", { name: "清空資料" }).click();
  await expect(app.locator(".toast")).toHaveCount(2);
  await app.locator(".toast").first().getByRole("button", { name: "關閉通知" }).click();
  // 被關掉的那則會先播放淡出動畫。
  await expect(app.locator(".toast:not(.closing)")).toHaveText("畫面已清理回初始狀態", { timeout: 1000 });
});

test("很長的 toast 不超出視窗，X 仍看得到", async ({ app }) => {
  await setClipboard(app, "X".repeat(300));
  await app.keyboard.press("Alt+p");
  await app.locator("tbody td.no").click();
  await app.keyboard.press("Delete");
  await expect(app.locator(".toast").last()).toContainText("已移除");
  const toast = await box(app, ".toast:last-child");
  const close = await box(app, ".toast:last-child button");
  expect(toast.x).toBeGreaterThanOrEqual(0);
  expect(close.x + close.width).toBeLessThanOrEqual(toast.x + toast.width);
});

// 935 是 Windows 文字大小 107% 時，預設視窗的實際版面寬度。
for (const width of [935, 1000, 1600]) {
  test(`資料表按鈕緊接成一排 寬度 ${width}`, async ({ app }) => {
    await app.setViewportSize({ width, height: 640 });
    const boxes = await app.locator(".actions-bar button").evaluateAll((els) =>
      els.map((el) => {
        const r = el.getBoundingClientRect();
        return { left: r.left, right: r.right, top: r.top };
      }),
    );
    expect(boxes).toHaveLength(4);
    for (let i = 1; i < boxes.length; i++) {
      expect(boxes[i].top).toBe(boxes[0].top);
      expect(boxes[i].left - boxes[i - 1].right).toBeLessThanOrEqual(10);
    }
  });
}

test("滑鼠移到「新增一筆」時變色", async ({ app }) => {
  const add = app.getByRole("button", { name: /新增一筆/ });
  const style = () => add.evaluate((el) => [getComputedStyle(el).color, getComputedStyle(el).backgroundColor]);
  const accent = await app.locator(".pane-head h2").first().evaluate((el) => getComputedStyle(el).color);
  const [, idle] = await style();
  await add.hover();
  const [color, background] = await style();
  expect(color).toBe(accent);
  expect(background).not.toBe(idle);
});

for (const language of ["zh-TW", "zh-CN", "en", "ja", "ko"]) {
  for (const fontSize of [14, 24]) {
    for (const options of [false, true]) {
      test(`SQL 提醒全部出現時 SQL 不被切掉 ${language} 字體 ${fontSize}${options ? " 展開選項" : ""}`, async ({ app }) => {
        await app.setViewportSize({ width: 720, height: 480 });
        await app.evaluate(
          (s) => localStorage.setItem("rustsplitter.settings.v1", JSON.stringify(s)),
          { tourDone: true, checkUpdatesOnStartup: false, language, fontSize, column: "", chunkSize: 1, unquoteNumbers: true },
        );
        await app.reload();
        await setClipboard(app, "A1\nB2\nC3");
        await app.keyboard.press("Alt+p");
        await expect(app.locator(".sql-notes p")).toHaveCount(3);
        if (options) await app.locator('.sql-block [aria-expanded="false"]').click();

        const block = await box(app, ".sql-block");
        const joined = await box(app, "#joined");
        const notes = await box(app, ".sql-notes");
        const sql = await box(app, "#sql");
        expect(joined.height).toBeGreaterThanOrEqual(20);
        expect(notes.height, "至少看得到一行提醒").toBeGreaterThanOrEqual(24);
        expect(notes.y + notes.height).toBeLessThanOrEqual(sql.y);
        expect(sql.height).toBeGreaterThanOrEqual(40);
        expect(joined.y + joined.height, "分隔資料不被 SQL 區塊蓋住").toBeLessThanOrEqual(block.y);
        expect(sql.y + sql.height).toBeLessThanOrEqual(block.y + block.height + 0.5);
        // 一般字體要直接看得到；最大字體放不下時，左欄可以捲到底。
        const left = app.locator(".pane.left");
        if (fontSize > 14) await left.evaluate((el) => el.scrollTo(0, el.scrollHeight));
        const [pane, shown] = [await box(app, ".pane.left"), await box(app, "#sql")];
        expect(shown.y + shown.height).toBeLessThanOrEqual(pane.y + pane.height);
        expect(await left.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(0);
        expect(await app.locator(".content").evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(0);
      });
    }
  }
}
