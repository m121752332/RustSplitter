import { describe, expect, it } from "vitest";
import { applyTheme, availableThemes, resolveTheme } from "../theme";

describe("theme", () => {
  it("聖誕主題只在 12 月出現", () => {
    expect(availableThemes(new Date(2026, 11, 1))).toContain("christmas");
    expect(availableThemes(new Date(2026, 10, 30))).not.toContain("christmas");
    expect(availableThemes(new Date(2026, 0, 1))).toEqual(["system", "dark", "light", "tiffany", "rainbow"]);
  });

  it("跟隨系統依作業系統深淺色", () => {
    expect(resolveTheme("system", true)).toBe("dark");
    expect(resolveTheme("system", false)).toBe("light");
    expect(resolveTheme("tiffany", true)).toBe("tiffany");
  });

  it("非 12 月時選過的聖誕主題退回跟隨系統", () => {
    expect(resolveTheme("christmas", true, new Date(2026, 0, 5))).toBe("dark");
    expect(resolveTheme("christmas", true, new Date(2026, 11, 5))).toBe("christmas");
  });

  it("套用到 <html data-theme>", () => {
    const root = document.createElement("html");
    applyTheme(root, "rainbow", false);
    expect(root.dataset.theme).toBe("rainbow");
    expect(root.style.colorScheme).toBe("light");
    applyTheme(root, "dark", false);
    expect(root.style.colorScheme).toBe("dark");
  });
});
