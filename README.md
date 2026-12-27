# RustSplitter

Rust 版資料分隔工具：把從 Excel / ERP 複製的資料切開、去重，產生 SQL `IN` 條件。
後端 Rust（`crates/core`），桌面版 Tauri 2 + React（`app/`），另有命令列版（`crates/cli`）。

## 核心與 CLI

```bash
cargo test                      # 核心與 CLI 測試
printf 'A001\nA002\nA001\n' | cargo run -q -p rustsplitter-cli -- -c ima01
# ima01 IN ('A001','A002')
```

## 桌面版

需要 Node 22+；Windows 需 WebView2（Win10/11 內建），Linux 需 `libwebkit2gtk-4.1-dev`。

```bash
cd app
npm install
npm test               # 前端測試（Vitest）
npm run tauri dev      # 開發模式
npm run tauri build    # 打包安裝檔
cd src-tauri && cargo test   # Tauri 指令測試
```

圖示目前是佔位用的純色方塊，換成正式圖示：`npx tauri icon <1024x1024.png>`。

設計說明見 [docs/DESIGN.md](docs/DESIGN.md)。
