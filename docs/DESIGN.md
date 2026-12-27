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
3. 設定儲存、主題、多語系
4. 打包（MSI/NSIS、dmg、AppImage）+ GitHub Release 自動更新
