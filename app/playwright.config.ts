import { defineConfig } from "@playwright/test";

// 版面與互動的 e2e：在瀏覽器跑前端，Tauri IPC 用假實作（e2e/fixtures.ts）。
const URL = "http://localhost:1421";

export default defineConfig({
  testDir: "./e2e",
  outputDir: "./test-results",
  use: { baseURL: URL, viewport: { width: 1000, height: 640 } },
  webServer: {
    // 用正式建置的 preview：開著 npm run app 時也能跑（Vite 不允許同專案兩個 dev server）。
    command: "npx vite build && npx vite preview --port 1421 --strictPort",
    url: URL,
    reuseExistingServer: false,
  },
});
