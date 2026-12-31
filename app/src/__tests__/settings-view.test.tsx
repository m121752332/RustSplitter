import { fireEvent, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../api", async (orig) => ({ ...(await orig<typeof import("../api")>()), processText: vi.fn() }));
vi.mock("../platform", async () => (await import("./mockPlatform")).platform);

import { loadSettings } from "../settings";
import { renderApp, resetPlatform } from "./helpers";

const nav = () => screen.getByRole("navigation");

const CATS = /^(一般|使用者介面|鍵盤快捷鍵|SQL 格式|更新設置|開發者設置)/;

describe("設定頁分群", () => {
  beforeEach(() => resetPlatform());

  it("首頁列出六個分類，點進去看到分組，返回回到首頁", async () => {
    renderApp();
    const user = userEvent.setup();
    await user.click(within(nav()).getByRole("button", { name: "設定" }));

    const cats = within(screen.getByRole("main")).getAllByRole("button", { name: CATS });
    expect(cats).toHaveLength(6);

    await user.click(within(screen.getByRole("main")).getByRole("button", { name: /^一般/ }));
    expect(screen.getByRole("combobox", { name: "預設分隔符號" })).toBeInTheDocument();
    expect(screen.queryByRole("combobox", { name: "語言" })).toBeNull();

    await user.click(screen.getByRole("button", { name: "返回設定" }));
    expect(within(screen.getByRole("main")).getAllByRole("button", { name: CATS })).toHaveLength(6);
  });

  it("切換語言立即生效並儲存", async () => {
    renderApp();
    const user = userEvent.setup();
    await user.click(within(nav()).getByRole("button", { name: "設定" }));
    await user.click(within(screen.getByRole("main")).getByRole("button", { name: /^使用者介面/ }));
    await user.selectOptions(screen.getByRole("combobox", { name: "語言" }), "en");

    expect(within(nav()).getByRole("button", { name: "Settings" })).toBeInTheDocument();
    expect(screen.getByRole("combobox", { name: "Language" })).toBeInTheDocument();
    expect(loadSettings().language).toBe("en");
  });

  it("一般頁調整 SQL 區塊與通知，立即生效並儲存", async () => {
    renderApp();
    const user = userEvent.setup();
    await user.click(within(nav()).getByRole("button", { name: "設定" }));
    await user.click(within(screen.getByRole("main")).getByRole("button", { name: /^一般/ }));

    await user.click(screen.getByRole("switch", { name: "顯示 SQL 條件區塊" }));
    await user.selectOptions(screen.getByRole("combobox", { name: "通知位置" }), "從左下出現");
    expect(document.querySelector(".toast-host.bottomLeft .toast")).toBeInTheDocument();
    const max = screen.getByRole("combobox", { name: "同時顯示的通知數" });
    expect(within(max).getAllByRole("option").map((o) => o.textContent)).toEqual(["1", "2", "3", "4", "5"]);
    await user.selectOptions(max, "5");
    expect(loadSettings()).toMatchObject({ showSqlPanel: false, toastPosition: "bottomLeft", toastMax: 5 });

    await user.click(within(nav()).getByRole("button", { name: "工具" }));
    expect(screen.queryByRole("textbox", { name: "SQL 條件" })).toBeNull();
  });

  it("切換主題套用到 <html>，12 月才有紅白聖誕", async () => {
    renderApp({}, { now: new Date(2026, 6, 1) });
    const user = userEvent.setup();
    await user.click(within(nav()).getByRole("button", { name: "設定" }));
    await user.click(within(screen.getByRole("main")).getByRole("button", { name: /^使用者介面/ }));

    const theme = screen.getByRole("combobox", { name: "主題" });
    expect(within(theme).queryByRole("option", { name: "紅白聖誕" })).toBeNull();
    await user.selectOptions(theme, "tiffany");
    expect(document.documentElement.dataset.theme).toBe("tiffany");
    expect(loadSettings().theme).toBe("tiffany");
  });

  it("12 月可以選紅白聖誕", async () => {
    renderApp();
    const user = userEvent.setup();
    await user.click(within(nav()).getByRole("button", { name: "設定" }));
    await user.click(within(screen.getByRole("main")).getByRole("button", { name: /^使用者介面/ }));
    expect(within(screen.getByRole("combobox", { name: "主題" })).getByRole("option", { name: "紅白聖誕" })).toBeInTheDocument();
  });

  it("SQL 格式的預設欄位回到工具頁生效", async () => {
    renderApp();
    const user = userEvent.setup();
    await user.click(within(nav()).getByRole("button", { name: "設定" }));
    await user.click(within(screen.getByRole("main")).getByRole("button", { name: /^SQL 格式/ }));
    const col = screen.getByRole("textbox", { name: "欄位名稱" });
    await user.clear(col);
    await user.type(col, "pmk01");
    await user.click(within(nav()).getByRole("button", { name: "工具" }));
    await user.click(screen.getByRole("button", { name: "SQL 選項" }));

    expect(screen.getByLabelText("欄位名稱")).toHaveValue("pmk01");
  });

  it("Ctrl+, 開設定，Esc 回工具", async () => {
    renderApp();
    const user = userEvent.setup();
    await user.keyboard("{Control>},{/Control}");
    expect(screen.getByRole("heading", { name: "設定" })).toBeInTheDocument();
    await user.keyboard("{Escape}");
    expect(screen.getByRole("button", { name: "資料貼上" })).toBeInTheDocument();
  });

  it("全部恢復預設", async () => {
    renderApp({ language: "en", column: "x" });
    const user = userEvent.setup();
    await user.click(within(nav()).getByRole("button", { name: "Settings" }));
    await user.click(within(screen.getByRole("main")).getByRole("button", { name: /^General/ }));
    await user.click(screen.getByRole("button", { name: "Reset all to defaults" }));

    expect(loadSettings()).toMatchObject({ language: "zh-TW", column: "ima01", tourDone: true });
  });

  const card = (name: RegExp) => within(screen.getByRole("main")).getByRole("button", { name });
  const openSettings = () => userEvent.click(within(nav()).getByRole("button", { name: "設定" }));

  it("分類卡片顯示目前的值", async () => {
    renderApp({ trayResident: true, helpViewer: "browser", toastMax: 2, theme: "tiffany", fontSize: 16, column: "pmk01", itemsPerLine: 5, devMode: true, shortcuts: { help: ["Ctrl+H"] } });
    await openSettings();
    expect(card(/^一般/)).toHaveTextContent("工作列常駐 開啟 · 顯示 SQL 條件區塊 開啟 · 預設分隔符號 豎線 | · 精簡標題列 關閉 · 說明 預設瀏覽器 · 從右下出現 · 通知 2 則");
    expect(card(/^使用者介面/)).toHaveTextContent("繁體中文 · 蒂芬妮 · Noto Sans TC（內建） · 16 pt");
    expect(card(/^鍵盤快捷鍵/)).toHaveTextContent("已變更 1 項");
    expect(card(/^SQL 格式/)).toHaveTextContent("pmk01 · 數值不加引號 關閉 · 每行 5 筆 · 每組最多 1000 筆");
    expect(await screen.findByText("目前版本 v0.1.0 · 啟動時檢查更新 關閉")).toBeInTheDocument();
    expect(card(/^開發者設置/)).toHaveTextContent("開發者模式 開啟 · 下方 · 中 (12 pt)");
  });

  it("Alt+← 和滑鼠側鍵從分類頁返回，在首頁沒有作用", async () => {
    renderApp();
    await openSettings();
    for (const back of [() => userEvent.keyboard("{Alt>}{ArrowLeft}{/Alt}"), async () => void fireEvent.mouseDown(document.body, { button: 3 })]) {
      await userEvent.click(card(/^一般/));
      expect(screen.getByRole("button", { name: "返回設定" })).toHaveAttribute("title", "返回設定 (Alt+←)");
      await back();
      expect(screen.getByRole("heading", { name: "設定" })).toBeInTheDocument();
      await back();
      expect(screen.getByRole("heading", { name: "設定" })).toBeInTheDocument();
    }
  });

  it("可展開的卡片收合時內容不能操作", async () => {
    renderApp();
    await openSettings();
    await userEvent.click(card(/^使用者介面/));
    const header = screen.getByRole("button", { name: /^字體大小/ });
    const body = document.getElementById(header.getAttribute("aria-controls")!)!;
    expect(header).toHaveAttribute("aria-expanded", "false");
    expect(body).toHaveAttribute("inert");
    await userEvent.click(header);
    expect(header).toHaveAttribute("aria-expanded", "true");
    expect(body).not.toHaveAttribute("inert");
  });
});
