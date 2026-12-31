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
    version: "1.0.0",
    date: "2027-01-01",
    changes: [
      {
        "zh-TW": "設定分類更精簡：「預設分隔符號」移到「一般」，「語言」移到「使用者介面偏好設置」，原本的設定值不受影響",
        "zh-CN": "设置分类更精简：“默认分隔符”移到“常规”，“语言”移到“用户界面偏好设置”，原来的设置值不受影响",
        en: "Simpler settings categories: the default delimiter is now under General and the language under Interface preferences; your saved settings are kept",
        ja: "設定の分類を整理しました：既定の区切り文字は「一般」へ、言語は「表示の設定」へ移動しました。保存済みの設定はそのままです",
        ko: "설정 분류를 간소화했습니다: 기본 구분자는 '일반'으로, 언어는 '화면 설정'으로 옮겼으며 저장된 설정은 그대로 유지됩니다",
      },
      {
        "zh-TW": "開發者工具可以選擇顯示在右邊或下方，也可以改用獨立的浮動子視窗",
        "zh-CN": "开发者工具可以选择显示在右边或下方，也可以改用独立的浮动子窗口",
        en: "Developer tools can be shown on the right or at the bottom, or opened in a separate floating window",
        ja: "開発者ツールの表示位置を右側か下側から選べます。別のフローティングウィンドウで開くこともできます",
        ko: "개발자 도구를 오른쪽이나 아래쪽에 표시하거나 별도의 플로팅 창으로 열 수 있습니다",
      },
    ],
  },
  {
    version: "0.2.1",
    date: "2026-12-31",
    changes: [
      {
        "zh-TW": "更新視窗的更新內容只列出這一版的變化，拿掉多餘的「可在程式內直接更新」說明",
        "zh-CN": "更新窗口的更新内容只列出这一版的变化，去掉多余的“可在程序内直接更新”说明",
        en: "The update window now lists only what changed in the release, without the redundant note about updating from within the app",
        ja: "更新ウィンドウの更新内容は、そのバージョンの変更点だけを表示するようになりました（「アプリ内で更新できます」という不要な説明を削除）",
        ko: "업데이트 창의 업데이트 내용에 해당 버전의 변경 사항만 표시합니다(앱에서 바로 업데이트할 수 있다는 불필요한 안내 삭제)",
      },
    ],
  },
  {
    version: "0.2.0",
    date: "2026-12-31",
    changes: [
      {
        "zh-TW": "新增 App 內截圖（Windows 按 Alt+F5，macOS 按 ⇧⌘S）與截圖管理頁，可預覽、複製、刪除，並自訂截圖資料夾",
        "zh-CN": "新增 App 内截图（Windows 按 Alt+F5，macOS 按 ⇧⌘S）与截图管理页，可预览、复制、删除，并自定义截图文件夹",
        en: "Added in-app screenshots (Alt+F5 on Windows, ⇧⌘S on macOS) and a Screenshots page to preview, copy and delete them, with a configurable folder",
        ja: "アプリ内スクリーンショット（Windows は Alt+F5、macOS は ⇧⌘S）と管理画面を追加しました：プレビュー、コピー、削除ができ、保存先も変更できます",
        ko: "앱 내 스크린샷(Windows는 Alt+F5, macOS는 ⇧⌘S)과 관리 화면을 추가했습니다: 미리 보기, 복사, 삭제가 가능하고 저장 폴더도 바꿀 수 있습니다",
      },
      {
        "zh-TW": "新增工作列常駐：按 ✕ 會收到背景繼續執行，要結束程式請用圖示右鍵選單的「關閉」；可在「設定 › 一般」關掉（Linux 預設關閉）",
        "zh-CN": "新增任务栏常驻：点 ✕ 会收到后台继续运行，要退出程序请用图标右键菜单的“关闭”；可在“设置 › 常规”关掉（Linux 默认关闭）",
        en: "The app now keeps running in the tray when you click ✕; choose Quit from the tray icon's menu to exit. Turn this off in Settings › General (off by default on Linux)",
        ja: "タスクトレイに常駐するようになりました：✕ を押してもバックグラウンドで動作し、終了するにはアイコンの右クリックメニューで「終了」を選びます。「設定 › 一般」でオフにできます（Linux は既定でオフ）",
        ko: "작업 표시줄 상주를 추가했습니다: ✕를 눌러도 백그라운드에서 계속 실행되며, 끝내려면 아이콘의 오른쪽 클릭 메뉴에서 '종료'를 선택하세요. '설정 › 일반'에서 끌 수 있습니다(Linux는 기본으로 꺼짐)",
      },
      {
        "zh-TW": "重複開啟程式時，會叫回原本的視窗，不會再多開一份",
        "zh-CN": "重复打开程序时，会唤回原来的窗口，不会再多开一份",
        en: "Opening the app again now brings back the existing window instead of starting a second copy",
        ja: "アプリを重ねて起動すると、2 つ目を開かずに元のウィンドウを表示します",
        ko: "앱을 다시 실행하면 새로 열지 않고 기존 창을 표시합니다",
      },
      {
        "zh-TW": "SQL「數值不加引號」改成整批判斷：全部都是數字才不加引號，有一筆不是就全部加上",
        "zh-CN": "SQL“数值不加引号”改成整批判断：全部都是数字才不加引号，有一条不是就全部加上",
        en: "Unquoted numbers in SQL are now decided for the whole list: quotes are left out only when every value is a number",
        ja: "SQL の数値の引用符は全体で判断するようになりました：すべて数値のときだけ省略し、1 件でも違えばすべてに付けます",
        ko: "SQL 숫자의 따옴표를 전체 기준으로 판단합니다: 모두 숫자일 때만 생략하고, 하나라도 아니면 모두 붙입니다",
      },
      {
        "zh-TW": "SQL 條件會提醒拆成幾組、是否全部加了引號；欄位名稱可以留空，只產生括號內的清單",
        "zh-CN": "SQL 条件会提醒拆成几组、是否全部加了引号；字段名称可以留空，只生成括号内的列表",
        en: "The SQL condition now notes how many groups it was split into and when all values were quoted; the column name can be left empty to get only the list in parentheses",
        ja: "SQL 条件に、分割したグループ数やすべてに引用符を付けたことを表示します。列名を空にすると、括弧内のリストだけを生成します",
        ko: "SQL 조건에 나뉜 그룹 수와 전체 따옴표 적용 여부를 알려 줍니다. 열 이름을 비우면 괄호 안의 목록만 만듭니다",
      },
      {
        "zh-TW": "新增資料時按 Enter 可以連續輸入下一筆；視窗較窄時按鈕只顯示圖示",
        "zh-CN": "新增数据时按 Enter 可以连续输入下一条；窗口较窄时按钮只显示图标",
        en: "Press Enter while adding a row to go straight to the next one; buttons shrink to icons when space is tight",
        ja: "行の追加中に Enter を押すと、続けて次の行を入力できます。幅が狭いときはボタンがアイコンだけになります",
        ko: "행을 추가할 때 Enter를 누르면 다음 행을 이어서 입력할 수 있습니다. 폭이 좁으면 버튼이 아이콘만 표시됩니다",
      },
      {
        "zh-TW": "按「資料內容」表頭可以只複製資料，不含行號（Windows 按 Alt+L，macOS 按 ⌥⌘L）",
        "zh-CN": "点“数据内容”表头可以只复制数据，不含行号（Windows 按 Alt+L，macOS 按 ⌥⌘L）",
        en: "Click the “Value” column header to copy only the values, without row numbers (Alt+L on Windows, ⌥⌘L on macOS)",
        ja: "「内容」の見出しを押すと、行番号なしでデータだけをコピーできます（Windows は Alt+L、macOS は ⌥⌘L）",
        ko: "‘내용’ 머리글을 누르면 행 번호 없이 데이터만 복사합니다(Windows는 Alt+L, macOS는 ⌥⌘L)",
      },
      {
        "zh-TW": "新增精簡標題列與版面配置密度（預設／精簡），畫面可以放進更多資料",
        "zh-CN": "新增精简标题栏与布局密度（默认／紧凑），画面可以放进更多数据",
        en: "Added a compact title bar and a layout density setting (Default / Compact) to fit more data on screen",
        ja: "コンパクトなタイトルバーとレイアウト密度（標準／コンパクト）を追加し、より多くのデータを表示できます",
        ko: "간결한 제목 표시줄과 레이아웃 밀도(기본/간결하게)를 추가해 화면에 더 많은 데이터를 표시할 수 있습니다",
      },
      {
        "zh-TW": "通知可以選擇出現位置與同時顯示的數量，滑鼠停在上面時不會消失",
        "zh-CN": "通知可以选择出现位置与同时显示的数量，鼠标停在上面时不会消失",
        en: "Choose where notifications appear and how many show at once; they stay while the pointer is over them",
        ja: "通知の位置と同時に表示する数を選べます。マウスを重ねている間は消えません",
        ko: "알림 위치와 동시에 표시할 수를 고를 수 있으며, 마우스를 올려 두면 사라지지 않습니다",
      },
      {
        "zh-TW": "新的更新視窗：顯示更新內容、檔案大小與下載進度，下載中可以取消",
        "zh-CN": "新的更新窗口：显示更新内容、文件大小与下载进度，下载中可以取消",
        en: "New update window with release notes, file size and download progress, and downloads can be cancelled",
        ja: "新しい更新ウィンドウ：更新内容、ファイルサイズ、ダウンロードの進み具合を表示し、途中で取り消せます",
        ko: "새 업데이트 창: 변경 내용, 파일 크기, 다운로드 진행률을 표시하며 다운로드를 취소할 수 있습니다",
      },
      {
        "zh-TW": "使用導覽擴充為 12 步，帶你認識主要功能",
        "zh-CN": "使用导览扩充为 12 步，带你认识主要功能",
        en: "The quick tour now has 12 steps covering the main features",
        ja: "使い方ガイドを 12 ステップに増やし、主な機能を紹介します",
        ko: "사용 안내를 12단계로 늘려 주요 기능을 소개합니다",
      },
      {
        "zh-TW": "說明與 GitHub 頁可以改用預設瀏覽器開啟；設定頁的分類卡片會顯示目前的設定",
        "zh-CN": "帮助与 GitHub 页可以改用默认浏览器打开；设置页的分类卡片会显示当前的设置",
        en: "Help and GitHub can open in your default browser; the category cards in Settings show the current values",
        ja: "ヘルプと GitHub を既定のブラウザーで開けます。設定画面の分類カードには現在の設定を表示します",
        ko: "도움말과 GitHub를 기본 브라우저로 열 수 있고, 설정 화면의 분류 카드에 현재 설정이 표시됩니다",
      },
      {
        "zh-TW": "紅白聖誕主題會飄雪",
        "zh-CN": "红白圣诞主题会飘雪",
        en: "The Christmas theme now has falling snow",
        ja: "クリスマステーマで雪が降るようになりました",
        ko: "크리스마스 테마에서 눈이 내립니다",
      },
    ],
  },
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
