import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../api", async (orig) => ({ ...(await orig<typeof import("../api")>()), processText: vi.fn() }));
vi.mock("../platform", async () => (await import("./mockPlatform")).platform);

import { helpHtml as render } from "../help";
import { LANGUAGES, translate, type Language } from "../i18n";
import { resolveShortcuts } from "../shortcuts";
import { loadSettings } from "../settings";
import { platform, renderApp, resetPlatform } from "./helpers";

const helpHtml = (lang: Language, mac = false, custom = {}) => render(lang, resolveShortcuts(custom, mac), mac);
const parse = (html: string) => new DOMParser().parseFromString(html, "text/html");

describe("說明頁", () => {
  beforeEach(() => resetPlatform());

  it("F1 開啟說明，含 DataSplitter 的各章節", async () => {
    renderApp();
    await userEvent.keyboard("{F1}");
    expect(screen.getByRole("heading", { level: 1, name: "RustSplitter 使用說明" })).toBeInTheDocument();
    for (const h of ["這個工具在做什麼", "三步驟快速上手", "認識畫面", "更多操作", "常見問題", "快捷鍵與設定"]) {
      expect(screen.getByRole("heading", { level: 2, name: h })).toBeInTheDocument();
    }
  });

  it("從側邊欄開啟，跟著語言切換", async () => {
    renderApp({ language: "ja" });
    await userEvent.click(within(screen.getByRole("navigation")).getByRole("button", { name: "ヘルプ" }));
    expect(screen.getByRole("heading", { name: "3 ステップで始める" })).toBeInTheDocument();
  });

  // 語系檔的鍵改名或刪除時，說明裡的代號會變成 undefined 或原樣留下。
  it.each(LANGUAGES.map((l) => l.id))("%s 的代號全部換成介面文字，目錄連結都有對應章節", (lang) => {
    const html = helpHtml(lang);
    expect(html).not.toMatch(/undefined|[{}]/);
    expect(html).not.toContain("DataSplitter");
    const doc = parse(html);
    const links = [...doc.querySelectorAll(".toc a")];
    expect(links).toHaveLength(6);
    for (const a of links) expect(doc.querySelector(a.getAttribute("href")!), a.outerHTML).not.toBeNull();
  });

  it("快捷鍵顯示目前的設定，預設表同時列出 Windows 與 macOS", () => {
    const table = parse(helpHtml("zh-TW")).querySelector("#keys ~ table")!;
    const row = [...table.querySelectorAll("tbody tr")].find((tr) => tr.textContent!.startsWith("資料貼上"))!;
    expect([...row.children].map((c) => c.textContent)).toEqual(["資料貼上", "Alt + PCtrl + Shift + V", "⇧ + ⌘ + V"]);
    expect(parse(helpHtml("zh-TW", true)).querySelector("footer")!.textContent).toContain("⇧ + ⌘ + /");
    expect(parse(helpHtml("zh-TW", false, { help: ["Ctrl+H"] })).querySelector("footer")!.textContent).toContain("Ctrl + H");
    expect(parse(helpHtml("zh-TW", false, { help: [] })).querySelector("footer")!.textContent).toContain("隨時按 無");
  });

  it("各語言的結構一致，不會有語言漏掉段落", () => {
    const shape = (lang: (typeof LANGUAGES)[number]["id"]) =>
      [...parse(helpHtml(lang)).querySelectorAll("h1, h2, h3, tr, summary, .legend li")].map((el) => el.tagName);
    const base = shape("zh-TW");
    for (const { id } of LANGUAGES) expect(shape(id), id).toEqual(base);
  });

  it("設成預設瀏覽器時，說明與 GitHub 都不切換頁面", async () => {
    renderApp({ helpViewer: "browser", language: "en" });
    await userEvent.keyboard("{F1}");
    const html = platform.openHelpFile.mock.calls[0][0];
    expect(html).toMatch(/^<!DOCTYPE html>/);
    expect(parse(html).title).toBe("Help - " + translate("en", "app.name"));
    expect(parse(html).querySelector("h1")).not.toBeNull();

    await userEvent.click(within(screen.getByRole("navigation")).getByRole("button", { name: "GitHub" }));
    expect(platform.openExternal).toHaveBeenCalledWith(platform.GITHUB_URL);
    expect(platform.browser.open).not.toHaveBeenCalled();
    expect(within(screen.getByRole("navigation")).getByRole("button", { name: "Tools" })).toHaveAttribute("aria-current", "page");
  });

  it("瀏覽器打不開時改在程式內顯示並通知", async () => {
    platform.openHelpFile.mockRejectedValueOnce(new Error("沒有瀏覽器"));
    renderApp({ helpViewer: "browser" });
    await userEvent.keyboard("{F1}");
    expect(await screen.findByRole("heading", { level: 1, name: "RustSplitter 使用說明" })).toBeInTheDocument();
    expect(screen.getByText("無法開啟瀏覽器，改在程式內顯示")).toBeInTheDocument();
  });

  it("內建說明可以只用瀏覽器開這一次", async () => {
    renderApp();
    await userEvent.keyboard("{F1}");
    expect(platform.openHelpFile).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole("button", { name: "用瀏覽器開啟" }));
    expect(platform.openHelpFile).toHaveBeenCalledOnce();
    expect(loadSettings().helpViewer).toBe("inApp");
  });
});
