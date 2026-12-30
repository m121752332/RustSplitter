import { act, fireEvent, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../platform", async () => (await import("./mockPlatform")).platform);

import { renderApp, resetPlatform } from "./helpers";

const snow = () => document.querySelector(".snow");

describe("聖誕飄雪", () => {
  beforeEach(() => {
    resetPlatform();
    vi.spyOn(document, "hasFocus").mockReturnValue(true);
  });
  afterEach(() => vi.restoreAllMocks());

  it("只在紅白聖誕主題出現，切走就移除", async () => {
    renderApp({ theme: "christmas" });
    expect(snow()?.querySelectorAll(".flake")).toHaveLength(12);
    expect(snow()).toHaveAttribute("aria-hidden", "true");
    await userEvent.selectOptions(screen.getByRole("combobox", { name: "主題" }), "light");
    expect(snow()).toBeNull();
  });

  it("不是 12 月就沒有", () => {
    renderApp({ theme: "christmas" }, { now: new Date(2026, 10, 30) });
    expect(snow()).toBeNull();
  });

  it("視窗不在作用中時暫停，回來後繼續", () => {
    renderApp({ theme: "christmas" });
    expect(snow()).not.toHaveClass("paused");
    act(() => void fireEvent.blur(window));
    expect(snow()).toHaveClass("paused");
    act(() => void fireEvent.focus(window));
    expect(snow()).not.toHaveClass("paused");
  });
});
