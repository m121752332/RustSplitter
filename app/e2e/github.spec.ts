import { expect, test as base, type Page } from "@playwright/test";

// 內建瀏覽器的網頁是 Rust 疊上去的子 WebView，瀏覽器裡看不到；
// 這裡記錄前端送給 Rust 的位置，驗證它和畫面上的框、視窗邊緣對齊。
interface Bounds {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** 假的 Tauri IPC，只模擬內建瀏覽器用到的指令。 */
function fakeTauri() {
  const w = window as any;
  localStorage.setItem("rustsplitter.settings.v1", JSON.stringify({ tourDone: true, checkUpdatesOnStartup: false }));
  w.__browser = { bounds: null, actions: [], opened: [] };
  w.__TAURI_EVENT_PLUGIN_INTERNALS__ = { unregisterListener: () => {} };
  w.__TAURI_INTERNALS__ = {
    transformCallback: () => 0,
    invoke: async (cmd: string, args: any) => {
      switch (cmd) {
        case "browser_open":
        case "browser_set_bounds":
          w.__browser.bounds = args.bounds;
          return;
        case "browser_close":
          w.__browser.bounds = null;
          return;
        case "browser_action":
          w.__browser.actions.push(args.action);
          return;
        case "browser_url":
          return "https://github.com/m121752332/RustSplitter/issues";
        case "plugin:opener|open_url":
          w.__browser.opened.push(args.url);
          return;
        case "screenshot_capture":
          return { path: "/s/a.png", name: "a.png", modified: 0, size: 1 };
        case "set_compact_title_bar":
          return;
        case "tray_set":
        case "plugin:event|listen":
        case "plugin:event|unlisten":
          return 0;
        case "plugin:app|version":
          return "0.0.0";
        case "build_sql":
          return { sql: "", groups: 0, placeholderColumn: false, quotedAll: false };
        default:
          throw new Error(`未模擬的指令：${cmd}`);
      }
    },
  };
}

const test = base.extend<{ github: Page }>({
  github: async ({ page }, use) => {
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await page.addInitScript(fakeTauri);
    await page.goto("/");
    await page.getByRole("navigation").getByRole("button", { name: "GitHub" }).click();
    await page.locator(".browser-host").waitFor();
    await use(page);
    expect(errors).toEqual([]);
  },
});

const sentBounds = (page: Page) => page.evaluate(() => (window as any).__browser.bounds as Bounds | null);

/** 網頁右緣、下緣離視窗邊緣的距離，以及和側邊欄的距離（實體像素）。 */
async function gaps(page: Page) {
  const b = await sentBounds(page);
  if (!b) return null;
  const view = await page.evaluate(() => ({
    dpr: window.devicePixelRatio,
    width: window.innerWidth * window.devicePixelRatio,
    height: window.innerHeight * window.devicePixelRatio,
    sidebar: document.querySelector(".sidebar")!.getBoundingClientRect().right * window.devicePixelRatio,
  }));
  return {
    left: (b.x - view.sidebar) / view.dpr,
    right: (view.width - b.x - b.width) / view.dpr,
    bottom: (view.height - b.y - b.height) / view.dpr,
  };
}

/** 左邊貼齊側邊欄，右邊和下面貼齊視窗（容許換算成整數像素的誤差）。 */
async function expectAligned(page: Page) {
  await expect
    .poll(async () => {
      const g = await gaps(page);
      return g && Object.values(g).every((v) => Math.abs(v) <= 1.5) ? "aligned" : JSON.stringify(g);
    })
    .toBe("aligned");
}

const SIZES = [
  { width: 720, height: 480 },
  { width: 1200, height: 640 },
  { width: 1920, height: 1040 },
];

// 1.07 是 Windows「文字大小」107%；1.25、1.5 是常見的顯示縮放。
for (const scale of [1, 1.07, 1.25, 1.5]) {
  test.describe(`縮放 ${scale}`, () => {
    test.use({ deviceScaleFactor: scale });

    test("網頁貼齊視窗，調整大小與展開側邊欄後也一樣", async ({ github }) => {
      await expectAligned(github);
      for (const size of SIZES) {
        await github.setViewportSize(size);
        await expectAligned(github);
      }
      await github.getByRole("button", { name: "展開側邊欄" }).click();
      await expectAligned(github);
    });
  });
}

test("工具列操作、用瀏覽器開啟、離開時關閉", async ({ github }) => {
  for (const name of ["上一頁", "下一頁", "回到專案首頁", "重新整理"]) {
    await github.getByRole("button", { name }).click();
  }
  await github.getByRole("button", { name: "用瀏覽器開啟" }).click();
  const log = () => github.evaluate(() => (window as any).__browser);
  await expect.poll(async () => (await log()).opened).toEqual(["https://github.com/m121752332/RustSplitter/issues"]);
  expect((await log()).actions).toEqual(["back", "forward", "home", "reload"]);

  await github.getByRole("navigation").getByRole("button", { name: "工具" }).click();
  await expect.poll(() => sentBounds(github)).toBeNull();
});

test("工具列可以拍截圖，結果顯示在工具列", async ({ github }) => {
  await github.getByRole("button", { name: "拍攝截圖" }).click();
  await expect(github.locator(".browser-bar .toast")).toHaveText("已儲存截圖：a.png");
  await expectAligned(github);
});

test("通知放在工具列，不會被網頁蓋住，也不改變網頁位置", async ({ github }) => {
  await expectAligned(github);
  const before = await sentBounds(github);
  const nav = github.getByRole("navigation");
  await nav.getByRole("button", { name: "工具" }).click();
  await github.getByRole("button", { name: "清空資料" }).click();
  await nav.getByRole("button", { name: "GitHub" }).click();
  const toast = github.locator(".browser-bar .toast");
  await expect(toast).toBeVisible();
  expect(await sentBounds(github)).toEqual(before);
  const [t, host] = [(await toast.boundingBox())!, (await github.locator(".browser-host").boundingBox())!];
  expect(t.y + t.height).toBeLessThanOrEqual(host.y);
});
