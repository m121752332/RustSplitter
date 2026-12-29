/// <reference types="vitest/config" />
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// Tauri 開發伺服器固定埠號；clearScreen=false 讓 Rust 錯誤訊息不被清掉。
export default defineConfig({
  plugins: [react()],
  clearScreen: false,
  server: { port: 1420, strictPort: true },
  // CSP 不允許 data: 字型，小檔也要保留成獨立檔案。
  build: { assetsInlineLimit: (file) => (file.endsWith(".woff2") ? false : undefined) },
  test: {
    environment: "jsdom",
    include: ["src/**/*.test.{ts,tsx}"],
    setupFiles: ["./src/test-setup.ts"],
  },
});
