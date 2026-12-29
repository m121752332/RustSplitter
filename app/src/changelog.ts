// 改版資訊：新的放最上面。發布新版本時要一起加（changelog.test.ts 會檢查版本號）。
import type { Language } from "./i18n";

interface Text {
  zh: string;
  en: string;
}

export interface Release {
  version: string;
  /** 發布日期（台灣時間）。 */
  date: string;
  changes: Text[];
}

export const CHANGELOG: Release[] = [
  {
    version: "0.1.3",
    date: "2026-12-29",
    changes: [
      { zh: "新增關於頁面，可查看版本並檢查更新", en: "Added an About page with version info and update check" },
      { zh: "GitHub 專案頁改在程式內開啟，修正連結按了沒反應的問題", en: "The GitHub page now opens inside the app; fixed links that did nothing" },
      { zh: "工具頁的左右欄與上下區塊可以拖曳調整大小，並會記住設定", en: "Panes on the tool page can be resized by dragging, and the sizes are remembered" },
      { zh: "按「行號」標題可複製行號與內容，直接貼到 Excel", en: "Click the row number header to copy numbers and values for Excel" },
      { zh: "修正展開 SQL 選項時 SQL 內容被切掉的問題", en: "Fixed SQL text being cut off when SQL options are open" },
    ],
  },
  {
    version: "0.1.2",
    date: "2026-12-28",
    changes: [
      { zh: "重做工具頁：資料貼上、追加貼上、重複項、雙擊編輯與新增一筆", en: "Rebuilt the tool page: paste, append, duplicates, double-click editing and adding rows" },
      { zh: "新增 SQL 選項：欄位名稱、每行筆數、數值不加引號", en: "Added SQL options: column name, values per line and unquoted numbers" },
      { zh: "側邊欄可以收合，並換上新的程式圖示", en: "The sidebar can be collapsed, and the app has a new icon" },
    ],
  },
  {
    version: "0.1.1",
    date: "2026-12-28",
    changes: [
      { zh: "調整發布流程，各平台的安裝檔都準備好才公開新版本", en: "Releases are now published only after the installers for every platform are ready" },
    ],
  },
  {
    version: "0.1.0",
    date: "2026-12-28",
    changes: [
      { zh: "第一個版本：切分、去重並產生 SQL IN 條件", en: "First release: split, remove duplicates and build SQL IN conditions" },
      { zh: "支援五種語言、多種主題、使用導覽與自動更新", en: "Five languages, several themes, a guided tour and automatic updates" },
    ],
  },
];

/** 內容只維護中、英兩種：中文語系看繁體，其他語系看英文。 */
export const changeText = (text: Text, language: Language): string => (language.startsWith("zh") ? text.zh : text.en);
