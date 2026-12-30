import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ToastHost, ToastProvider, useToasts, type ToastSeverity } from "../components/Toasts";
import { defaultSettings, saveSettings, type Settings } from "../settings";
import { SettingsProvider, useSettings } from "../state";

type Api = ReturnType<typeof useToasts> & { update: ReturnType<typeof useSettings>["update"] };
let api: Api;
function Probe() {
  api = { ...useToasts(), update: useSettings().update };
  return null;
}

function setup(settings: Partial<Settings> = {}) {
  localStorage.clear();
  saveSettings({ ...defaultSettings, ...settings });
  render(
    <SettingsProvider>
      <ToastProvider>
        <Probe />
        <ToastHost />
      </ToastProvider>
    </SettingsProvider>,
  );
}
const show = (text: string, severity?: ToastSeverity) => act(() => api.show(text, severity));
const wait = (ms: number) => act(async () => void vi.advanceTimersByTime(ms));
const texts = () => [...document.querySelectorAll(".toast")].map((el) => el.textContent);

describe("通知", () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => void vi.useRealTimers());

  it("超過同時顯示的數量時，最舊的先關閉", async () => {
    setup({ toastMax: 2 });
    for (const t of ["一", "二", "三"]) show(t);
    await wait(300);
    expect(texts()).toEqual(["二", "三"]);
  });

  it("調低數量時，畫面上多出來的立即關閉", async () => {
    setup({ toastMax: 5 });
    for (const t of ["一", "二", "三"]) show(t);
    expect(texts()).toHaveLength(3);
    act(() => api.update({ toastMax: 1 }));
    await wait(300);
    expect(texts()).toEqual(["三"]);
  });

  it("相同訊息不重複疊，只重新計時；種類不同視為不同訊息", async () => {
    setup();
    show("已複製");
    await wait(2000);
    show("已複製");
    expect(texts()).toEqual(["已複製"]);
    await wait(2000);
    expect(texts()).toEqual(["已複製"]);
    show("已複製", "warning");
    expect(texts()).toHaveLength(2);
    await wait(3500);
    expect(texts()).toEqual([]);
  });

  it("滑鼠停留時暫停倒數，移開後重新計時", async () => {
    setup();
    show("看久一點");
    const card = screen.getByText("看久一點").closest(".toast")!;
    card.getBoundingClientRect = () => new DOMRect(100, 100, 200, 40);
    fireEvent.pointerMove(window, { clientX: 150, clientY: 120 });
    await wait(10_000);
    expect(texts()).toEqual(["看久一點"]);
    fireEvent.pointerMove(window, { clientX: 10, clientY: 10 });
    await wait(2000);
    expect(texts()).toEqual(["看久一點"]);
    await wait(1500);
    expect(texts()).toEqual([]);
  });

  it("四種類型各有不同的圖示", () => {
    setup({ toastMax: 5 });
    const kinds: ToastSeverity[] = ["success", "info", "warning", "error"];
    for (const k of kinds) show(k, k);
    const icons = kinds.map((k) => document.querySelector(`.toast.${k} .toast-icon path`)?.getAttribute("d"));
    expect(icons.every(Boolean)).toBe(true);
    expect(new Set(icons).size).toBe(4);
  });

  it("依設定的位置顯示", () => {
    setup({ toastPosition: "topRight" });
    expect(document.querySelector(".toast-host")).toHaveClass("topRight");
    act(() => api.update({ toastPosition: "bottomLeft" }));
    expect(document.querySelector(".toast-host")).toHaveClass("bottomLeft");
  });
});
