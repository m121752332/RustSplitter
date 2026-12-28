import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../api", async (orig) => ({ ...(await orig<typeof import("../api")>()), processText: vi.fn() }));
vi.mock("../platform", async () => (await import("./mockPlatform")).platform);

import { platform, renderApp, resetPlatform } from "./helpers";

describe("說明頁", () => {
  beforeEach(() => resetPlatform());

  it("F1 開啟說明，含各章節、快捷鍵與版本", async () => {
    renderApp();
    const user = userEvent.setup();
    await user.keyboard("{F1}");

    for (const h of ["快速上手", "分隔規則", "SQL 規則", "快捷鍵", "關於"]) {
      expect(screen.getByRole("heading", { name: h })).toBeInTheDocument();
    }
    expect(await screen.findByText("v0.1.0")).toBeInTheDocument();
  });

  it("GitHub 連結開啟內建瀏覽器", async () => {
    renderApp();
    const user = userEvent.setup();
    await user.click(within(screen.getByRole("navigation")).getByRole("button", { name: "說明" }));
    await user.click(screen.getByRole("button", { name: "GitHub 專案頁" }));
    expect(platform.browser.open).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("region", { name: "GitHub" })).toBeInTheDocument();
  });

  it("說明跟著語言切換", async () => {
    renderApp({ language: "ja" });
    await userEvent.keyboard("{F1}");
    expect(screen.getByRole("heading", { name: "はじめに" })).toBeInTheDocument();
  });
});
