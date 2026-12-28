import { useCallback, useEffect, useState } from "react";
import { ToastProvider } from "./components/Toasts";
import Tour from "./components/Tour";
import UpdateBanner from "./components/UpdateBanner";
import { Icon, type IconName } from "./components/Icons";
import { checkForUpdate, type AvailableUpdate } from "./platform";
import { SettingsProvider, useSettings } from "./state";
import GitHubView from "./views/GitHubView";
import HelpView from "./views/HelpView";
import SettingsView, { type SettingsCategory } from "./views/SettingsView";
import ToolView from "./views/ToolView";
import "./themes.css";
import "./App.css";

type View = "tools" | "settings" | "help" | "github";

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
  const [collapsed, setCollapsed] = useState(true);
  const go = (v: View, category: SettingsCategory | null = null) => {
    setSettingsCategory(category);
    setView(v);
  };
  const openGitHub = () => go("github");
  const [showTour, setShowTour] = useState(!settings.tourDone);
  const [pendingUpdate, setPendingUpdate] = useState<AvailableUpdate | null>(null);

  // 啟動時檢查一次；失敗（離線等）不打擾使用者。
  useEffect(() => {
    if (!settings.checkUpdatesOnStartup) return;
    let alive = true;
    checkForUpdate().then(
      (u) => alive && u && setPendingUpdate(u),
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

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === "F1") {
        e.preventDefault();
        setView("help");
      } else if (e.key === "," && (e.ctrlKey || e.metaKey)) {
        e.preventDefault();
        go("settings");
      } else if (e.key === "Escape") {
        if (showTour) closeTour();
        else setView("tools");
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [showTour, closeTour]);

  const replayTour = useCallback(() => {
    setView("tools");
    setShowTour(true);
  }, []);

  const manualCheck = useCallback(async () => {
    const u = await checkForUpdate();
    if (u) setPendingUpdate(u);
    return u ? "found" : "none";
  }, []) as () => Promise<"none" | "found">;

  const navItems: { id: View; icon: IconName; label: string }[] = [
    { id: "tools", icon: "database", label: t("nav.tools") },
    { id: "settings", icon: "settings", label: t("nav.settings") },
    { id: "help", icon: "book", label: t("nav.help") },
  ];

  return (
    <div className={`shell ${collapsed ? "collapsed" : ""}`}>
      <nav className="sidebar" aria-label={t("app.name")}>
        <button
          type="button"
          className="nav-toggle"
          aria-label={collapsed ? t("nav.expand") : t("nav.collapse")}
          title={collapsed ? t("nav.expand") : t("nav.collapse")}
          onClick={() => setCollapsed((c) => !c)}
        >
          <Icon name="panelLeft" size={20} />
        </button>
        {navItems.map((n) => (
          <button
            key={n.id}
            type="button"
            aria-label={n.label}
            title={n.label}
            aria-current={view === n.id ? "page" : undefined}
            onClick={() => go(n.id)}
          >
            <Icon name={n.icon} size={20} />
            <span className="nav-label" aria-hidden>
              {n.label}
            </span>
          </button>
        ))}
        <button type="button" aria-label={t("nav.github")} title={t("nav.github")} aria-current={view === "github" ? "page" : undefined} onClick={openGitHub}>
          <Icon name="github" size={20} />
          <span className="nav-label" aria-hidden>
            {t("nav.github")}
          </span>
        </button>
        <button type="button" aria-label={t("nav.about")} title={t("nav.about")} onClick={() => go("settings", "about")}>
          <Icon name="info" size={20} />
          <span className="nav-label" aria-hidden>
            {t("nav.about")}
          </span>
        </button>
      </nav>
      <main className="content">
        {pendingUpdate && <UpdateBanner update={pendingUpdate} onDismiss={() => setPendingUpdate(null)} />}
        {view === "tools" && <ToolView debounceMs={debounceMs} onStartTour={replayTour} />}
        {view === "settings" && (
          <SettingsView
            key={settingsCategory ?? "home"}
            initialCategory={settingsCategory}
            onReplayTour={replayTour}
            onCheckUpdate={manualCheck}
            onOpenGitHub={openGitHub}
          />
        )}
        {view === "help" && <HelpView onOpenGitHub={openGitHub} />}
        {view === "github" && <GitHubView />}
      </main>
      {showTour && view === "tools" && <Tour onClose={closeTour} />}
    </div>
  );
}
