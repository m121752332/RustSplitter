import { test as base, expect, type Page } from "@playwright/test";

/** 假的 Tauri IPC：剪貼簿存在 window.__clipboard，Rust 指令用最小 JS 版代替。 */
function fakeTauri() {
  const w = window as any;
  w.__clipboard = "";
  localStorage.getItem("rustsplitter.settings.v1") ??
    localStorage.setItem("rustsplitter.settings.v1", JSON.stringify({ tourDone: true, checkUpdatesOnStartup: false }));
  w.__windowCalls = [];
  w.__maximized = false;
  w.__TAURI_EVENT_PLUGIN_INTERNALS__ = { unregisterListener: () => {} };
  w.__TAURI_INTERNALS__ = {
    metadata: { currentWindow: { label: "main" }, currentWebview: { windowLabel: "main", label: "main" } },
    transformCallback: () => 0,
    invoke: async (cmd: string, args: any) => {
      switch (cmd) {
        case "set_compact_title_bar":
        case "set_maximize_button":
        case "plugin:window|minimize":
        case "plugin:window|toggle_maximize":
        case "plugin:window|close":
        case "plugin:window|start_dragging":
        case "plugin:window|start_resize_dragging":
          w.__windowCalls.push([cmd, args]);
          return;
        case "plugin:window|is_maximized":
          return w.__maximized;
        case "plugin:window|is_fullscreen":
          return false;
        case "plugin:event|listen":
        case "plugin:event|unlisten":
          return 0;
        case "plugin:clipboard-manager|read_text":
          return w.__clipboard;
        case "plugin:clipboard-manager|write_text":
          w.__clipboard = args.text;
          return;
        case "plugin:app|version":
          return "0.0.0";
        case "rust_version":
          return "1.99.1";
        case "plugin:app|tauri_version":
          return "2.13.1";
        case "open_help":
          w.__helpHtml = args.html;
          return;
        case "plugin:opener|open_url":
          w.__openedUrl = args.url;
          return;
        case "tray_set":
        case "plugin:event|listen":
        case "plugin:event|unlisten":
          return 0;
        case "list_fonts":
          return [{ name: "Consolas", localName: null }];
        case "update_result":
          return w.__updateResult ?? null;
        case "plugin:updater|check":
          return w.__update ?? null;
        case "update_size":
          return 91_879_928;
        case "update_download":
          // 停在一半，直到測試按取消或呼叫 __finishDownload。
          args.onProgress.onmessage({ received: 45_939_964, total: 91_879_928, bytesPerSecond: 3_145_728 });
          return new Promise((resolve) => (w.__finishDownload = resolve));
        case "update_cancel":
          w.__finishDownload?.(false);
          return;
        case "update_install":
        case "plugin:process|restart":
          (w.__calls ??= []).push(cmd);
          return;
        case "paste_text": {
          const all = String(args.text).split(/\r?\n/).filter(Boolean);
          return { items: [...new Set(all)], duplicates: [], pastedCount: all.length };
        }
        case "append_text": {
          const all = String(args.text).split(/\r?\n/).filter(Boolean);
          const items = [...new Set([...args.existing, ...all])];
          const added = items.length - args.existing.length;
          return { items, added, skipped: all.length - added, duplicates: [] };
        }
        case "split_text":
          return String(args.text).split("|").filter(Boolean);
        case "build_sql": {
          // 版面測試用的簡化版；真正的規則在 crates/core/src/sql.rs。
          const { column, chunkSize, unquoteNumbers } = args.options;
          const groups = Math.ceil(args.items.length / chunkSize);
          const list = args.items.map((i: string) => `'${i}'`).join(",");
          return {
            sql: column ? `${column} IN (${list})` : `(${list})`,
            groups,
            placeholderColumn: groups > 1 && !column,
            quotedAll: unquoteNumbers && args.items.some((i: string) => !/^\d+$/.test(i)),
          };
        }
        default:
          throw new Error(`未模擬的指令：${cmd}`);
      }
    },
  };
}

export const test = base.extend<{ app: Page }>({
  app: async ({ page }, use) => {
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await page.addInitScript(fakeTauri);
    await page.goto("/");
    // 等畫面掛載完成，否則開頭的快捷鍵可能在監聽器掛上前就送出。
    await page.locator(".shell").waitFor();
    await use(page);
    expect(errors).toEqual([]);
  },
});
export { expect };

export const setClipboard = (page: Page, text: string) => page.evaluate((t) => ((window as any).__clipboard = t), text);
export const getClipboard = (page: Page) => page.evaluate(() => (window as any).__clipboard as string);
export const box = async (page: Page, selector: string) => (await page.locator(selector).boundingBox())!;
