import { useCallback, useEffect, useState, type ReactNode } from "react";
import DevPanel from "./components/DevPanel";
import Snowfall from "./components/Snowfall";
import { ToastHost, ToastProvider, useToasts } from "./components/Toasts";
import TitleBar, { ResizeEdges, useCompactTitleBar } from "./components/TitleBar";
import Tour from "./components/Tour";
import UpdateDialog, { UpdateResultDialog } from "./components/UpdateDialog";
import { Icon, type IconName } from "./components/Icons";
import { FONT_SIZE } from "./font";
import { helpDocument } from "./help";
import {
  checkForUpdate,
  GITHUB_URL,
  openDevToolsWindow,
  openExternal,
  openHelpFile,
  takeUpdateResult,
  type AvailableUpdate,
  type Shot,
  type UpdateResult,
} from "./platform";
import { errorText } from "./screenshots";
import { SettingsProvider, useSettings } from "./state";
import { useCapture } from "./useCapture";
import { useShortcutHandlers, useShortcuts } from "./useShortcuts";
import { useTray } from "./useTray";
import AboutView from "./views/AboutView";
import GitHubView from "./views/GitHubView";
import HelpView from "./views/HelpView";
import ScreenshotsView from "./views/ScreenshotsView";
import SettingsView, { type SettingsCategory } from "./views/SettingsView";
import ToolView from "./views/ToolView";
import "./themes.css";
import "./App.css";
import "./compact.css";

type View = "tools" | "screenshots" | "settings" | "help" | "github" | "about";

export interface AppProps {
  debounceMs?: number;
  /** 測試用：固定「今天」以驗證季節主題。 */
  now?: Date;
}

export default function App({ debounceMs = 150, now }: AppProps) {
  const [today] = useState(() => now ?? new Date());
  return (
    <SettingsProvider now={today}>
      <ToastProvider>
        <Shell debounceMs={debounceMs} />
      </ToastProvider>
    </SettingsProvider>
  );
}

function Shell({ debounceMs }: { debounceMs: number }) {
  const { settings, update, t } = useSettings();
  const [view, setView] = useState<View>("tools");
  const [settingsCategory, setSettingsCategory] = useState<SettingsCategory | null>(null);
  const { withKey, bindings, mac } = useShortcuts();
  const toasts = useToasts();
  const titleBar = useCompactTitleBar();
  const [collapsed, setCollapsed] = useState(true);
  const [devOpen, setDevOpen] = useState(false);
  const [showTour, setShowTour] = useState(!settings.tourDone);
  const [latestShot, setLatestShot] = useState<Shot | null>(null);
  const capture = useCapture(setLatestShot);
  const [pendingUpdate, setPendingUpdate] = useState<AvailableUpdate | null>(null);
  const [updateOpen, setUpdateOpen] = useState(false);
  const [updateResult, setUpdateResult] = useState<UpdateResult | null>(null);

  const offerUpdate = useCallback((u: AvailableUpdate) => {
    setPendingUpdate(u);
    setUpdateOpen(true);
  }, []);

  // 剛更新完：顯示結果。讀不到就當作沒有更新過。
  useEffect(() => {
    takeUpdateResult().then((r) => r && setUpdateResult(r), () => {});
  }, []);

  // 啟動時檢查一次；失敗（離線等）不打擾使用者。
  useEffect(() => {
    if (!settings.checkUpdatesOnStartup) return;
    let alive = true;
    checkForUpdate().then(
      (u) => alive && u && offerUpdate(u),
      () => {},
    );
    return () => {
      alive = false;
    };
    // 只在啟動時跑
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const closeTour = useCallback(() => {
    setShowTour(false);
    update({ tourDone: true });
  }, [update]);

  // Esc 固定不能改：回到工具頁。導覽和更新視窗開著時由它們自己處理。
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") setView("tools");
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  function openSettings(category: SettingsCategory | null = null) {
    setSettingsCategory(category);
    setView("settings");
  }
  /** 依「說明開啟方式」開啟；瀏覽器打不開時退回程式內顯示。 */
  async function openPage(page: "help" | "github") {
    if (settings.helpViewer === "browser") {
      try {
        await (page === "help" ? openHelpFile(helpDocument(settings.language, bindings, mac)) : openExternal(GITHUB_URL));
        return;
      } catch {
        toasts.show(t("help.fallback"), "warning");
      }
    }
    setView(page);
  }
  function openView(id: View) {
    if (id === "settings") openSettings();
    else if (id === "help" || id === "github") void openPage(id);
    else setView(id);
  }
  const devPanel = settings.devMode && !settings.devWindow && devOpen;
  function toggleDevTools() {
    if (!settings.devWindow) return setDevOpen((o) => !o);
    // 獨立視窗由系統管理，只負責開啟，關閉按它自己的 ✕。
    openDevToolsWindow().catch((e) => toasts.show(t("dev.openFailed", { message: errorText(e) }), "error"));
  }
  const setFontSize = (fontSize: number) => update({ fontSize: Math.min(FONT_SIZE.max, Math.max(FONT_SIZE.min, fontSize)) });

  useShortcutHandlers({
    tools: () => setView("tools"),
    settings: () => openSettings(),
    help: () => openView("help"),
    github: () => openView("github"),
    about: () => setView("about"),
    screenshots: () => setView("screenshots"),
    capture,
    shortcuts: () => openSettings("shortcuts"),
    sidebar: () => setCollapsed((c) => !c),
    fontUp: () => setFontSize(settings.fontSize + 1),
    fontDown: () => setFontSize(settings.fontSize - 1),
    fontReset: () => setFontSize(FONT_SIZE.default),
    ...(settings.devMode && { devtools: toggleDevTools }),
  });

  const replayTour = useCallback(() => {
    setView("tools");
    setShowTour(true);
  }, []);

  const manualCheck = useCallback(async () => {
    const u = await checkForUpdate();
    if (u) offerUpdate(u);
    return u ? "found" : "none";
  }, [offerUpdate]) as () => Promise<"none" | "found">;
  useTray(async () => {
    // 更新視窗開著（可能正在下載）時不重新檢查，只把它叫出來。
    const result = updateOpen ? "found" : await manualCheck();
    // GitHub 頁不顯示更新視窗，先回工具頁。
    if (result === "found") setView((v) => (v === "github" ? "tools" : v));
    return result;
  });

  const navItems: { id: View; icon: IconName; label: string }[] = [
    { id: "tools", icon: "database", label: t("nav.tools") },
    { id: "screenshots", icon: "images", label: t("nav.screenshots") },
    { id: "settings", icon: "settings", label: t("nav.settings") },
    { id: "help", icon: "book", label: t("nav.help") },
    { id: "github", icon: "github", label: t("nav.github") },
    { id: "about", icon: "info", label: t("nav.about") },
  ];

  // 精簡標題列開啟時移到標題列上，側邊欄就不再放一顆。
  const sidebarToggle = (
    <button
      type="button"
      className="nav-toggle"
      aria-label={collapsed ? t("nav.expand") : t("nav.collapse")}
      title={withKey(collapsed ? t("nav.expand") : t("nav.collapse"), "sidebar")}
      onClick={() => setCollapsed((c) => !c)}
    >
      <Icon name="panelLeft" size={20} />
    </button>
  );

  // 一次只顯示一個。內建瀏覽器會蓋住主畫面，所以在 GitHub 頁先不顯示，離開後再出現。
  let dialog: ReactNode = null;
  if (view === "github") dialog = null;
  else if (updateResult) dialog = <UpdateResultDialog result={updateResult} onClose={() => setUpdateResult(null)} />;
  else if (showTour) dialog = view === "tools" && <Tour onClose={closeTour} />;
  else if (updateOpen && pendingUpdate) dialog = <UpdateDialog update={pendingUpdate} onClose={() => setUpdateOpen(false)} />;

  return (
    <div
      className={`shell ${devPanel ? `with-dev dev-${settings.devPosition}` : ""} ${collapsed ? "collapsed" : ""} ${titleBar.edges ? "with-edges" : ""}`}
    >
      {titleBar.compact && <TitleBar state={titleBar}>{sidebarToggle}</TitleBar>}
      <nav className="sidebar" data-tour="sidebar" aria-label={t("app.name")}>
        {!titleBar.compact && sidebarToggle}
        {navItems.map((n) => (
          <button
            key={n.id}
            type="button"
            aria-label={n.label}
            title={withKey(n.label, n.id)}
            aria-current={view === n.id ? "page" : undefined}
            onClick={() => openView(n.id)}
          >
            <Icon name={n.icon} size={20} />
            <span className="nav-label" aria-hidden>
              {n.label}
            </span>
          </button>
        ))}
      </nav>
      <main className="content">
        {/* 工具頁一直掛著、只隱藏：切到別頁再回來，貼上的資料才會還在。 */}
        <ToolView active={view === "tools"} debounceMs={debounceMs} onStartTour={replayTour} onOpenShortcuts={() => openSettings("shortcuts")} />
        {view === "screenshots" && <ScreenshotsView latest={latestShot} onCapture={capture} />}
        {view === "settings" && (
          <SettingsView
            category={settingsCategory}
            onCategory={setSettingsCategory}
            availableVersion={pendingUpdate?.version}
            onCheckUpdate={manualCheck}
          />
        )}
        {view === "help" && <HelpView />}
        {view === "github" && <GitHubView onCapture={capture} />}
        {view === "about" && (
          <AboutView
            availableVersion={pendingUpdate?.version}
            onCheckUpdate={manualCheck}
            onOpenGitHub={() => openView("github")}
          />
        )}
      </main>
      {view !== "github" && <ToastHost />}
      <Snowfall />
      {dialog}
      {devPanel && <DevPanel onClose={() => setDevOpen(false)} />}
      {titleBar.edges && <ResizeEdges />}
    </div>
  );
}
