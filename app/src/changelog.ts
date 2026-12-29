// 改版資訊：新的放最上面。發布新版本時要一起加（changelog.test.ts 會檢查版本號）。
import type { Language } from "./i18n";

export interface Release {
  version: string;
  /** 發布日期（台灣時間）。 */
  date: string;
  /** 每一項都要有五種語言，漏寫會編譯失敗。 */
  changes: Record<Language, string>[];
}

export const CHANGELOG: Release[] = [
  {
    version: "0.1.4",
    date: "2026-12-29",
    changes: [
      {
        "zh-TW": "新增鍵盤快捷鍵設定：可自訂按鍵，Windows 與 macOS 各有預設配置",
        "zh-CN": "新增键盘快捷键设置：可自定义按键，Windows 与 macOS 各有默认配置",
        en: "Added customizable keyboard shortcuts, with separate Windows and macOS defaults",
        ja: "キーボードショートカットの設定を追加しました：キーを変更でき、Windows と macOS で既定値が異なります",
        ko: "키보드 단축키 설정을 추가했습니다: 키를 바꿀 수 있고 Windows와 macOS 기본값이 다릅니다",
      },
      {
        "zh-TW": "設定頁新增介面偏好（字型與字體大小）、改版資訊和開發者設置",
        "zh-CN": "设置页新增界面偏好（字体与字号）、改版信息和开发者设置",
        en: "Settings now has interface preferences (font and text size), release notes and developer options",
        ja: "設定画面に表示設定（フォントと文字サイズ）、更新履歴、開発者向け設定を追加しました",
        ko: "설정 화면에 화면 설정(글꼴과 글자 크기), 변경 내역, 개발자 설정을 추가했습니다",
      },
      {
        "zh-TW": "說明頁換成完整的使用說明，提供五種語言",
        "zh-CN": "说明页换成完整的使用说明，提供五种语言",
        en: "The Help page is now a full user guide in five languages",
        ja: "ヘルプ画面を 5 言語対応の詳しい使い方ガイドに置き換えました",
        ko: "도움말 화면을 다섯 가지 언어의 전체 사용 안내로 바꾸었습니다",
      },
      {
        "zh-TW": "修正切換頁面後工具頁資料消失的問題",
        "zh-CN": "修正切换页面后工具页数据消失的问题",
        en: "Fixed data on the tool page being lost when switching pages",
        ja: "画面を切り替えるとツール画面のデータが消える問題を修正しました",
        ko: "화면을 전환하면 도구 화면의 데이터가 사라지던 문제를 고쳤습니다",
      },
      {
        "zh-TW": "更改預設分隔符號後，工具頁會跟著更新",
        "zh-CN": "更改默认分隔符后，工具页会跟着更新",
        en: "The tool page now follows changes to the default delimiter",
        ja: "既定の区切り文字を変更すると、ツール画面にも反映されるようになりました",
        ko: "기본 구분 기호를 바꾸면 도구 화면에도 반영됩니다",
      },
      {
        "zh-TW": "提示訊息可以按 X 關閉",
        "zh-CN": "提示消息可以点 X 关闭",
        en: "Notifications can be closed with the X button",
        ja: "通知を X ボタンで閉じられるようになりました",
        ko: "알림을 X 버튼으로 닫을 수 있습니다",
      },
      {
        "zh-TW": "關於頁標明後端、桌面框架與前端 UI 的版本，並更新配色",
        "zh-CN": "关于页标明后端、桌面框架与前端 UI 的版本，并更新配色",
        en: "The About page labels the backend, desktop framework and frontend UI versions, with new colors",
        ja: "「このアプリについて」ページでバックエンド、デスクトップフレームワーク、フロントエンド UI のバージョンを区別し、配色を変更しました",
        ko: "정보 페이지에 백엔드, 데스크톱 프레임워크, 프런트엔드 UI 버전을 구분해 표시하고 색상을 바꾸었습니다",
      },
    ],
  },
  {
    version: "0.1.3",
    date: "2026-12-29",
    changes: [
      {
        "zh-TW": "新增關於頁面，可查看版本並檢查更新",
        "zh-CN": "新增关于页面，可查看版本并检查更新",
        en: "Added an About page with version info and update check",
        ja: "バージョンの確認と更新チェックができる「このアプリについて」ページを追加しました",
        ko: "버전을 확인하고 업데이트를 검사하는 정보 페이지를 추가했습니다",
      },
      {
        "zh-TW": "GitHub 專案頁改在程式內開啟，修正連結按了沒反應的問題",
        "zh-CN": "GitHub 项目页改在程序内打开，修正链接点了没反应的问题",
        en: "The GitHub page now opens inside the app; fixed links that did nothing",
        ja: "GitHub ページをアプリ内で開くようにし、リンクが反応しない問題を修正しました",
        ko: "GitHub 페이지를 앱 안에서 열도록 바꾸고 링크가 동작하지 않던 문제를 고쳤습니다",
      },
      {
        "zh-TW": "工具頁的左右欄與上下區塊可以拖曳調整大小，並會記住設定",
        "zh-CN": "工具页的左右栏与上下区块可以拖动调整大小，并会记住设置",
        en: "Panes on the tool page can be resized by dragging, and the sizes are remembered",
        ja: "ツール画面の左右と上下の領域をドラッグで調整でき、サイズが保存されます",
        ko: "도구 화면의 좌우와 상하 영역을 끌어서 조절할 수 있고 크기가 저장됩니다",
      },
      {
        "zh-TW": "按「行號」標題可複製行號與內容，直接貼到 Excel",
        "zh-CN": "点击“行号”标题可复制行号与内容，直接粘贴到 Excel",
        en: "Click the row number header to copy numbers and values for Excel",
        ja: "行番号の見出しをクリックすると、行番号と内容をコピーして Excel に貼り付けられます",
        ko: "행 번호 제목을 누르면 번호와 내용을 복사해 Excel에 붙여넣을 수 있습니다",
      },
      {
        "zh-TW": "修正展開 SQL 選項時 SQL 內容被切掉的問題",
        "zh-CN": "修正展开 SQL 选项时 SQL 内容被切掉的问题",
        en: "Fixed SQL text being cut off when SQL options are open",
        ja: "SQL オプションを開くと SQL が途中で切れる問題を修正しました",
        ko: "SQL 옵션을 펼치면 SQL 내용이 잘리던 문제를 고쳤습니다",
      },
    ],
  },
  {
    version: "0.1.2",
    date: "2026-12-28",
    changes: [
      {
        "zh-TW": "重做工具頁：資料貼上、追加貼上、重複項、雙擊編輯與新增一筆",
        "zh-CN": "重做工具页：数据粘贴、追加粘贴、重复项、双击编辑与新增一条",
        en: "Rebuilt the tool page: paste, append, duplicates, double-click editing and adding rows",
        ja: "ツール画面を作り直しました：貼り付け、追加貼り付け、重複の確認、ダブルクリック編集、行の追加",
        ko: "도구 화면을 새로 만들었습니다: 붙여넣기, 추가 붙여넣기, 중복 항목, 두 번 눌러 편집, 행 추가",
      },
      {
        "zh-TW": "新增 SQL 選項：欄位名稱、每行筆數、數值不加引號",
        "zh-CN": "新增 SQL 选项：字段名称、每行条数、数值不加引号",
        en: "Added SQL options: column name, values per line and unquoted numbers",
        ja: "SQL オプションを追加しました：列名、1 行あたりの件数、数値の引用符なし",
        ko: "SQL 옵션을 추가했습니다: 열 이름, 줄당 개수, 숫자 따옴표 생략",
      },
      {
        "zh-TW": "側邊欄可以收合，並換上新的程式圖示",
        "zh-CN": "侧边栏可以收起，并换上新的程序图标",
        en: "The sidebar can be collapsed, and the app has a new icon",
        ja: "サイドバーを折りたためるようにし、アプリのアイコンを新しくしました",
        ko: "사이드바를 접을 수 있고 앱 아이콘이 바뀌었습니다",
      },
    ],
  },
  {
    version: "0.1.1",
    date: "2026-12-28",
    changes: [
      {
        "zh-TW": "調整發布流程，各平台的安裝檔都準備好才公開新版本",
        "zh-CN": "调整发布流程，各平台的安装包都准备好才公开新版本",
        en: "Releases are now published only after the installers for every platform are ready",
        ja: "すべてのプラットフォームのインストーラーが揃ってから新バージョンを公開するようにしました",
        ko: "모든 플랫폼의 설치 파일이 준비된 뒤에 새 버전을 공개하도록 바꿨습니다",
      },
    ],
  },
  {
    version: "0.1.0",
    date: "2026-12-28",
    changes: [
      {
        "zh-TW": "第一個版本：切分、去重並產生 SQL IN 條件",
        "zh-CN": "第一个版本：切分、去重并生成 SQL IN 条件",
        en: "First release: split, remove duplicates and build SQL IN conditions",
        ja: "最初のバージョン：分割、重複の削除、SQL IN 条件の作成",
        ko: "첫 버전: 분할, 중복 제거, SQL IN 조건 생성",
      },
      {
        "zh-TW": "支援五種語言、多種主題、使用導覽與自動更新",
        "zh-CN": "支持五种语言、多种主题、使用导览与自动更新",
        en: "Five languages, several themes, a guided tour and automatic updates",
        ja: "5 つの言語、複数のテーマ、ガイド、自動更新に対応しました",
        ko: "다섯 가지 언어, 여러 테마, 둘러보기, 자동 업데이트를 지원합니다",
      },
    ],
  },
];
