# AGENTS.md

給在這個 repo 工作的 AI 代理（以及新加入的開發者）。內容和程式碼不一致時以程式碼為準，並順手修正這份文件。

## 專案是什麼

RustSplitter 是桌面版資料分隔工具：把從 Excel／ERP 複製的一欄資料切開、去重，產生 SQL `IN` 條件。主要使用情境是 TIPTOP ERP（Oracle），所以預設欄位名是 `ima01`，`IN` 每 1000 筆拆成 `OR`。

- 功能與外觀以 C# 版 DataSplitter（ExcelPasteTool）為藍本，有疑問時比照它。
- 單機工具：不連資料庫；會連網的只有自動更新和內建的 GitHub 頁。
- 只做桌面版：Windows 為主，macOS、Linux 次之。不做手機版。

## 溝通與文字

- 和維護者對談、PR 說明、程式註解、測試名稱、文件都用**繁體中文**。
- commit 用 `feat:`、`fix:`、`test:`、`chore:`、`ci:` 這類前綴加繁體中文說明，例如 `fix: 展開 SQL 選項時 SQL 內容被切掉`。

## 架構

```
crates/core/       所有資料規則：切分、去重、SQL。沒有 UI、沒有 I/O
crates/cli/        命令列版 rustsplitter，呼叫 core 的 process()
app/src-tauri/     Tauri 2 桌面殼：commands.rs 轉接 core，browser.rs 內建瀏覽器，screenshots.rs 與 snapshot.rs 截圖，devtools.rs 開啟內建開發者工具，fonts.rs 列出字型，help.rs 用瀏覽器開啟說明，updater.rs 下載更新，titlebar.rs 精簡標題列，snap.rs Windows 貼齊版面選單，tray.rs 工作列常駐
app/src/           React 19 + TypeScript + Vite 前端
app/e2e/           Playwright 測試（Tauri 用假實作）
scripts/           本機打包、產生 Release 說明、自動安裝相依套件
docs/DESIGN.md     設計文件
```

`docs/DESIGN.md` 記錄產品範圍、介面規格與設計理由，改功能或介面前先讀對應小節。

必須維持的分工：

- **資料規則只寫在 `crates/core`**。Tauri 指令只做型別轉接，前端只管畫面狀態。
- **資料表是唯一的資料來源**，分隔資料和 SQL 都從它推導。
- **`app/src-tauri` 不在根目錄的 Cargo workspace**，有自己的 `Cargo.lock`。根目錄的 `cargo test` 不會測到它。
- **前端不直接呼叫 Tauri**：外掛與系統功能集中在 `app/src/platform.ts`，資料處理指令集中在 `app/src/api.ts`。
- **IPC 的 JSON 是 camelCase**，形狀由 `crates/core/tests/ipc_contract.rs` 鎖定。改了要同步 `app/src/api.ts`。

## 指令

需要 Rust stable（core 與 CLI 最低 1.85，桌面殼因 tauri-plugin-dialog 要 1.94，edition 2024）和 Node 22.18 以上（`scripts/release-notes.mjs` 直接讀 `.ts` 檔）。Linux 編譯桌面殼還需要 `libwebkit2gtk-4.1-dev` 等套件，見 README。

在根目錄執行：

```bash
npm run app        # 開發模式啟動桌面版
npm test           # 全部測試：core、CLI、桌面殼、型別檢查、前端、e2e
npm run test:e2e   # 只跑 Playwright
npm run build      # 打包目前的系統，成品在 release/<版本>/<平台>/
```

只檢查改到的部分：

| 範圍 | 指令 |
|---|---|
| core、CLI | `cargo fmt --check`、`cargo clippy --all-targets -- -D warnings`、`cargo test` |
| 桌面殼 | 在 `app/src-tauri/` 執行 `cargo clippy --all-targets -- -D warnings`、`cargo test` |
| 前端 | `npm --prefix app run typecheck`、`npm --prefix app test` |
| 單一前端測試 | 在 `app/` 執行 `npx vitest run src/__tests__/help.test.tsx` |
| 單一 e2e | 在 `app/` 執行 `npx playwright test e2e/tool.spec.ts` |

- 第一次跑 e2e 前，在 `app/` 執行 `npx playwright install chromium`。
- `npm test` 不含 fmt 和 clippy，但 CI 會擋，提交前要另外跑。
- CI（`.github/workflows/ci.yml`）在三個平台測 core 與 CLI，在 Ubuntu 測前端與 e2e，桌面殼三個平台都測。

## 測試

- 先寫會失敗的測試再實作。不要為了通過而跳過或放寬測試。
- 改版面要有 e2e，涵蓋五種語言、最小視窗 720×480，以及最大字體。
- 新增 Tauri 指令時，`app/src/__tests__/mockPlatform.ts` 與 `app/e2e/fixtures.ts` 的假實作也要補。e2e 遇到沒模擬的指令會丟錯。
- 工具頁切走時只是隱藏，仍在 DOM 裡。測其他頁的欄位用 `getByRole`，`getByLabelText` 可能抓到隱藏的工具頁。
- e2e 只在 Chromium 跑，測不到真正的 WebView2／WebKit、剪貼簿與子 WebView。沒在實機驗證過的部分，要在 PR 寫明。

## 改動時要一起改的地方

| 改了什麼 | 還要改 |
|---|---|
| 介面文字 | `app/src/i18n/` 五個語系檔（`zh-TW.ts` 是基準，參數寫成 `{name}`） |
| 工具頁或設定頁的功能 | `app/src/help/` 五個語言的 HTML，段落結構要一致 |
| 設定項 | `app/src/settings.ts` 的型別、預設值與驗證函式，以及分類卡片的摘要 `app/src/views/settings/useCategorySummaries.ts` |
| 快捷鍵或新動作 | `app/src/shortcuts.ts`（Windows 與 macOS 都要有預設值），再用 `useShortcutHandlers` 接上 |
| Tauri 指令 | `app/src-tauri/src/lib.rs` 註冊、前端包裝、兩份假實作 |
| Tauri 外掛權限 | `app/src-tauri/capabilities/default.json`，只開必要的權限 |
| 功能設計 | `docs/DESIGN.md` 對應小節 |
| 版本號 | 見「版本與改版紀錄」 |

## 介面與多語系

- 五種語言：`zh-TW`、`zh-CN`、`en`、`ja`、`ko`。畫面文字一律用 `t("鍵")`，不要寫死。
- 說明頁的 `{tool.paste}`、`{key.paste}`、`{icon.clipboard}` 會換成介面文字、目前的快捷鍵和圖示，不要直接寫文字。
- Rust 端的錯誤訊息目前只有繁體中文，這是已知限制。
- 顏色用 `app/src/themes.css` 的 CSS 變數，要在所有主題下都看得清楚。
- 間距有「預設」與「精簡」兩種密度。改 `App.css` 的間距或新增元件時，一起檢查 `app/src/compact.css`。
- 字級寫成 `calc(Nrem / 14)`，不要寫死 px，否則不會跟著使用者的字體大小縮放。

## 平台注意事項

- **快捷鍵**：Windows 與 macOS 的預設值分開，Linux 用 Windows 的。`Esc` 固定。系統與文字編輯用的按鍵不能指定。
- **內建 GitHub 瀏覽器**是疊在主視窗上的子 WebView，依賴 Tauri 的 `unstable` 功能，升級 Tauri 要重測。
  - 位置傳實體像素（CSS 像素 × `devicePixelRatio`），用邏輯像素在 Windows 會錯位。
  - `browser_*` 指令必須是 `async`，同步指令在 Windows 建立 WebView2 會死結。
  - 權限授權給 `webviews: ["main"]`，不要改成 `windows`，否則遠端網頁也會取得權限。
- **截圖**（`snapshot.rs`）直接用各平台 WebView 的 API，`webkit2gtk`、`webview2-com`、`windows`、`objc2-*` 的版本要和 Tauri 相依的一致。PR 的 CI 會在 Windows 與 macOS 編譯，但不會實際拍攝，改這個檔案要另外實機確認。
- **精簡標題列**的主視窗由 `titlebar.rs` 建立（`tauri.conf.json` 設 `create: false`），視窗屬性仍寫在設定檔。
  - Windows 11 的貼齊版面選單靠疊在最大化按鈕上的原生子視窗（`snap.rs`），按鈕位置改變時前端要重新回報。
  - Linux 的拖曳、連按兩下與邊緣縮放由前端處理，Tauri 內建的在這裡不作用。
- **工作列常駐**：有系統匣圖示時，關閉視窗只會隱藏。要真的結束程式，用 `app.exit()` 或 `relaunchApp()`，不要用關閉視窗。
- **單一實例**外掛必須第一個註冊；開發模式不套用。
- **crate-type** 只有 `rlib`，因為不做手機版。
- **打包**只能在目標系統上做；例外是 Windows 可透過 WSL 打包 Linux 版。

## 版本與改版紀錄

改版本號時，這些檔案要一致：

- `Cargo.toml`（workspace）與 `Cargo.lock`
- `app/src-tauri/Cargo.toml` 與 `app/src-tauri/Cargo.lock`
- `app/src-tauri/tauri.conf.json`
- `app/package.json` 與 `app/package-lock.json`

同時在 `app/src/changelog.ts` 最上面加一筆：日期用台灣時間，每一項都要有五種語言，寫使用者看得懂的變化。其中的繁體中文會自動成為 GitHub Release 說明，也是程式內更新視窗的內容；發版前可用 `node scripts/release-notes.mjs` 預覽。`changelog.test.ts` 只檢查 changelog、`package.json` 和 `tauri.conf.json` 的版本，其餘檔案要自己核對；`Cargo.lock` 沒更新會讓本機打包失敗（`--locked`）。

一般功能 PR 不要自行改版本號。

## 發版

**只有維護者明確指示時才能發版。**

1. 版本號與改版紀錄已進 `main`，且 CI 通過。
2. 在 GitHub Actions 對 `main` 手動執行 `release` workflow，它會依 `tauri.conf.json` 的版本建立 `vX.Y.Z` 標籤。直接推送 `vX.Y.Z` 標籤也會觸發。
3. workflow 先建草稿，三個平台打包、簽章、上傳完才發布。repo 開了 Immutable releases，**發布後不能再加檔案**，有錯只能出新版本。
4. 確認 Release 有三個平台的安裝檔和 `latest.json`。已安裝的程式靠 `latest.json` 收到更新。Release 說明由 workflow 從 `changelog.ts` 產生，找不到該版內容會停止發版。

## 界線

- 從最新的 `main` 開分支並開 PR，不要直接推 `main`。合併由維護者決定。
- 不要提交私鑰、密碼、個人路徑或個人資料。更新簽章的私鑰只放在 repo secrets；`tauri.conf.json` 裡的是公鑰，換掉會讓已安裝的版本無法更新。
- 不要提交 `release/`、`target/`、`dist/`、`node_modules/`、測試報告。
