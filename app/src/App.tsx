import React, { useCallback, useEffect, useRef, useState } from "react";
import { api } from "./api";
import { BottomNav } from "./components/BottomNav";
import { Toast } from "./components/Toast";
import { DivanScreen } from "./screens/DivanScreen";
import { GhazalReaderScreen } from "./screens/GhazalReaderScreen";
import { HomeScreen } from "./screens/HomeScreen";
import { TafsirScreen } from "./screens/TafsirScreen";
import type {
  AppRoute,
  GhazalDetail,
  GhazalSummary,
  TabKey,
  UserPreferences,
} from "./types";
import { getTodaySeed, toPersianDigits } from "./utils/persian";

const INITIAL_ROUTE: AppRoute = { screen: "tab", tab: "home" };

type NavDirection = "tab" | "forward" | "back";

function applyTheme(theme: "dark" | "light") {
  document.documentElement.setAttribute("data-theme", theme);
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) {
    meta.setAttribute("content", theme === "dark" ? "#0E0E11" : "#F7F4EE");
  }
  window.NabaatAndroid?.setSystemBars(theme === "dark");
}

function screenDepth(route: AppRoute): number {
  if (route.screen === "tab") return 0;
  if (route.screen === "ghazal") return 1;
  return 2;
}

export const App: React.FC = () => {
  const [prefs, setPrefs] = useState<UserPreferences>({
    theme: "dark",
    font_scale: 1.0,
  });
  const [dailyGhazal, setDailyGhazal] = useState<GhazalSummary | null>(null);
  const [rhymeLetters, setRhymeLetters] = useState<string[]>([]);
  const [route, setRoute] = useState<AppRoute>(INITIAL_ROUTE);
  const [navDir, setNavDir] = useState<NavDirection>("tab");
  const [activeGhazal, setActiveGhazal] = useState<GhazalDetail | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const routeRef = useRef<AppRoute>(INITIAL_ROUTE);

  useEffect(() => {
    routeRef.current = route;
  }, [route]);

  const showToast = useCallback((msg: string) => {
    setToastMsg(msg);
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToastMsg(null), 2100);
  }, []);

  useEffect(() => {
    return () => {
      if (toastTimer.current) clearTimeout(toastTimer.current);
    };
  }, []);

  // Initial load from Rust offline SQLite backend
  useEffect(() => {
    window.history.replaceState(INITIAL_ROUTE, "");

    void (async () => {
      try {
        const [loadedPrefs, daily, rhymes] = await Promise.all([
          api.getPreferences(),
          api.getDailyGhazal(getTodaySeed()),
          api.listRhymeLetters(),
        ]);
        setPrefs(loadedPrefs);
        applyTheme(loadedPrefs.theme);
        setDailyGhazal(daily);
        setRhymeLetters(rhymes);
      } catch (err) {
        console.error("Initialization error:", err);
      }
    })();
  }, []);

  // Android hardware / gesture Back integration with directional transitions
  useEffect(() => {
    const onPopState = (ev: PopStateEvent) => {
      const next = (ev.state as AppRoute | null) ?? INITIAL_ROUTE;
      const prevDepth = screenDepth(routeRef.current);
      const nextDepth = screenDepth(next);
      setNavDir(
        nextDepth < prevDepth
          ? "back"
          : nextDepth > prevDepth
          ? "forward"
          : "tab"
      );
      setRoute(next);
      if (next.screen === "ghazal") {
        void api.getGhazal(next.ghazalId).then(setActiveGhazal);
      } else if (next.screen === "tafsir") {
        setActiveGhazal(next.ghazal);
      }
    };
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, []);

  const pushRoute = useCallback((next: AppRoute, dir: NavDirection) => {
    setNavDir(dir);
    window.history.pushState(next, "");
    setRoute(next);
  }, []);

  const handleToggleTheme = async () => {
    const nextPrefs: UserPreferences = {
      ...prefs,
      theme: prefs.theme === "dark" ? "light" : "dark",
    };
    setPrefs(nextPrefs);
    applyTheme(nextPrefs.theme);
    await api.setPreferences(nextPrefs);
  };

  const handleChangeFontScale = async (delta: number) => {
    const nextScale = Math.min(
      1.45,
      Math.max(0.85, Math.round((prefs.font_scale + delta) * 100) / 100)
    );
    if (nextScale === prefs.font_scale) return;
    const nextPrefs: UserPreferences = { ...prefs, font_scale: nextScale };
    setPrefs(nextPrefs);
    showToast(`اندازه متن: ${toPersianDigits(Math.round(nextScale * 100))}٪`);
    await api.setPreferences(nextPrefs);
  };

  const handleNavigateTab = (tab: TabKey) => {
    setRefreshKey((k) => k + 1);
    if (route.screen === "tab" && route.tab === tab) return;
    pushRoute({ screen: "tab", tab }, "tab");
  };

  const handleTakeFal = async (fromTab: TabKey = "home") => {
    const ghazal = await api.getRandomFal(true);
    setActiveGhazal(ghazal);
    setRefreshKey((k) => k + 1);
    if (route.screen === "ghazal") {
      // Smooth in-place swap for "تفأل دوباره"
      window.history.replaceState(
        { screen: "ghazal", ghazalId: ghazal.id, fromTab },
        ""
      );
      setRoute({ screen: "ghazal", ghazalId: ghazal.id, fromTab });
      return;
    }
    pushRoute({ screen: "ghazal", ghazalId: ghazal.id, fromTab }, "forward");
  };

  const handleOpenGhazal = async (id: number, fromTab: TabKey) => {
    const ghazal = await api.getGhazal(id);
    setActiveGhazal(ghazal);
    pushRoute({ screen: "ghazal", ghazalId: id, fromTab }, "forward");
  };

  const handleToggleBookmark = async () => {
    if (!activeGhazal) return;
    const isBookmarked = await api.toggleBookmark(activeGhazal.id);
    setActiveGhazal({ ...activeGhazal, is_bookmarked: isBookmarked });
    setRefreshKey((k) => k + 1);
    showToast(isBookmarked ? "به نشان‌شده‌ها افزوده شد" : "از نشان‌شده‌ها حذف شد");
  };

  const handleBack = () => {
    if (window.history.length > 1) {
      window.history.back();
    } else if (route.screen === "tafsir") {
      setNavDir("back");
      setRoute({
        screen: "ghazal",
        ghazalId: route.ghazal.id,
        fromTab: route.fromTab,
      });
    } else if (route.screen === "ghazal") {
      setNavDir("back");
      setRoute({ screen: "tab", tab: route.fromTab });
    }
  };

  const currentTab: TabKey =
    route.screen === "tab" ? route.tab : route.fromTab;

  const pageAnimClass =
    navDir === "forward"
      ? "animate-page-forward"
      : navDir === "back"
      ? "animate-page-back"
      : "";

  return (
    <div
      className="min-h-full overflow-x-hidden"
      style={{
        backgroundColor: "var(--bg-canvas)",
        color: "var(--text-primary)",
      }}
    >
      {route.screen === "tab" && route.tab === "home" && (
        <HomeScreen
          theme={prefs.theme}
          onToggleTheme={() => void handleToggleTheme()}
          dailyGhazal={dailyGhazal}
          onTakeFal={() => handleTakeFal("home")}
          onOpenGhazal={(id) => void handleOpenGhazal(id, "home")}
          onNavigateTab={handleNavigateTab}
        />
      )}

      {route.screen === "tab" &&
        (route.tab === "divan" ||
          route.tab === "bookmarks" ||
          route.tab === "history") && (
          <DivanScreen
            key={route.tab}
            mode={route.tab}
            rhymeLetters={rhymeLetters}
            refreshKey={refreshKey}
            onOpenGhazal={(id) => void handleOpenGhazal(id, route.tab)}
            onToast={showToast}
          />
        )}

      {route.screen === "ghazal" && activeGhazal && (
        <div className={pageAnimClass}>
          <GhazalReaderScreen
            ghazal={activeGhazal}
            fontScale={prefs.font_scale}
            onChangeFontScale={(d) => void handleChangeFontScale(d)}
            onBack={handleBack}
            onToggleBookmark={() => void handleToggleBookmark()}
            onOpenTafsir={() =>
              pushRoute(
                {
                  screen: "tafsir",
                  ghazal: activeGhazal,
                  fromTab: route.fromTab,
                },
                "forward"
              )
            }
            onTakeAnotherFal={() => void handleTakeFal(route.fromTab)}
            onToast={showToast}
          />
        </div>
      )}

      {route.screen === "tafsir" && (
        <div className={pageAnimClass}>
          <TafsirScreen
            ghazal={route.ghazal}
            theme={prefs.theme}
            onBack={handleBack}
            onToast={showToast}
          />
        </div>
      )}

      {route.screen === "tab" && (
        <BottomNav active={currentTab} onSelect={handleNavigateTab} />
      )}

      <Toast message={toastMsg} withBottomNav={route.screen === "tab"} />
    </div>
  );
};

export default App;
