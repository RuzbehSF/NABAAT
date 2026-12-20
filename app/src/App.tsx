import React, { useCallback, useEffect, useRef, useState } from "react";
import { api } from "./api";
import { BottomNav } from "./components/BottomNav";
import { FalSpreadOverlay } from "./components/FalSpreadOverlay";
import { Toast, type ToastVariant } from "./components/Toast";
import { useSwipe } from "./hooks/useSwipe";
import { DivanScreen } from "./screens/DivanScreen";
import { GhazalReaderScreen } from "./screens/GhazalReaderScreen";
import { HomeScreen } from "./screens/HomeScreen";
import { TafsirScreen } from "./screens/TafsirScreen";
import type {
  AppRoute,
  FalEntropy,
  FalSpread,
  GhazalDetail,
  GhazalSummary,
  TabKey,
  UserPreferences,
} from "./types";
import { getTodaySeed, toPersianDigits } from "./utils/persian";

const INITIAL_ROUTE: AppRoute = { screen: "tab", tab: "home" };
const TAB_LIST: TabKey[] = ["home", "divan", "bookmarks", "search"];
const TAB_ORDER: Record<TabKey, number> = {
  home: 0,
  divan: 1,
  bookmarks: 2,
  search: 3,
};

type NavDirection =
  | "tab"
  | "tab-left"
  | "tab-right"
  | "forward"
  | "back"
  | "unfold";

function applyTheme(theme: "dark" | "light") {
  document.documentElement.setAttribute("data-theme", theme);
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) {
    meta.setAttribute("content", theme === "dark" ? "#131210" : "#F6F2EA");
  }
  window.NabaatAndroid?.setSystemBars(theme === "dark");
}

function screenDepth(route: AppRoute): number {
  if (route.screen === "tab") return 0;
  if (route.screen === "spread") return 1;
  if (route.screen === "ghazal") return route.isOppositePeek ? 2 : 1;
  return 3;
}

export const App: React.FC = () => {
  const [prefs, setPrefs] = useState<UserPreferences>({
    theme: "dark",
    font_scale: 1.0,
  });
  const [dailyGhazal, setDailyGhazal] = useState<GhazalSummary | null>(null);
  const [bookmarkCount, setBookmarkCount] = useState(0);
  const [route, setRoute] = useState<AppRoute>(INITIAL_ROUTE);
  const [navDir, setNavDir] = useState<NavDirection>("tab");
  const [activeGhazal, setActiveGhazal] = useState<GhazalDetail | null>(null);
  const [activeSpread, setActiveSpread] = useState<FalSpread | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);
  const [toast, setToast] = useState<{
    msg: string;
    variant: ToastVariant;
  } | null>(null);
  const [ghazalStepDir, setGhazalStepDir] = useState<"open" | "next" | "prev">(
    "open"
  );
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const spreadCommitTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastBackPressRef = useRef(0);
  const routeRef = useRef<AppRoute>(INITIAL_ROUTE);
  const navSeqRef = useRef(0);

  useEffect(() => {
    routeRef.current = route;
  }, [route]);

  const showToast = useCallback(
    (msg: string, variant: ToastVariant = "success") => {
      setToast({ msg, variant });
      if (toastTimer.current) clearTimeout(toastTimer.current);
      toastTimer.current = setTimeout(() => setToast(null), 2200);
    },
    []
  );

  const loadStats = useCallback(async () => {
    try {
      const bookmarks = await api.searchGhazals("", null, true, 500, 0);
      setBookmarkCount(bookmarks.length);
    } catch {
      // Leave previous count untouched if query fails
    }
  }, []);

  useEffect(() => {
    return () => {
      if (toastTimer.current) clearTimeout(toastTimer.current);
      if (spreadCommitTimer.current) clearTimeout(spreadCommitTimer.current);
    };
  }, []);

  // Initial load from Rust offline SQLite backend
  useEffect(() => {
    window.history.replaceState(INITIAL_ROUTE, "");

    void (async () => {
      try {
        const [loadedPrefs, daily] = await Promise.all([
          api.getPreferences(),
          api.getDailyGhazal(getTodaySeed()),
        ]);
        setPrefs(loadedPrefs);
        applyTheme(loadedPrefs.theme);
        setDailyGhazal(daily);
        void loadStats();
      } catch (err) {
        console.error("Initialization error:", err);
      }
    })();
  }, [loadStats]);

  // Refresh user counts whenever bookmarks or history change
  useEffect(() => {
    if (refreshKey > 0) void loadStats();
  }, [refreshKey, loadStats]);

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
      if (next.screen !== "spread") {
        if (spreadCommitTimer.current) {
          clearTimeout(spreadCommitTimer.current);
          spreadCommitTimer.current = null;
        }
        setActiveSpread(null);
      }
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

  // Wire native Android Back button callback (double-back to exit from Home)
  useEffect(() => {
    window.__nabaatBack = () => {
      const current = routeRef.current;
      if (current.screen === "spread") {
        handleCloseSpread();
        return true;
      }
      if (current.screen === "tafsir" || current.screen === "ghazal") {
        if (window.history.length > 1) {
          window.history.back();
        } else if (current.screen === "tafsir") {
          setNavDir("back");
          setRoute({
            screen: "ghazal",
            ghazalId: current.ghazal.id,
            fromTab: current.fromTab,
          });
        } else {
          setNavDir("back");
          setRoute({ screen: "tab", tab: current.fromTab });
        }
        return true;
      }
      if (current.tab !== "home") {
        setNavDir("tab-right");
        window.history.replaceState(INITIAL_ROUTE, "");
        setRoute(INITIAL_ROUTE);
        return true;
      }
      const now = Date.now();
      if (now - lastBackPressRef.current < 2000) {
        return false;
      }
      lastBackPressRef.current = now;
      showToast("برای خروج دوباره بازگشت را بزنید");
      return true;
    };
    return () => {
      delete window.__nabaatBack;
    };
  }, [showToast]);

  const pushRoute = useCallback((next: AppRoute, dir: NavDirection) => {
    setNavDir(dir);
    window.history.pushState(next, "");
    setRoute(next);
  }, []);

  const handleSelectTheme = async (target: "dark" | "light") => {
    if (prefs.theme === target) return;
    const prev = prefs;
    const nextPrefs: UserPreferences = { ...prefs, theme: target };
    setPrefs(nextPrefs);
    applyTheme(target);
    try {
      await api.setPreferences(nextPrefs);
    } catch {
      setPrefs(prev);
      applyTheme(prev.theme);
      showToast("ذخیره تنظیمات ناموفق بود", "error");
    }
  };

  const handleToggleTheme = () => void handleSelectTheme(prefs.theme === "dark" ? "light" : "dark");

  const handleChangeFontScale = async (delta: number) => {
    const prev = prefs;
    const nextScale = Math.min(
      1.45,
      Math.max(0.85, Math.round((prefs.font_scale + delta) * 100) / 100)
    );
    if (nextScale === prefs.font_scale) return;
    const nextPrefs: UserPreferences = { ...prefs, font_scale: nextScale };
    setPrefs(nextPrefs);
    showToast(`اندازه متن: ${toPersianDigits(Math.round(nextScale * 100))}٪`);
    try {
      await api.setPreferences(nextPrefs);
    } catch {
      setPrefs(prev);
      showToast("ذخیره اندازه متن ناموفق بود", "error");
    }
  };

  const handleNavigateTab = (tab: TabKey) => {
    setRefreshKey((k) => k + 1);
    if (route.screen === "tab" && route.tab === tab) return;
    if (route.screen === "tab") {
      // RTL: moving to a higher-index tab glides in from the left (-)
      const dir: NavDirection =
        TAB_ORDER[tab] > TAB_ORDER[route.tab] ? "tab-left" : "tab-right";
      pushRoute({ screen: "tab", tab }, dir);
      return;
    }
    pushRoute({ screen: "tab", tab }, "tab");
  };

  const handleOpenSpread = async (fromTab: TabKey = "home", entropy?: FalEntropy) => {
    const seq = ++navSeqRef.current;
    try {
      const spread = await api.openFalSpread(entropy);
      if (seq !== navSeqRef.current) return;
      setActiveSpread(spread);
      const nextRoute: AppRoute = { screen: "spread", fromTab };
      if (routeRef.current.screen === "spread") {
        window.history.replaceState(nextRoute, "");
        setRoute(nextRoute);
        return;
      }
      pushRoute(nextRoute, "forward");
    } catch {
      showToast("گشودن دیوان با خطا مواجه شد", "error");
    }
  };

  const handleCommitSpreadChoice = async (
    chosenId: number,
    oppositeId: number
  ) => {
    const fromTab =
      routeRef.current.screen === "spread" ? routeRef.current.fromTab : "home";
    const seq = ++navSeqRef.current;
    const prefersReduced =
      typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    const waitMs = prefersReduced ? 0 : 410;
    try {
      const [detail] = await Promise.all([
        api.commitFalChoice(chosenId),
        waitMs > 0
          ? new Promise<void>((resolve) => {
              if (spreadCommitTimer.current) {
                clearTimeout(spreadCommitTimer.current);
              }
              spreadCommitTimer.current = setTimeout(() => {
                spreadCommitTimer.current = null;
                resolve();
              }, waitMs);
            })
          : Promise.resolve(),
      ]);
      if (seq !== navSeqRef.current) return;
      setGhazalStepDir("open");
      setActiveGhazal(detail);
      setActiveSpread(null);
      setRefreshKey((k) => k + 1);
      const nextRoute: AppRoute = {
        screen: "ghazal",
        ghazalId: detail.id,
        fromTab,
        oppositeGhazalId: oppositeId,
      };
      // Replace spread entry so Back returns cleanly to the originating tab
      window.history.replaceState(nextRoute, "");
      setNavDir("unfold");
      setRoute(nextRoute);
    } catch (err) {
      if (spreadCommitTimer.current) {
        clearTimeout(spreadCommitTimer.current);
        spreadCommitTimer.current = null;
      }
      showToast("ثبت انتخاب فال با خطا مواجه شد", "error");
      throw err;
    }
  };

  const handleCloseSpread = () => {
    navSeqRef.current++;
    if (spreadCommitTimer.current) {
      clearTimeout(spreadCommitTimer.current);
      spreadCommitTimer.current = null;
    }
    const fallbackTab =
      routeRef.current.screen === "spread" ? routeRef.current.fromTab : "home";
    setActiveSpread(null);
    if (window.history.length > 1) {
      window.history.back();
    } else {
      setNavDir("back");
      setRoute({ screen: "tab", tab: fallbackTab });
    }
  };

  const handleOpenOppositeGhazal = async (oppositeId: number) => {
    if (routeRef.current.screen !== "ghazal") return;
    const fromTab = routeRef.current.fromTab;
    const seq = ++navSeqRef.current;
    try {
      const ghazal = await api.getGhazal(oppositeId);
      if (seq !== navSeqRef.current) return;
      setGhazalStepDir("open");
      setActiveGhazal(ghazal);
      pushRoute(
        {
          screen: "ghazal",
          ghazalId: oppositeId,
          fromTab,
          isOppositePeek: true,
        },
        "forward"
      );
    } catch {
      showToast("بارگذاری غزل صفحهٔ مقابل ناموفق بود", "error");
    }
  };

  const handleOpenGhazal = async (id: number, fromTab: TabKey) => {
    const seq = ++navSeqRef.current;
    try {
      const ghazal = await api.getGhazal(id);
      if (seq !== navSeqRef.current) return;
      setGhazalStepDir("open");
      setActiveGhazal(ghazal);
      pushRoute({ screen: "ghazal", ghazalId: id, fromTab }, "forward");
    } catch {
      showToast("بارگذاری غزل با خطا مواجه شد", "error");
    }
  };

  // In-place ghazal turn for Persian book-flipping swipe & keyboard/buttons (1..=495)
  const handleStepGhazal = async (delta: -1 | 1) => {
    if (routeRef.current.screen !== "ghazal" || !activeGhazal) return;
    const fromTab = routeRef.current.fromTab;
    const nextId = activeGhazal.id + delta;
    if (nextId < 1 || nextId > 495) return;
    const seq = ++navSeqRef.current;
    try {
      const ghazal = await api.getGhazal(nextId);
      if (seq !== navSeqRef.current) return;
      setGhazalStepDir(delta > 0 ? "next" : "prev");
      setActiveGhazal(ghazal);
      window.history.replaceState(
        { screen: "ghazal", ghazalId: ghazal.id, fromTab },
        ""
      );
      setRoute({ screen: "ghazal", ghazalId: ghazal.id, fromTab });
    } catch {
      showToast("بارگذاری غزل با خطا مواجه شد", "error");
    }
  };

  // RTL horizontal swipe between the 4 main tabs:
  // Finger L→R (Δx > 0) pulls the next tab (to the left) in;
  // Finger R→L (Δx < 0) pulls the previous tab (to the right) in.
  const tabSwipeHandlers = useSwipe({
    onSwipeRight: () => {
      if (routeRef.current.screen !== "tab") return;
      const idx = TAB_ORDER[routeRef.current.tab];
      if (idx < TAB_LIST.length - 1) {
        handleNavigateTab(TAB_LIST[idx + 1]);
      }
    },
    onSwipeLeft: () => {
      if (routeRef.current.screen !== "tab") return;
      const idx = TAB_ORDER[routeRef.current.tab];
      if (idx > 0) {
        handleNavigateTab(TAB_LIST[idx - 1]);
      }
    },
  });

  const handleToggleBookmark = async () => {
    if (!activeGhazal) return;
    const targetId = activeGhazal.id;
    try {
      const isBookmarked = await api.toggleBookmark(targetId);
      setActiveGhazal((prev) =>
        prev && prev.id === targetId
          ? { ...prev, is_bookmarked: isBookmarked }
          : prev
      );
      setRefreshKey((k) => k + 1);
      showToast(
        isBookmarked ? "به نشان‌شده‌ها افزوده شد" : "از نشان‌شده‌ها حذف شد"
      );
    } catch {
      showToast("تغییر وضعیت نشان ناموفق بود", "error");
    }
  };

  const handleBack = useCallback(() => {
    const current = routeRef.current;
    if (window.history.length > 1) {
      window.history.back();
    } else if (current.screen === "tafsir") {
      setNavDir("back");
      setRoute({
        screen: "ghazal",
        ghazalId: current.ghazal.id,
        fromTab: current.fromTab,
      });
    } else if (current.screen === "ghazal") {
      setNavDir("back");
      setRoute({ screen: "tab", tab: current.fromTab });
    } else if (current.screen === "spread") {
      setNavDir("back");
      setActiveSpread(null);
      setRoute({ screen: "tab", tab: current.fromTab });
    } else if (current.screen === "tab" && current.tab !== "home") {
      setNavDir("tab-right");
      setRoute(INITIAL_ROUTE);
    }
  }, []);

  // Bridge for Android MainActivity OnBackPressedCallback:
  // Returns true if JS handled Back (closes popover/spread or navigates back);
  // returns false ONLY on Home tab with no open overlay so Android exits the app.
  useEffect(() => {
    window.__nabaatBack = () => {
      // 1. Close open ReadingSettingsPopover first
      if (document.querySelector('[role="dialog"][aria-label="تنظیمات خواندن"]')) {
        window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
        return true;
      }

      const current = routeRef.current;

      // 2. Close open FalSpreadOverlay without recording history
      if (current.screen === "spread") {
        handleCloseSpread();
        return true;
      }

      // 3. Only exit app when already on Home tab with no overlays open
      if (current.screen === "tab" && current.tab === "home") {
        return false;
      }

      // 4. Otherwise step back to previous screen (tafsir -> ghazal -> tab -> home)
      handleBack();
      return true;
    };

    return () => {
      delete window.__nabaatBack;
    };
  }, [handleBack, handleCloseSpread]);

  const currentTab: TabKey =
    route.screen === "tab" ? route.tab : route.fromTab;

  const pageAnimClass =
    navDir === "unfold"
      ? "animate-page-unfold"
      : navDir === "forward"
      ? "animate-page-forward"
      : navDir === "back"
      ? "animate-page-back"
      : "";

  const tabAnimClass =
    navDir === "tab-left"
      ? "animate-tab-left"
      : navDir === "tab-right"
      ? "animate-tab-right"
      : "";

  const isHome = route.screen === "tab" && route.tab === "home";

  return (
    <div
      className={`flex h-[100dvh] w-full flex-col overflow-hidden ${
        isHome ? "persian-lattice" : ""
      }`}
      style={{
        backgroundColor: "var(--bg-canvas)",
        color: "var(--text-primary)",
      }}
    >
      {isHome && (
        <div
          key="tab-home"
          {...tabSwipeHandlers}
          className={`flex min-h-0 flex-1 touch-pan-y flex-col overflow-hidden ${tabAnimClass}`}
        >
          <HomeScreen
            theme={prefs.theme}
            onToggleTheme={() => void handleToggleTheme()}
            dailyGhazal={dailyGhazal}
            bookmarkCount={bookmarkCount}
            onTakeFal={(entropy) => handleOpenSpread("home", entropy)}
            onOpenGhazal={(id) => void handleOpenGhazal(id, "home")}
            onNavigateTab={handleNavigateTab}
          />
        </div>
      )}

      {route.screen === "tab" &&
        (route.tab === "divan" ||
          route.tab === "bookmarks" ||
          route.tab === "search") && (
          <div
            key={`tab-${route.tab}`}
            {...tabSwipeHandlers}
            className={`flex min-h-0 flex-1 touch-pan-y flex-col overflow-hidden ${tabAnimClass}`}
          >
            <DivanScreen
              mode={route.tab}
              refreshKey={refreshKey}
              onOpenGhazal={(id) => void handleOpenGhazal(id, route.tab)}
              onDataChanged={() => setRefreshKey((k) => k + 1)}
              onToast={showToast}
            />
          </div>
        )}

      {route.screen === "ghazal" && activeGhazal && (
        <div
          className={`flex min-h-0 flex-1 flex-col overflow-hidden ${pageAnimClass}`}
        >
          <GhazalReaderScreen
            ghazal={activeGhazal}
            stepDir={ghazalStepDir}
            fontScale={prefs.font_scale}
            theme={prefs.theme}
            oppositeGhazalId={route.oppositeGhazalId}
            isOppositePeek={route.isOppositePeek}
            onOpenOpposite={(id) => void handleOpenOppositeGhazal(id)}
            onChangeFontScale={(d) => void handleChangeFontScale(d)}
            onSelectTheme={(t) => void handleSelectTheme(t)}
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
            onStepGhazal={(delta) => void handleStepGhazal(delta)}
            onTakeAnotherFal={(entropy) =>
              void handleOpenSpread(route.fromTab, entropy)
            }
            onToast={showToast}
          />
        </div>
      )}

      {route.screen === "tafsir" && (
        <div
          className={`flex min-h-0 flex-1 flex-col overflow-hidden ${pageAnimClass}`}
        >
          <TafsirScreen
            ghazal={route.ghazal}
            theme={prefs.theme}
            onBack={handleBack}
            onToast={showToast}
          />
        </div>
      )}

      {route.screen === "spread" && activeSpread && (
        <FalSpreadOverlay
          spread={activeSpread}
          onSelect={handleCommitSpreadChoice}
          onClose={handleCloseSpread}
        />
      )}

      {route.screen === "tab" && (
        <BottomNav active={currentTab} onSelect={handleNavigateTab} />
      )}

      <Toast
        message={toast?.msg ?? null}
        variant={toast?.variant}
        withBottomNav={route.screen === "tab"}
      />
    </div>
  );
};

export default App;
