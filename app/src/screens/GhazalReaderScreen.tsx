import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowRight,
  Bookmark,
  BookOpen,
  BookOpenText,
  Check,
  ChevronLeft,
  ChevronRight,
  RefreshCw,
  Share2,
} from "lucide-react";
import { CornerOrnament } from "../components/CornerOrnament";
import { ReadingSettingsPopover } from "../components/ReadingSettingsPopover";
import { useScrollProgress } from "../hooks/useScrollProgress";
import { useSwipe } from "../hooks/useSwipe";
import type { FalEntropy, GhazalDetail } from "../types";
import { formatGhazalForShare, toPersianDigits } from "../utils/persian";

interface GhazalReaderScreenProps {
  ghazal: GhazalDetail;
  stepDir: "open" | "next" | "prev";
  fontScale: number;
  theme: "dark" | "light";
  oppositeGhazalId?: number;
  isOppositePeek?: boolean;
  onOpenOpposite?: (id: number) => void;
  onChangeFontScale: (delta: number) => void;
  onSelectTheme: (theme: "dark" | "light") => void;
  onBack: () => void;
  onToggleBookmark: () => void;
  onOpenTafsir: () => void;
  onStepGhazal: (delta: -1 | 1) => void;
  onTakeAnotherFal: (entropy?: FalEntropy) => void;
  onToast: (msg: string, variant?: "success" | "error") => void;
}

function normLoose(s: string): string {
  return s.replace(/[\u200C\s]+/g, " ").replace(/[،!؟.:«»؛]/g, "").trim();
}

export const GhazalReaderScreen: React.FC<GhazalReaderScreenProps> = ({
  ghazal,
  stepDir,
  fontScale,
  theme,
  oppositeGhazalId,
  isOppositePeek = false,
  onOpenOpposite,
  onChangeFontScale,
  onSelectTheme,
  onBack,
  onToggleBookmark,
  onOpenTafsir,
  onStepGhazal,
  onTakeAnotherFal,
  onToast,
}) => {
  const [copied, setCopied] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [showFloatingTitle, setShowFloatingTitle] = useState(false);
  const [bmDropKey, setBmDropKey] = useState(0);
  const [refreshTurnKey, setRefreshTurnKey] = useState(0);
  const [fontSettleKey, setFontSettleKey] = useState(0);
  const copiedTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const redrawStartRef = useRef<number | null>(null);
  const mastheadRef = useRef<HTMLDivElement | null>(null);
  const headingRef = useRef<HTMLHeadingElement | null>(null);
  const { scrollRef: mainRef, barRef } = useScrollProgress<
    HTMLElement,
    HTMLDivElement
  >(`${ghazal.id}-${fontScale}`);

  // Persian book-flipping swipe: L→R turns to next ghazal, R→L returns to previous
  const swipeHandlers = useSwipe({
    onSwipeRight: () => onStepGhazal(1),
    onSwipeLeft: () => onStepGhazal(-1),
  });

  useEffect(() => {
    setCopied(false);
    setSettingsOpen(false);
    setShowFloatingTitle(false);
    mainRef.current?.scrollTo({ top: 0 });
  }, [ghazal.id, mainRef]);

  // Lightweight IntersectionObserver on Editorial Masthead (no scroll setState spam)
  useEffect(() => {
    const sentinel = mastheadRef.current;
    const root = mainRef.current;
    if (!sentinel || !root || typeof IntersectionObserver === "undefined") {
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (!entry) return;
        setShowFloatingTitle(!entry.isIntersecting);
      },
      { root, threshold: 0.1 }
    );
    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [ghazal.id, mainRef]);

  // Move focus to heading once on initial mount for keyboard/screen-reader orientation
  useEffect(() => {
    headingRef.current?.focus({ preventScroll: true });
  }, []);

  // Cleanup copy timer on unmount
  useEffect(() => {
    return () => {
      if (copiedTimerRef.current) clearTimeout(copiedTimerRef.current);
    };
  }, []);

  // Keyboard alternative to horizontal swipe (RTL: ArrowLeft = next, ArrowRight = prev)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (settingsOpen) return;
      if (e.key === "ArrowLeft") {
        e.preventDefault();
        onStepGhazal(1);
      } else if (e.key === "ArrowRight") {
        e.preventDefault();
        onStepGhazal(-1);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onStepGhazal, settingsOpen]);

  const handleBookmarkClick = () => {
    setBmDropKey((k) => k + 1);
    onToggleBookmark();
  };

  const handleRedrawClick = (e: React.MouseEvent<HTMLButtonElement>) => {
    setRefreshTurnKey((k) => k + 1);
    const durationMs =
      redrawStartRef.current !== null
        ? Math.max(0, Math.round(performance.now() - redrawStartRef.current))
        : 0;
    redrawStartRef.current = null;
    onTakeAnotherFal({
      interaction_mode: "redraw",
      duration_ms: durationMs,
      x: Number(e.clientX.toFixed(2)),
      y: Number(e.clientY.toFixed(2)),
      riffle_ticks: 0,
      client_ts_ns: Math.floor((performance.now() % 1_000_000) * 1_000_000),
    });
  };

  const handleFontStep = (delta: number) => {
    setFontSettleKey((k) => k + 1);
    onChangeFontScale(delta);
  };

  const handleScrollToTop = () => {
    mainRef.current?.scrollTo({ top: 0, behavior: "smooth" });
  };

  // Identify which verse matches `inspiring_verse` so we can highlight it quietly
  const inspiringVerseNum = useMemo(() => {
    if (!ghazal.inspiring_verse) return null;
    const [m1] = ghazal.inspiring_verse.split("/").map(normLoose);
    if (!m1) return null;
    const hit = ghazal.verses.find((v) => normLoose(v.hemistich_1) === m1);
    return hit?.verse_number ?? null;
  }, [ghazal.inspiring_verse, ghazal.verses]);

  const handleShare = async () => {
    const text = formatGhazalForShare(ghazal);
    try {
      if (typeof navigator.share === "function") {
        await navigator.share({
          title: `غزل ${toPersianDigits(ghazal.id)} حافظ`,
          text,
        });
        return;
      }
    } catch (err) {
      if ((err as Error)?.name === "AbortError") return;
    }
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      onToast("متن غزل کپی شد");
      if (copiedTimerRef.current) clearTimeout(copiedTimerRef.current);
      copiedTimerRef.current = setTimeout(() => setCopied(false), 1800);
    } catch {
      onToast("کپی متن در دسترس نیست", "error");
    }
  };

  const verseSizePx = Math.round(18.5 * fontScale);
  const lineHeightPx = Math.round(38 * fontScale);

  return (
    <div className="relative flex h-full min-h-0 flex-1 flex-col overflow-hidden">
      {/* Razor-thin RTL reading progress hairline pinned at top edge */}
      <div
        aria-hidden="true"
        className="pt-safe pointer-events-none fixed top-0 right-0 left-0 z-30"
      >
        <div
          ref={barRef}
          className="h-[1.5px] w-full origin-right"
          style={{
            backgroundColor: "var(--accent-gold)",
            transform: "scaleX(0)",
            opacity: 0,
          }}
        />
      </div>

      {/* Floating Wall-Less Top Bar */}
      <header className="pt-safe pointer-events-none fixed top-0 right-0 left-0 z-20">
        {/* Subtle fade veil only when scrolled past masthead */}
        <div
          aria-hidden="true"
          className="floating-header-fade pointer-events-none absolute inset-0 -bottom-4"
          style={{ opacity: showFloatingTitle ? 1 : 0 }}
        />

        <div className="relative mx-auto flex h-14 max-w-lg items-center justify-between gap-2 px-4">
          {/* Right (RTL): Circular 40×40 Back Button */}
          <button
            type="button"
            onClick={onBack}
            aria-label="بازگشت"
            className="floating-control pointer-events-auto flex h-10 w-10 shrink-0 items-center justify-center rounded-full active:scale-[0.94]"
            style={{ color: "var(--text-primary)" }}
          >
            <ArrowRight className="h-[18px] w-[18px]" strokeWidth={1.5} />
          </button>

          {/* Center: Scroll-Reactive Floating Title Pill */}
          <button
            type="button"
            onClick={handleScrollToTop}
            aria-hidden={!showFloatingTitle}
            tabIndex={showFloatingTitle ? 0 : -1}
            className="floating-control tabular-nums flex h-9 items-center justify-center rounded-full px-4 text-xs font-semibold active:scale-[0.96]"
            style={{
              color: "var(--text-primary)",
              borderColor: "var(--border-gold)",
              opacity: showFloatingTitle ? 1 : 0,
              transform: showFloatingTitle
                ? "translate3d(0, 0, 0)"
                : "translate3d(0, -8px, 0)",
              pointerEvents: showFloatingTitle ? "auto" : "none",
              transition:
                "transform 220ms var(--ease-out), opacity 220ms var(--ease-out)",
            }}
          >
            غزل {toPersianDigits(ghazal.id)}
          </button>

          {/* Left (RTL): Unified 3-action Floating Capsule (Bookmark, Share, آ) */}
          <div className="floating-control pointer-events-auto flex h-10 shrink-0 items-center gap-0.5 rounded-full px-1.5">
            <button
              type="button"
              onClick={handleBookmarkClick}
              aria-label={ghazal.is_bookmarked ? "حذف نشان" : "نشان کردن غزل"}
              className="tap-press flex h-9 w-9 items-center justify-center rounded-full"
              style={{
                color: ghazal.is_bookmarked
                  ? "var(--accent-gold)"
                  : "var(--text-muted)",
              }}
            >
              <span
                key={bmDropKey}
                className={bmDropKey > 0 ? "animate-ribbon-drop" : undefined}
              >
                <Bookmark
                  className="h-[18px] w-[18px]"
                  strokeWidth={1.5}
                  fill={ghazal.is_bookmarked ? "currentColor" : "none"}
                />
              </span>
            </button>

            <button
              type="button"
              onClick={handleShare}
              aria-label="کپی یا اشتراک‌گذاری غزل"
              className="tap-press flex h-9 w-9 items-center justify-center rounded-full"
              style={{
                color: copied ? "var(--accent-gold)" : "var(--text-muted)",
              }}
            >
              {copied ? (
                <span className="animate-scale-in">
                  <Check className="h-[18px] w-[18px]" strokeWidth={1.5} />
                </span>
              ) : (
                <Share2 className="h-[18px] w-[18px]" strokeWidth={1.5} />
              )}
            </button>

            <button
              type="button"
              onClick={() => setSettingsOpen((o) => !o)}
              aria-label="تنظیمات خواندن"
              aria-expanded={settingsOpen}
              className="tap-press flex h-9 w-9 items-center justify-center rounded-full text-[15px] font-semibold"
              style={{
                backgroundColor: settingsOpen
                  ? "var(--accent-gold-soft)"
                  : "transparent",
                color: settingsOpen
                  ? "var(--accent-gold)"
                  : "var(--text-primary)",
              }}
            >
              آ
            </button>
          </div>
        </div>
      </header>

      {/* Persian Reading Settings Popover */}
      <ReadingSettingsPopover
        open={settingsOpen}
        fontScale={fontScale}
        theme={theme}
        onChangeFontScale={handleFontStep}
        onSelectTheme={onSelectTheme}
        onClose={() => setSettingsOpen(false)}
      />

      {/* Scrollable Poem Body */}
      <main
        ref={mainRef}
        key={ghazal.id}
        {...swipeHandlers}
        className={`no-scrollbar min-h-0 flex-1 touch-pan-y overflow-x-hidden overflow-y-auto ${
          stepDir === "next"
            ? "animate-tab-left"
            : stepDir === "prev"
            ? "animate-tab-right"
            : ""
        }`}
      >
        <div
          className="mx-auto w-full max-w-lg px-4 pb-8"
          style={{ paddingTop: "calc(env(safe-area-inset-top, 0px) + 64px)" }}
        >
          {/* Editorial Book Masthead (observed sentinel for floating center pill) */}
          <div ref={mastheadRef} className="mb-5 text-center">
            {isOppositePeek && (
              <div className="mb-3 flex justify-center">
                <span
                  className="inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium"
                  style={{
                    backgroundColor: "var(--accent-gold-soft)",
                    borderColor: "var(--border-gold)",
                    color: "var(--accent-gold)",
                  }}
                >
                  <BookOpen className="h-3.5 w-3.5" strokeWidth={1.5} />
                  <span>صفحهٔ مقابل فال شما</span>
                </span>
              </div>
            )}

            <div className="flex items-center justify-center gap-3">
              <span
                aria-hidden="true"
                className="h-px w-12"
                style={{
                  background:
                    "linear-gradient(to left, var(--border-gold), transparent)",
                }}
              />
              <span
                aria-hidden="true"
                className="h-1.5 w-1.5 rotate-45"
                style={{ backgroundColor: "var(--accent-gold)" }}
              />
              <h1
                ref={headingRef}
                tabIndex={-1}
                className="tabular-nums text-xl font-semibold outline-none"
                style={{ color: "var(--text-primary)" }}
              >
                غزل {toPersianDigits(ghazal.id)}
              </h1>
              <span
                aria-hidden="true"
                className="h-1.5 w-1.5 rotate-45"
                style={{ backgroundColor: "var(--accent-gold)" }}
              />
              <span
                aria-hidden="true"
                className="h-px w-12"
                style={{
                  background:
                    "linear-gradient(to right, var(--border-gold), transparent)",
                }}
              />
            </div>
          </div>

          {/* Sacred Poem Frame */}
          <article className="gold-card animate-book-open relative rounded-3xl px-6 py-8">
            <CornerOrnament position="top-right" size={20} animate />
            <CornerOrnament position="top-left" size={20} animate />
            <CornerOrnament position="bottom-right" size={20} animate />
            <CornerOrnament position="bottom-left" size={20} animate />

            <div
              key={fontSettleKey}
              className={`space-y-6 ${
                fontSettleKey > 0 ? "animate-font-settle" : ""
              }`}
            >
              {ghazal.verses.map((v, idx) => {
                const isInspiring = v.verse_number === inspiringVerseNum;
                return (
                  <div key={v.verse_number} className="relative">
                    <div
                      onClick={isInspiring ? onOpenTafsir : undefined}
                      role={isInspiring ? "button" : undefined}
                      tabIndex={isInspiring ? 0 : undefined}
                      onKeyDown={
                        isInspiring
                          ? (e) => {
                              if (e.key === "Enter" || e.key === " ") {
                                e.preventDefault();
                                onOpenTafsir();
                              }
                            }
                          : undefined
                      }
                      className={`rounded-xl px-3 py-2 text-center ${
                        isInspiring ? "cursor-pointer border-r-2 pr-4" : ""
                      }`}
                      style={
                        isInspiring
                          ? {
                              backgroundColor: "var(--accent-gold-soft)",
                              borderColor: "var(--accent-gold)",
                            }
                          : undefined
                      }
                    >
                      <div className="mb-1.5 flex items-center justify-center gap-2">
                        <span
                          className="tabular-nums text-xs"
                          style={{
                            color: isInspiring
                              ? "var(--accent-gold)"
                              : "var(--text-muted)",
                          }}
                        >
                          {toPersianDigits(v.verse_number)}
                        </span>
                        {isInspiring && (
                          <span
                            className="text-xs font-medium"
                            style={{ color: "var(--accent-gold)" }}
                          >
                            بیت الهام‌بخش
                          </span>
                        )}
                      </div>
                      <p
                        className="font-poetry font-normal break-words"
                        style={{
                          fontSize: `${verseSizePx}px`,
                          lineHeight: `${lineHeightPx}px`,
                          color: "var(--text-primary)",
                        }}
                      >
                        {v.hemistich_1}
                      </p>
                      <p
                        className="font-poetry mt-1.5 font-normal break-words"
                        style={{
                          fontSize: `${verseSizePx}px`,
                          lineHeight: `${lineHeightPx}px`,
                          color: "var(--text-primary)",
                        }}
                      >
                        {v.hemistich_2}
                      </p>
                    </div>

                    {/* Signature hairline diamond divider between verses */}
                    {idx < ghazal.verses.length - 1 && (
                      <div
                        aria-hidden="true"
                        className="animate-diamond-rule mx-auto mt-5 flex w-24 items-center gap-2"
                        style={{
                          animationDelay: `${Math.min(idx * 24 + 60, 260)}ms`,
                        }}
                      >
                        <span
                          className="h-px flex-1"
                          style={{ backgroundColor: "var(--border-subtle)" }}
                        />
                        <span
                          className="h-1 w-1 rotate-45"
                          style={{ backgroundColor: "var(--border-gold)" }}
                        />
                        <span
                          className="h-px flex-1"
                          style={{ backgroundColor: "var(--border-subtle)" }}
                        />
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </article>

          {/* Opposite / Witness Ghazal Peek */}
          {oppositeGhazalId !== undefined &&
            !isOppositePeek &&
            onOpenOpposite && (
              <button
                type="button"
                onClick={() => onOpenOpposite(oppositeGhazalId)}
                className="paper-card tap-press mt-4 flex w-full items-center justify-between rounded-2xl border px-4 py-3.5 text-right"
                style={{ borderColor: "var(--border-gold)" }}
              >
                <div className="flex items-center gap-2.5">
                  <BookOpen
                    className="h-4 w-4 shrink-0"
                    strokeWidth={1.5}
                    style={{ color: "var(--accent-gold)" }}
                  />
                  <span
                    className="text-xs font-medium"
                    style={{ color: "var(--text-primary)" }}
                  >
                    غزل صفحهٔ مقابل
                  </span>
                </div>
                <div className="flex items-center gap-1.5">
                  <span
                    className="tabular-nums text-xs"
                    style={{ color: "var(--text-muted)" }}
                  >
                    غزل {toPersianDigits(oppositeGhazalId)}
                  </span>
                  <ChevronLeft
                    className="h-4 w-4 shrink-0"
                    strokeWidth={1.5}
                    style={{ color: "var(--text-muted)" }}
                  />
                </div>
              </button>
            )}

          {/* Accessible Prev/Next Ghazal Buttons */}
          <nav
            aria-label="جابه‌جایی بین غزل‌ها"
            className="mt-4 flex items-center justify-between gap-3"
          >
            <button
              type="button"
              onClick={() => onStepGhazal(-1)}
              disabled={ghazal.id <= 1}
              className="paper-card tap-press flex h-10 items-center gap-1.5 rounded-xl px-3.5 text-xs font-medium disabled:opacity-40"
              style={{ color: "var(--text-secondary)" }}
            >
              <ChevronRight className="h-4 w-4" strokeWidth={1.5} />
              <span className="tabular-nums">
                {ghazal.id > 1
                  ? `غزل ${toPersianDigits(ghazal.id - 1)}`
                  : "آغاز دیوان"}
              </span>
            </button>
            <button
              type="button"
              onClick={() => onStepGhazal(1)}
              disabled={ghazal.id >= 495}
              className="paper-card tap-press flex h-10 items-center gap-1.5 rounded-xl px-3.5 text-xs font-medium disabled:opacity-40"
              style={{ color: "var(--text-secondary)" }}
            >
              <span className="tabular-nums">
                {ghazal.id < 495
                  ? `غزل ${toPersianDigits(ghazal.id + 1)}`
                  : "پایان دیوان"}
              </span>
              <ChevronLeft className="h-4 w-4" strokeWidth={1.5} />
            </button>
          </nav>
        </div>
      </main>

      {/* Permanently Pinned Bottom Action Bar */}
      <footer
        className="pb-safe z-20 shrink-0 border-t"
        style={{
          backgroundColor: "var(--bg-surface)",
          borderColor: "var(--border-subtle)",
        }}
      >
        <div className="mx-auto flex max-w-lg items-center gap-3 px-4 py-3">
          <button
            type="button"
            onClick={onOpenTafsir}
            className="gold-btn flex h-11 flex-[1.5] items-center justify-center gap-2 rounded-xl px-4 text-sm font-semibold"
          >
            <BookOpenText
              className="h-[18px] w-[18px] shrink-0"
              strokeWidth={1.5}
            />
            <span>مشاهده تعبیر فال</span>
            <ChevronLeft className="h-4 w-4 shrink-0" strokeWidth={1.5} />
          </button>
          <button
            type="button"
            onPointerDown={() => {
              redrawStartRef.current = performance.now();
            }}
            onPointerCancel={() => {
              redrawStartRef.current = null;
            }}
            onClick={handleRedrawClick}
            className="gold-btn-outline flex h-11 flex-1 items-center justify-center gap-2 rounded-xl px-3 text-sm font-medium"
          >
            <span
              key={refreshTurnKey}
              className={
                refreshTurnKey > 0 ? "animate-refresh-turn flex" : "flex"
              }
            >
              <RefreshCw className="h-4 w-4 shrink-0" strokeWidth={1.5} />
            </span>
            <span>تفأل دوباره</span>
          </button>
        </div>
      </footer>
    </div>
  );
};
