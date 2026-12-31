import { fireEvent, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../api", async (orig) => ({ ...(await orig<typeof import("../api")>()), processText: vi.fn() }));
vi.mock("../platform", async () => (await import("./mockPlatform")).platform);

import { CHANGELOG } from "../changelog";
import { loadSettings } from "../settings";
import { platform, renderApp, resetPlatform } from "./helpers";

async function openCategory(name: RegExp, settings = {}) {
  renderApp(settings);
  const user = userEvent.setup();
  await user.keyboard("{Control>},{/Control}");
  await user.click(within(screen.getByRole("main")).getByRole("button", { name }));
  return user;
}

describe("使用者介面偏好設置", () => {
  beforeEach(() => resetPlatform());

  it("字型與字體大小立即套用並儲存", async () => {
    const user = await openCategory(/^使用者介面/);
    const root = document.documentElement;
    expect(root.style.getPropertyValue("--font")).toMatch(/^"Noto Sans TC Variable"/);
    expect(root.style.fontSize).toBe("14px");

    await screen.findByRole("option", { name: "微軟正黑體 (Microsoft JhengHei)" });
    await user.selectOptions(screen.getByRole("combobox", { name: "字型" }), "Consolas");
    // 預設就是展開的，不用先點開。
    expect(screen.getByRole("button", { name: /^字體大小/ })).toHaveAttribute("aria-expanded", "true");
    fireEvent.change(screen.getByRole("slider", { name: "字體大小" }), { target: { value: "18" } });
    expect(root.style.getPropertyValue("--font")).toMatch(/^"Consolas", "Noto Sans TC Variable"/);
    expect(root.style.fontSize).toBe("18px");
    expect(loadSettings()).toMatchObject({ font: "Consolas", fontSize: 18 });

    await user.click(screen.getByRole("button", { name: "恢復 14 pt" }));
    expect(root.style.fontSize).toBe("14px");
  });

  it("版面配置密度立即套用並儲存，預設是「預設」", async () => {
    const user = await openCategory(/^使用者介面/);
    const root = document.documentElement;
    const select = screen.getByRole("combobox", { name: "版面配置密度" });
    expect(select).toHaveDisplayValue("預設");
    expect(root.dataset.density).toBe("default");

    await user.selectOptions(select, "精簡");
    expect(root.dataset.density).toBe("compact");
    expect(loadSettings().density).toBe("compact");

    await user.selectOptions(select, "預設");
    expect(root.dataset.density).toBe("default");
  });
});

describe("字型清單讀取失敗", () => {
  it("仍可使用內建字型，並保留已選的字型", async () => {
    resetPlatform();
    platform.listFonts.mockRejectedValueOnce(new Error("no"));
    await openCategory(/^使用者介面/, { font: "Gone Font" });
    expect(screen.getByRole("combobox", { name: "字型" })).toHaveValue("Gone Font");
    expect(screen.getByRole("option", { name: "Noto Sans TC（內建）" })).toBeInTheDocument();
  });
});

describe("更新設置", () => {
  beforeEach(() => resetPlatform());

  it("顯示版本並手動檢查", async () => {
    const user = await openCategory(/^更新設置/);
    expect(await screen.findByText("v0.1.0")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "檢查更新" }));
    expect(await screen.findByText("已是最新版本")).toBeInTheDocument();

    platform.checkForUpdate.mockRejectedValue(new Error("offline"));
    await user.click(screen.getByRole("button", { name: "檢查更新" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("檢查更新失敗：offline");
  });

  it("改版資訊列出所有版本；Esc 只關對話框", async () => {
    const user = await openCategory(/^更新設置/);
    await user.click(screen.getByRole("button", { name: "查看" }));
    const dialog = screen.getByRole("dialog", { name: "改版資訊" });
    for (const r of CHANGELOG) expect(dialog).toHaveTextContent(`v${r.version} · ${r.date}`);

    await user.keyboard("{Escape}");
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(screen.getByRole("heading", { name: "更新設置" })).toBeInTheDocument();
  });
});

describe("開發者設置", () => {
  beforeEach(() => resetPlatform());
  const panel = () => screen.queryByRole("region", { name: "開發者工具" });

  it("預設關閉，按 F12 沒有反應；開啟後 F12 切換面板", async () => {
    const user = await openCategory(/^開發者設置/);
    expect(screen.getByRole("combobox", { name: "開發者工具文字大小" })).toBeDisabled();
    expect(screen.getByRole("combobox", { name: "開發者工具顯示位置" })).toBeDisabled();
    await user.keyboard("{F12}");
    expect(panel()).toBeNull();

    await user.click(screen.getByRole("switch", { name: "開發者模式" }));
    await user.selectOptions(screen.getByRole("combobox", { name: "開發者工具文字大小" }), "large");
    await user.keyboard("{F12}");
    expect(panel()).toHaveStyle({ fontSize: "16px" });
    await user.keyboard("{F12}");
    expect(panel()).toBeNull();
    expect(loadSettings()).toMatchObject({ devMode: true, devFontSize: "large" });
  });

  it("顯示位置預設在下方，開著面板時改到右邊立即移動並儲存", async () => {
    const user = await openCategory(/^開發者設置/, { devMode: true });
    await user.keyboard("{F12}");
    const select = screen.getByRole("combobox", { name: "開發者工具顯示位置" });
    expect(select).toHaveDisplayValue("下方");
    expect(document.querySelector(".shell")).toHaveClass("dev-bottom");

    await user.selectOptions(select, "右邊");
    expect(panel()).toBeInTheDocument();
    expect(document.querySelector(".shell")).toHaveClass("dev-right");
    expect(loadSettings().devPosition).toBe("right");
  });

  it("開啟浮動子視窗後不用選位置，F12 改開獨立視窗", async () => {
    const user = await openCategory(/^開發者設置/, { devMode: true });
    await user.keyboard("{F12}");
    expect(panel()).toBeInTheDocument();

    const floating = screen.getByRole("switch", { name: "浮動子視窗" });
    expect(floating).not.toBeChecked();
    await user.click(floating);
    expect(panel()).toBeNull();
    expect(screen.getByRole("combobox", { name: "開發者工具顯示位置" })).toBeDisabled();
    expect(screen.getByRole("combobox", { name: "開發者工具文字大小" })).toBeDisabled();
    expect(loadSettings().devWindow).toBe(true);

    expect(platform.openDevToolsWindow).not.toHaveBeenCalled();
    await user.keyboard("{F12}");
    expect(platform.openDevToolsWindow).toHaveBeenCalledTimes(1);
    expect(panel()).toBeNull();

    platform.openDevToolsWindow.mockRejectedValueOnce("no inspector");
    await user.keyboard("{F12}");
    expect(await screen.findByText("無法開啟開發者工具：no inspector")).toBeInTheDocument();
  });

  it("沒開開發者模式時，浮動子視窗不能選，F12 也不會開", async () => {
    const user = await openCategory(/^開發者設置/, { devWindow: true });
    expect(screen.getByRole("switch", { name: "浮動子視窗" })).toBeDisabled();
    await user.keyboard("{F12}");
    expect(platform.openDevToolsWindow).not.toHaveBeenCalled();
  });
});
