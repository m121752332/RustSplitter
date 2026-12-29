import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../api", async (orig) => ({ ...(await orig<typeof import("../api")>()), processText: vi.fn() }));
vi.mock("../platform", async () => (await import("./mockPlatform")).platform);

import { loadSettings } from "../settings";
import { renderApp, resetPlatform } from "./helpers";

const nav = () => screen.getByRole("navigation");

describe("設定頁分群", () => {
  beforeEach(() => resetPlatform());

  it("首頁列出三個分類，點進去看到分組，返回回到首頁", async () => {
    renderApp();
    const user = userEvent.setup();
    await user.click(within(nav()).getByRole("button", { name: "設定" }));

    const cats = within(screen.getByRole("main")).getAllByRole("button", { name: /一般|資料處理|SQL 格式/ });
    expect(cats).toHaveLength(3);

    await user.click(within(screen.getByRole("main")).getByRole("button", { name: /^一般/ }));
    expect(screen.getByRole("heading", { name: "外觀" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "啟動" })).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "返回設定" }));
    expect(within(screen.getByRole("main")).getAllByRole("button", { name: /一般|資料處理|SQL 格式/ })).toHaveLength(3);
  });

  it("切換語言立即生效並儲存", async () => {
    renderApp();
    const user = userEvent.setup();
    await user.click(within(nav()).getByRole("button", { name: "設定" }));
    await user.click(within(screen.getByRole("main")).getByRole("button", { name: /^一般/ }));
    await user.selectOptions(screen.getByRole("combobox", { name: "語言" }), "en");

    expect(within(nav()).getByRole("button", { name: "Settings" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Appearance" })).toBeInTheDocument();
    expect(loadSettings().language).toBe("en");
  });

  it("切換主題套用到 <html>，12 月才有紅白聖誕", async () => {
    renderApp({}, { now: new Date(2026, 6, 1) });
    const user = userEvent.setup();
    await user.click(within(nav()).getByRole("button", { name: "設定" }));
    await user.click(within(screen.getByRole("main")).getByRole("button", { name: /^一般/ }));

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
    await user.click(within(screen.getByRole("main")).getByRole("button", { name: /^一般/ }));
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
});
