# RustSplitter 設計文件（v0.1 草案）

> Rust 版「資料分隔工具」。功能以現有 DataSplitter（ExcelPasteTool，C#/Avalonia）為藍本。

## 1. 假設（請確認）

| # | 假設 | 若不成立 |
|---|---|---|
| A1 | 核心用途：從 Excel / ERP 畫面複製一欄或多欄 → 切分 → 去重 → 產生 `IN` 條件貼回 SQL / 4GL | 若還要匯出 CSV、轉 JSON，加在 `export` 模組 |
| A2 | 主要資料庫為 Oracle（TIPTOP），所以 `IN` 預設每 1000 筆拆 `OR`（ORA-01795） | `chunk_size` 可調 |
| A3 | 預設欄位名 `ima01`（料號），可改 | 只是預設值 |
| A4 | 桌面單機工具，不連資料庫、不上網（自動更新除外） | 若要直連 DB，另開 `db` crate |
| A5 | 平台 Windows 為主，macOS / Linux 次之 | — |

## 2. 功能範圍

**MVP（v0.1）**
- 貼上 → 自動偵測分隔（Tab／換行／逗號／分號／直線／空白）或手動指定、自訂字串
- 遵守 Excel 剪貼簿引號規則（儲存格內換行、`""`）
- 修剪（含全形空白）、去空值、去重（可忽略大小寫）、重複項清單與次數
- SQL：欄位名驗證、單引號跳脫、純數字免引號（前導 0 視為文字）、每行 N 個、超過上限拆 `OR`
- 一鍵複製結果

**v0.2 之後**
- 清單表格編輯（雙擊改值、插入、刪除）、多欄時選欄
- 主題（暗黑／亮色）、多語系（zh-TW、en…）
- 系統托盤常駐、單一實例、全域快捷鍵
- 自動更新（tauri-plugin-updater + GitHub Releases）
- 其他輸出：`'a','b'` 純清單、4GL 陣列、CSV

## 3. 架構

```
┌──────────── app/（Tauri 2 殼） ─────────────┐
│  前端 React 19 + TypeScript + Vite           │
│   ├ 貼上區 / 選項面板 / 結果清單 / SQL 區     │
│   └ invoke("process", {input, options})      │
│            │  JSON（camelCase）               │
│  src-tauri/（Rust）                           │
│   ├ commands.rs  薄薄一層，只轉呼叫 core      │
│   └ plugins: clipboard-manager, store, updater│
└────────────┬────────────────────────────────┘
             │ 直接 crate 相依
┌────────────▼──────────┐   ┌────────────────────┐
│ crates/core            │◄──│ crates/cli          │
│  delimiter  split      │   │ rustsplitter < in.txt  │
│  clean      sql        │   └────────────────────┘
│  process()（唯一入口）  │
└────────────────────────┘
```

原則：
- **所有規則都在 `core`**，沒有 UI、沒有 I/O，可在任何平台與 CI 測試。
- 前端只負責畫面狀態；Tauri command 不寫商業邏輯。
- CLI 與 GUI 共用 `process()`，行為一致；CLI 也方便從 Genero 4GL `RUN` 或 Java 呼叫。

### 模組

| 模組 | 職責 | 主要 API |
|---|---|---|
| `delimiter` | 分隔方式列舉與自動偵測 | `Delimiter::resolve(&str)` |
| `split` | 引號感知的狀態機切分 | `split_table`, `split_cells` |
| `clean` | 修剪、去空、去重、統計重複 | `clean(Vec<String>, &CleanOptions)` |
| `sql` | `IN` 條件產生、欄位名白名單 | `build_in_condition` |
| `lib` | 串起流程 | `process(&str, &ProcessOptions) -> ProcessResult` |

## 4. 資料流

1. 使用者貼上（Ctrl+V 或「貼上」按鈕讀剪貼簿）。
2. 前端 debounce 150ms 後 `invoke("process", { input, options })`。
3. core：`resolve` 分隔 → `split_cells` → `clean` → `build_in_condition`。
4. 回傳 `ProcessResult { delimiter, items, duplicates, rawCount, sql }`。
5. 前端更新清單、重複項徽章、SQL 區；「複製」寫回剪貼簿。
6. 選項存在 `tauri-plugin-store`（`settings.json`）。

大量資料（10 萬筆以上）：`process` 為同步純函式，Tauri command 用 `async` 跑在背景執行緒，不擋 UI；清單用虛擬捲動。

## 5. 前後端選型

| 方案 | 優點 | 缺點 | 結論 |
|---|---|---|---|
| Tauri 2 + Svelte 5 | 安裝檔約 5~10MB、記憶體低；Svelte 語法接近 HTML，表單型工具最省程式碼；官方外掛有剪貼簿、托盤、單一實例、自動更新 | 需要 Node 工具鏈；元件生態比 React 小 | 備案 |
| **Tauri 2 + React**（已選定） | 生態最大：TanStack Table/Virtual、i18n 現成 | 樣板較多、套件較重；Linux 依賴 webkit2gtk | ✅ |
| Slint / egui / iced（純 Rust） | 單一執行檔、無 WebView | DataGrid、多語系、主題要自己做；IME 與中文排版較弱 | 不建議 |
| Dioxus | 全 Rust、類 React | 桌面版仍走 WebView，生態較小 | 觀察 |

Tauri 版本：2.13.x（3.0 仍是 alpha，不採用）。

## 6. 測試策略（測試先行）

| 層 | 工具 | 內容 | 何時跑 |
|---|---|---|---|
| 單元 | `cargo test`（core 內 `#[cfg(test)]`） | 偵測規則、引號、去重、SQL 跳脫、拆組邊界 | 每次 push，三平台 CI |
| 契約 | `crates/core/tests/ipc_contract.rs` | JSON 形狀（camelCase、預設值），前端型別的依據 | 同上 |
| CLI | `crates/cli/tests/cli.rs` | 真的執行 binary、stdin/stdout/exit code | 同上 |
| 前端（11） | Vitest + @testing-library/react | 貼上、選項、複製、錯誤、競態（mock `invoke`） | CI |
| Tauri 指令（2） | `app/src-tauri` cargo test | command 轉接與錯誤字串 | CI（Ubuntu） |
| E2E | WebdriverIO + tauri-driver | 真實視窗貼上 → 複製 | Windows 本機 / 夜間 |
| 屬性測試（選配） | proptest | 任意字串不 panic、去重後無重複 | v0.2 |

流程：先在 core 寫失敗的測試 → 實作 → 綠燈 → 再接 Tauri command 與畫面。

## 7. 目錄

```
RustSplitter/
├─ Cargo.toml            workspace（core、cli）
├─ crates/core/          核心 + 單元/契約測試
├─ crates/cli/           命令列版 + 整合測試
├─ app/                  Tauri 2 + React 桌面版（src/ 前端、src-tauri/ 殼）
├─ docs/DESIGN.md
└─ .github/workflows/ci.yml
```

## 8. 里程碑

1. ✅ core + CLI + 測試（37 個測試通過）
2. ✅ Tauri 殼 + React 畫面（貼上、選項、結果、複製；前端 11 + Tauri 2 個測試）
3. ✅ 設定儲存、主題、多語系
4. ✅ 打包發版 workflow + 自動更新、導覽、說明、多語系、多主題、設定分群（見第 9 節）

## 9. 桌面版功能設計（v0.1.x）

### 9.1 畫面結構（比照 C# 版 DataSplitter）

- 左側窄欄是導覽列：可收合，項目有工具、設定、說明、GitHub、關於。
- 工具頁分三塊：
  - 上方工具列：分隔符號（豎線、逗號、分號、冒號、空白）、語言、主題、導覽。
  - 左側：「PIP 分隔資料」依分隔符號串接資料表內容，也可以直接輸入；下方是「SQL 條件」，有選項（欄位名稱、每行筆數、數值不加引號）、複製和隱藏按鈕。
  - 右側：資料貼上（Alt+P）、追加貼上（Alt+Shift+P）、重複項 N（列出貼上時略過的值）、清空資料。資料表有行號、雙擊編輯、Insert 插入、Delete 刪除、底部「新增一筆」。
- 資料表是唯一的資料來源，分隔資料和 SQL 都從它推導。貼上時每行取第一欄並去重，規則在 Rust 的 `paste` 模組。
- App 圖示沿用 C# 版的 TT 圖示。

快捷鍵見 9.12。

### 9.2 多語系

- 支援繁中（基準語系）、簡中、英、日、韓，語系檔在 `app/src/i18n/*.ts`。
- 其他語系的型別都從 `zh-TW.ts` 推導，少一個鍵就編譯不過；測試也會檢查五份的鍵完全一致、沒有空字串。
- 參數寫成 `{name}` 形式，語言切換立即生效，也會同步設定 `<html lang>`。
- 已知限制：Rust 端的錯誤訊息目前只有繁中。之後會改成錯誤代碼，由前端翻譯。

### 9.3 主題

- 主題有跟隨系統、GitHub 暗黑、亮色、蒂芬妮、彩虹、紅白聖誕。紅白聖誕只在 12 月出現；其他月份如果存的是聖誕，會退回跟隨系統。
- 實作方式是在 `<html data-theme>` 加上 `themes.css` 的 CSS 變數，版面樣式完全不用分主題寫。
- 選「跟隨系統」時，會監聽 `prefers-color-scheme` 的變化。

### 9.4 設定頁分群

設定頁分兩層。首頁是分類卡片，點進去是分類頁，頁內再分組：

| 分類 | 分組 | 設定項 |
|---|---|---|
| 一般 | 語言 | 語言 |
|  | 重設 | 全部恢復預設 |
| 使用者介面偏好設置 | － | 主題、字型、字體大小（10～24） |
| 鍵盤快捷鍵 | 資料處理、資料表、一般、開發者 | 每個動作的組合鍵（見 9.12） |
| 資料處理 | 切分 | 預設分隔符號（自訂字串） |
|  | 去重 | 忽略大小寫 |
| SQL 格式 | 欄位與值 | 欄位名稱、數字不加引號 |
|  | 排版 | 每行幾個值、每組 IN 上限（1~1000） |
| 更新設置 | － | 目前版本與檢查更新、啟動時檢查更新、改版資訊 |
| 開發者設置 | 開發者選項 | 開發者模式、開發者工具文字大小 |

- 設定存在 localStorage（`rustsplitter.settings.v1`）。讀取時逐欄驗證，壞檔或不認得的值會回到預設；舊版存檔缺少的欄位會補上預設值。
- 工具頁的選項以設定為初始值。在工具頁臨時修改不會寫回設定。
- 字體大小直接改 `<html>` 的 `font-size`。`App.css` 的字級一律寫成 `calc(Nrem / 14)`（14 px 為基準），不要寫死 px，否則不會跟著縮放。
- 內建字型 Noto Sans TC 由 `@fontsource-variable/noto-sans-tc` 打包進程式（約 8 MB，SIL OFL 授權），其他選項是系統已安裝的字型，由 Rust 的 `list_fonts` 列出（`fonts.rs`）。
- 改版資訊寫在 `app/src/changelog.ts`。改版本號時要一起加一筆，否則 `changelog.test.ts` 會失敗。
- 開發者工具（F12）比照 DataSplitter 自己做（`DevPanel.tsx`），不是 WebView 內建的 DevTools：內建的在正式版沒有開啟，也不能從程式設定文字大小。
- 「全部恢復預設」會保留「已看過導覽」的紀錄。

### 9.5 首次使用導覽

- 共 4 步：貼上資料、調整選項、複製結果、設定與說明。每一步把畫面上 `data-tour` 對應的元素框起來，說明卡放在目標旁邊。
- 按略過、Esc 或完成都會記住 `tourDone`。可以從工具頁的「導覽」按鈕重新播放。

### 9.6 說明頁

- 內容移植自 DataSplitter，放在 `app/src/help/<語言>.html`，隨程式打包，不連網也能看。章節有用途、快速上手、認識畫面、更多操作、常見問題、快捷鍵與設定。
- `{tool.paste}` 這類代號會換成語系檔的文字，按鈕改名時說明會跟著改；`{icon.clipboard}` 是圖示。
- `{key.paste}` 會換成目前生效的快捷鍵，`{shortcuts}` 是 Windows 與 macOS 的預設值對照表，由 `shortcuts.ts` 產生。
- 功能或設定項有變動時，五個語言檔都要一起改，`help.test.tsx` 會檢查結構一致。

### 9.7 自動更新

- 使用 `tauri-plugin-updater` 和 `tauri-plugin-process`（負責重新啟動）。更新來源是 GitHub Releases 的 `latest.json`。
- 啟動時檢查一次，可以在設定裡關掉；檢查失敗（例如離線）不會打擾使用者。手動檢查會顯示結果。
- 通知列有「更新並重新啟動」（顯示下載進度）和「稍後」兩個按鈕。
- 發版流程：推送 `vX.Y.Z` 標籤後，`release.yml` 用 tauri-action 在三個平台打包、簽章，並上傳 `latest.json`。Release 說明由 `scripts/release-notes.mjs` 從 `app/src/changelog.ts` 產生，更新通知用的是同一段文字。
- 需要簽章金鑰：用 `npx tauri signer generate` 產生，公鑰填進 `tauri.conf.json` 的 `plugins.updater.pubkey`，私鑰放到 repo secret `TAURI_SIGNING_PRIVATE_KEY`。
- 所有 Tauri 外掛呼叫都集中在 `app/src/platform.ts`，測試時整個替換掉。

### 9.8 權限（capabilities）

只開放 `clipboard-manager` 的讀寫文字、`opener:allow-open-url`（限 `http`、`https`）、`updater:default`、`process:allow-restart`。

- `opener:allow-open-url` 一定要附上允許的網址，只寫權限名稱會擋下所有網址。
- 授權對象寫 `webviews: ["main"]`，不寫 `windows`。內建瀏覽器的網頁和主畫面在同一個視窗，用 `windows` 會一起授權。

### 9.9 測試

| 檔案 | 測試數 | 內容 |
|---|---|---|
| App.test.tsx | 9 | 貼上、選項、複製、錯誤、競態、設定初始值 |
| settings / i18n / theme | 15 | 存讀與驗證、五語系鍵一致、聖誕月份 |
| preferences.test.tsx / changelog.test.ts | 7 | 字型與字體大小、更新設置、改版資訊、開發者模式 |
| e2e/preferences.spec.ts | 11 | 內建字型、各字體大小不跑版、開發者工具點選元素 |
| settings-view.test.tsx | 7 | 分類與分組、語言與主題切換、快捷鍵、恢復預設 |
| shortcuts.test.ts / shortcut-settings.test.tsx | 18 | 兩個平台的預設值不衝突、按鍵解析、改鍵、重複詢問、恢復預設 |
| e2e/shortcuts.spec.ts | 6 | 全鍵盤操作、自訂後重開仍有效、各語言不跑版 |
| help.test.tsx | 9 | F1、語言切換、代號與目錄連結、各語言結構一致 |
| e2e/github.spec.ts | 5 | 各種縮放比例與視窗大小下網頁貼齊視窗、工具列、離開時關閉（`npm run test:e2e`） |
| about.test.tsx | 4 | 內容與版本、GitHub 連結、讀不到版本 |
| e2e/about.spec.ts | 11 | 版本角色標示、五個主題的標籤對比（含改版資訊的「最新」）、最小視窗與最大字體不跑版 |
| github-view.test.tsx | 5 | 開啟與關閉、工具列、用瀏覽器開啟、無法內嵌、錯誤提示 |
| tour.test.tsx | 6 | 首次顯示、上一步／下一步、略過、Esc、重播 |
| update.test.tsx | 6 | 啟動檢查、安裝後重新啟動、稍後、離線、手動檢查 |

### 9.10 內建瀏覽器

- 版面參考 UniGetUI：嵌在主視窗，左邊是上一頁、下一頁、首頁、重新整理，右邊是「用瀏覽器開啟」，載入時顯示進度條。網頁和 DataSplitter 一樣貼齊視窗邊緣，不留白。
- GitHub 禁止被 iframe 內嵌（`X-Frame-Options: deny`），所以工具列由 React 畫，網頁是 Rust 端疊上去的子 WebView（`app/src-tauri/src/browser.rs`）。前端量好位置再傳給 Rust，版面改變時同步更新。
- 位置一律傳實體像素（CSS 像素 × `devicePixelRatio`）。WebView2 會把 Windows 的「文字大小」算進縮放，但視窗的縮放比例不含它，用邏輯像素會讓網頁縮小、右側留空。
- 需要 Tauri 的 `unstable` 功能（多 WebView），升級 Tauri 時要重測這一頁。
- 離開頁面就關閉子 WebView，釋放記憶體。要求開新視窗的連結交給系統瀏覽器。
- 建立失敗時改顯示說明和「用瀏覽器開啟」按鈕。

### 9.11 關於頁

- 版面參考 DataSplitter：上方主視覺卡有圖示和版本按鈕（按了就檢查更新），下方是應用程式資訊和技術資訊兩張卡。
- 顏色跟著主題走。`themes.css` 的 `--hero`、`--hero-accent` 是主視覺卡，`--tech` 是技術資訊卡，卡片底色由 `color-mix` 算出。
- 版本標籤是 Rust、Tauri、React 的實際版號，都不寫死：Rust 由 `build.rs` 在建置時帶入編譯器版號（正式版是 CI 的 stable 版本），Tauri 和 React 在執行時讀取。標籤用實色底白字，各主題共用，前面標明角色：後端 Rust、桌面框架 Tauri、前端 UI React。

### 9.12 鍵盤快捷鍵

- 動作與兩個平台的預設值都定義在 `app/src/shortcuts.ts`，設定頁、說明頁、按鈕提示都由它產生。新增動作時加在這裡，再用 `useShortcutHandlers` 接上處理函式。
- 平台由 `navigator.userAgent` 判斷，Linux 使用 Windows 的預設值。只儲存使用者改過的動作（`settings.shortcuts`），之後調整預設值時，沒改過的人會自動跟上。
- 一組按鍵只能給一個動作，重複時先詢問再移過去。系統與文字編輯用的按鍵（Ctrl+C、⌘Q 等）不能指定；單鍵只能用 F1～F24，資料表選取列的動作另外可用 Insert、Delete 等。
- 字母看 `key`，其他情況看 `code`：macOS 的 ⌥ 和注音輸入法會讓 `key` 變成別的字元。
- Windows 在輸入框裡按 Ctrl+Shift+V 是貼上純文字，不觸發快捷鍵；Alt+P 在任何地方都會貼到資料表。
- Esc 固定，不能改。內建瀏覽器的網頁有焦點時，按鍵由網頁接收，App 的快捷鍵不作用。
