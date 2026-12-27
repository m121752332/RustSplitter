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

## 功能

- 貼上自動判斷分隔、去重、產生 SQL `IN` 條件（超過 1000 筆自動拆 OR）
- 五種語系（繁中、簡中、英、日、韓），六套主題（含 12 月限定的紅白聖誕）
- 設定頁分群、首次使用導覽、內建說明（F1）
- 自動更新（GitHub Releases）

## 發版

1. `npx tauri signer generate -w ~/.tauri/rustsplitter.key` 產生金鑰，公鑰貼到 `app/src-tauri/tauri.conf.json` 的 `plugins.updater.pubkey`。
2. repo Settings › Secrets 加上 `TAURI_SIGNING_PRIVATE_KEY`（私鑰內容）與 `TAURI_SIGNING_PRIVATE_KEY_PASSWORD`。
3. 推送 `v0.1.0` 這類標籤，或在 Actions › release 按 Run workflow，會打包三平台並建立 Release 與標籤。

圖示目前是佔位用的純色方塊，換成正式圖示：`npx tauri icon <1024x1024.png>`。

設計說明見 [docs/DESIGN.md](docs/DESIGN.md)。
