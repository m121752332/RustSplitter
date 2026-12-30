# RustSplitter

Rust 版資料分隔工具：把從 Excel / ERP 複製的資料切開、去重，產生 SQL `IN` 條件。
後端 Rust（`crates/core`），桌面版 Tauri 2 + React（`app/`），另有命令列版（`crates/cli`）。

## 核心與 CLI

```bash
cargo test                      # 核心與 CLI 測試
printf 'A001\nA002\nA001\n' | cargo run -q -p rustsplitter-cli -- -c ima01
# ima01 IN ('A001','A002')
```

## 快速指令

在專案根目錄執行，第一次會自動安裝相依套件：

```bash
npm run app               # 開發模式啟動桌面版
npm run build             # 本機打包（目前的系統）
npm test                  # 全部測試：Rust 核心與桌面殼、型別檢查、前端、e2e
npm run test:e2e          # Playwright 版面與互動測試（headless，Tauri 用假實作）
npm --prefix app run test:e2e:headed   # 看得到瀏覽器；首次需在 app/ 執行 npx playwright install chromium
npm run build -- linux    # 也可接 windows | linux | macos | all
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

### 本機打包（不上傳 GitHub）

```bash
cd app
npm ci
npm run build:app            # 目前的系統
npm run build:app -- linux   # 在 Windows 上透過 WSL 打包 Linux 版
npm run build:app -- all     # 這台電腦能做的全部平台
```

成品（桌面版與 CLI）放在 `release/<版本>/<平台>/`，已列入 `.gitignore`。macOS 版只能在 Mac 上打包。
本機打包不產生自動更新用的簽章檔，所以不需要私鑰。

WSL（Ubuntu）需先安裝 Rust（[rustup](https://rustup.rs)）、Node 22+（放在 `~/.local/node` 或 PATH 上），以及：

```bash
sudo apt-get update && sudo apt-get install -y libwebkit2gtk-4.1-dev libappindicator3-dev librsvg2-dev patchelf libxdo-dev libssl-dev xdg-utils
```

## 功能

- 貼上自動判斷分隔、去重、產生 SQL `IN` 條件（超過 1000 筆自動拆 OR）
- 五種語系（繁中、簡中、英、日、韓），六套主題（含 12 月限定的紅白聖誕）
- 設定頁分群、首次使用導覽、內建說明（F1）
- 鍵盤快捷鍵可自訂，Windows 與 macOS 各有預設值（設定 › 鍵盤快捷鍵）
- 可調整字型與字體大小；開發者模式（F12）可檢視畫面元素
- App 內截圖（Alt+F5，macOS 是 ⇧⌘S）與截圖管理頁
- 精簡標題列、版面配置密度、通知位置與數量可在設定調整
- 工作列常駐：關閉視窗後在背景執行，右鍵選單可檢查更新、重新啟動或關閉；重複開啟時叫回原視窗
- 自動更新（GitHub Releases），設定裡可查看改版資訊

## 發版

發版前先改版本號，並在 `app/src/changelog.ts` 加上這一版的內容；Release 說明和程式內的更新視窗會自動帶入這些內容。

1. `npx tauri signer generate -w ~/.tauri/rustsplitter.key` 產生金鑰，公鑰貼到 `app/src-tauri/tauri.conf.json` 的 `plugins.updater.pubkey`。
2. repo Settings › Secrets 加上 `TAURI_SIGNING_PRIVATE_KEY`（私鑰內容）與 `TAURI_SIGNING_PRIVATE_KEY_PASSWORD`。
3. 推送 `vX.Y.Z` 標籤，或在 Actions › release 按 Run workflow，會打包三平台並建立 Release 與標籤。

圖示目前是佔位用的純色方塊，換成正式圖示：`npx tauri icon <1024x1024.png>`。

設計說明見 [docs/DESIGN.md](docs/DESIGN.md)。
