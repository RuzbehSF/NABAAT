import React, { useEffect, useRef, useState } from "react";
import { ChevronLeft, Moon, Sun } from "lucide-react";
import { BookEdgeRiffle } from "../components/BookEdgeRiffle";
import { CornerOrnament } from "../components/CornerOrnament";
import { NabaatLogo } from "../components/NabaatLogo";
import type { FalEntropy, GhazalSummary, TabKey } from "../types";
import { hapticReady } from "../utils/haptics";
import { toPersianDigits } from "../utils/persian";

let hasPlayedHomeIntro = false;

const HOLD_FILL_MS = 1200;
const HOLD_TAP_THRESHOLD_MS = 180;
const HOLD_CANCEL_DIST_PX = 32;
const RING_RADIUS = 38;
const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS;

const HOLD_SAFE_STYLE: React.CSSProperties = {
  touchAction: "none",
  userSelect: "none",
  WebkitUserSelect: "none",
  WebkitTouchCallout: "none",
};

interface HomeScreenProps {
  theme: "dark" | "light";
  onToggleTheme: () => void;
  dailyGhazal: GhazalSummary | null;
  bookmarkCount: number;
  onTakeFal: (entropy?: FalEntropy) => Promise<void>;
  onOpenGhazal: (id: number) => void;
  onNavigateTab: (tab: TabKey) => void;
}

interface HoldSession {
  pointerId: number;
  startX: number;
  startY: number;
  startTime: number;
  vibrated: boolean;
  cancelled: boolean;
}

function buildEntropy(
  interactionMode: "tap" | "hold",
  startX: number,
  startY: number,
  durationMs: number
): FalEntropy {
  return {
    interaction_mode: interactionMode,
    duration_ms: Math.max(0, Math.round(durationMs)),
    x: Number(startX.toFixed(2)),
    y: Number(startY.toFixed(2)),
    riffle_ticks: 0,
    client_ts_ns: Math.floor((performance.now() % 1_000_000) * 1_000_000),
  };
}

export const HomeScreen: React.FC<HomeScreenProps> = ({
  theme,
  onToggleTheme,
  dailyGhazal,
  bookmarkCount,
  onTakeFal,
  onOpenGhazal,
  onNavigateTab,
}) => {
  const [isOpening, setIsOpening] = useState(false);
  const [isHolding, setIsHolding] = useState(false);
  const [playIntro] = useState(() => !hasPlayedHomeIntro);

  const ringRef = useRef<SVGCircleElement | null>(null);
  const rafRef = useRef(0);
  const sessionRef = useRef<HoldSession | null>(null);
  const handledPointerUpRef = useRef(false);

  useEffect(() => {
    hasPlayedHomeIntro = true;
    return () => {
      if (rafRef.current) window.cancelAnimationFrame(rafRef.current);
    };
  }, []);

  const resetRing = () => {
    if (rafRef.current) {
      window.cancelAnimationFrame(rafRef.current);
      rafRef.current = 0;
    }
    if (ringRef.current) {
      ringRef.current.style.strokeDashoffset = `${RING_CIRCUMFERENCE}`;
    }
    setIsHolding(false);
  };

  const triggerFal = async (entropy?: FalEntropy) => {
    if (isOpening) return;
    setIsOpening(true);
    try {
      await onTakeFal(entropy);
    } finally {
      setIsOpening(false);
    }
  };

  const prefersReducedMotion = () =>
    typeof window !== "undefined" &&
    window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

  const tickRing = () => {
    const s = sessionRef.current;
    if (!s || s.cancelled) {
      resetRing();
      return;
    }
    const elapsed = performance.now() - s.startTime;
    if (elapsed >= HOLD_TAP_THRESHOLD_MS) {
      setIsHolding(true);
      const progress = Math.min(1, elapsed / HOLD_FILL_MS);
      if (ringRef.current && !prefersReducedMotion()) {
        ringRef.current.style.strokeDashoffset = `${
          RING_CIRCUMFERENCE * (1 - progress)
        }`;
      }
      if (progress >= 1 && !s.vibrated) {
        s.vibrated = true;
        hapticReady();
      }
    }
    if (elapsed < HOLD_FILL_MS) {
      rafRef.current = window.requestAnimationFrame(tickRing);
    } else {
      rafRef.current = 0;
    }
  };

  const handleHoldDown = (e: React.PointerEvent<HTMLElement>) => {
    if (isOpening || !e.isPrimary) return;
    if (e.pointerType === "mouse" && e.button !== 0) return;

    handledPointerUpRef.current = false;
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Ignore if pointer capture is unavailable
    }
    sessionRef.current = {
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      startTime: performance.now(),
      vibrated: false,
      cancelled: false,
    };
    if (rafRef.current) window.cancelAnimationFrame(rafRef.current);
    rafRef.current = window.requestAnimationFrame(tickRing);
  };

  const handleHoldMove = (e: React.PointerEvent<HTMLElement>) => {
    const s = sessionRef.current;
    if (!s || s.pointerId !== e.pointerId || s.cancelled) return;
    const dist = Math.hypot(e.clientX - s.startX, e.clientY - s.startY);
    if (dist > HOLD_CANCEL_DIST_PX) {
      s.cancelled = true;
      sessionRef.current = null;
      resetRing();
    }
  };

  const handleHoldCancel = (e: React.PointerEvent<HTMLElement>) => {
    const s = sessionRef.current;
    if (s && s.pointerId === e.pointerId) {
      s.cancelled = true;
      sessionRef.current = null;
    }
    resetRing();
  };

  const handleHoldUp = (e: React.PointerEvent<HTMLElement>) => {
    const s = sessionRef.current;
    if (!s || s.pointerId !== e.pointerId) return;
    sessionRef.current = null;
    const holdMs = performance.now() - s.startTime;
    const cancelled = s.cancelled;
    resetRing();
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // Ignore if already released
    }
    if (cancelled) return;
    handledPointerUpRef.current = true;
    const mode = holdMs >= HOLD_TAP_THRESHOLD_MS ? "hold" : "tap";
    void triggerFal(buildEntropy(mode, e.clientX, e.clientY, holdMs));
  };

  // Keyboard & assistive click fallback (skip duplicate click after pointerup)
  const handleButtonClick = (e: React.MouseEvent<HTMLButtonElement>) => {
    if (handledPointerUpRef.current) {
      handledPointerUpRef.current = false;
      return;
    }
    void triggerFal(buildEntropy("tap", e.clientX, e.clientY, 0));
  };

  const stagger = (delayMs: number): React.CSSProperties | undefined =>
    playIntro ? { animationDelay: `${delayMs}ms` } : undefined;

  return (
    <div className="animate-enter no-scrollbar flex min-h-0 flex-1 flex-col overflow-x-hidden overflow-y-auto">
      <div
        className="mx-auto flex w-full max-w-lg flex-col px-5 pt-safe"
        style={{
          paddingBottom: "calc(env(safe-area-inset-bottom, 0px) + 108px)",
        }}
      >
        {/* Quiet Top Header — no boxed duplicate logo */}
        <header
          className={`flex items-center justify-between py-3 ${
            playIntro ? "animate-fade-up" : ""
          }`}
          style={stagger(0)}
        >
          <div className="flex items-center gap-2">
            <span style={{ color: "var(--accent-gold)" }}>
              <NabaatLogo size={22} />
            </span>
            <h1 className="text-base font-semibold">نبات</h1>
            <span className="text-xs" style={{ color: "var(--text-muted)" }}>
              دیوان کامل حافظ
            </span>
          </div>

          <button
            type="button"
            onClick={onToggleTheme}
            aria-label={
              theme === "dark" ? "تغییر به حالت روشن" : "تغییر به حالت تاریک"
            }
            className="tap-press relative flex h-10 w-10 items-center justify-center overflow-hidden rounded-full border"
            style={{
              backgroundColor: "var(--bg-surface)",
              borderColor: "var(--border-subtle)",
              color: "var(--text-secondary)",
            }}
          >
            <span
              aria-hidden="true"
              className="absolute inset-0 flex items-center justify-center"
              style={{
                opacity: theme === "dark" ? 1 : 0,
                transform:
                  theme === "dark"
                    ? "rotate(0deg) scale(1)"
                    : "rotate(-45deg) scale(0.75)",
                transition:
                  "transform 220ms var(--ease-out), opacity 180ms var(--ease-out)",
              }}
            >
              <Sun className="h-[18px] w-[18px]" strokeWidth={1.5} />
            </span>
            <span
              aria-hidden="true"
              className="absolute inset-0 flex items-center justify-center"
              style={{
                opacity: theme === "light" ? 1 : 0,
                transform:
                  theme === "light"
                    ? "rotate(0deg) scale(1)"
                    : "rotate(45deg) scale(0.75)",
                transition:
                  "transform 220ms var(--ease-out), opacity 180ms var(--ease-out)",
              }}
            >
              <Moon className="h-[18px] w-[18px]" strokeWidth={1.5} />
            </span>
          </button>
        </header>

        {/* Vertically balanced primary content */}
        <div className="flex flex-1 flex-col gap-3.5 py-1">
          {/* Sacred Intention Card — Hold-to-Intend on emblem or CTA button */}
          <section
            className={`gold-card gold-double-frame relative rounded-3xl px-6 py-6 text-center ${
              playIntro ? "animate-fade-up" : ""
            } ${isOpening ? "animate-fal-open" : ""}`}
            style={stagger(40)}
          >
            <CornerOrnament position="top-right" size={22} />
            <CornerOrnament position="top-left" size={22} />
            <CornerOrnament position="bottom-right" size={22} />
            <CornerOrnament position="bottom-left" size={22} />

            {/* Holdable Nabaat emblem surrounded by thin 1.5px antique-brass progress ring */}
            <div
              data-no-swipe
              onPointerDown={handleHoldDown}
              onPointerMove={handleHoldMove}
              onPointerUp={handleHoldUp}
              onPointerCancel={handleHoldCancel}
              onContextMenu={(e) => e.preventDefault()}
              aria-hidden="true"
              className="relative mx-auto mb-3 flex h-[76px] w-[76px] cursor-pointer items-center justify-center rounded-full"
              style={{
                ...HOLD_SAFE_STYLE,
                color: "var(--accent-gold)",
                transform: isHolding ? "scale(0.95)" : "scale(1)",
                opacity: isOpening ? 0.55 : 1,
                transition:
                  "transform 200ms var(--ease-out), opacity 200ms var(--ease-out)",
              }}
            >
              <svg
                width={76}
                height={76}
                viewBox="0 0 88 88"
                className="pointer-events-none absolute inset-0 -rotate-90"
              >
                <circle
                  cx={44}
                  cy={44}
                  r={RING_RADIUS}
                  fill="none"
                  stroke="var(--border-gold)"
                  strokeWidth={1}
                  opacity={isHolding ? 0.7 : 0.35}
                />
                <circle
                  ref={ringRef}
                  cx={44}
                  cy={44}
                  r={RING_RADIUS}
                  fill="none"
                  stroke="var(--accent-gold)"
                  strokeWidth={1.75}
                  strokeLinecap="round"
                  strokeDasharray={RING_CIRCUMFERENCE}
                  strokeDashoffset={RING_CIRCUMFERENCE}
                />
              </svg>
              <NabaatLogo size={38} />
            </div>

            <h2 className="text-xl leading-snug font-medium">
              نیت کنید و فال بگیرید
            </h2>
            <p
              className="mx-auto mt-2 max-w-[330px] text-balance text-sm leading-6"
              style={{ color: "var(--text-primary)" }}
            >
              ای حافظ شیرازی! تو محرم هر رازی! تو را به خدا و به شاخ نباتت قسم
              می‌دهم که هر چه صلاح و مصلحت می‌بینی برایم آشکار و آرزوی مرا
              برآورده سازی.
            </p>
            <p
              className="mx-auto mt-2 max-w-[300px] text-balance text-xs leading-5"
              style={{ color: "var(--text-secondary)" }}
            >
              برای شادی روح حافظ، صلوات یا فاتحه‌ای نثار نماییم!
            </p>

            {/* Signature brass diamond rule */}
            <div className="mx-auto my-3.5 flex w-28 items-center gap-2">
              <span
                className="h-px flex-1"
                style={{ backgroundColor: "var(--border-gold)" }}
              />
              <span
                className="h-1.5 w-1.5 rotate-45"
                style={{ backgroundColor: "var(--accent-gold)" }}
              />
              <span
                className="h-px flex-1"
                style={{ backgroundColor: "var(--border-gold)" }}
              />
            </div>

            <button
              type="button"
              data-no-swipe
              onPointerDown={handleHoldDown}
              onPointerMove={handleHoldMove}
              onPointerUp={handleHoldUp}
              onPointerCancel={handleHoldCancel}
              onContextMenu={(e) => e.preventDefault()}
              onClick={handleButtonClick}
              disabled={isOpening}
              style={HOLD_SAFE_STYLE}
              className="gold-btn flex h-12 w-full items-center justify-center gap-2 rounded-xl px-5 text-sm font-semibold disabled:opacity-90"
            >
              <span>
                {isOpening
                  ? "در حال گشودن دیوان"
                  : isHolding
                  ? "نیت کنید و رها کنید"
                  : "نیت و گشودن دیوان"}
              </span>
            </button>

            <p className="mt-2 text-xs" style={{ color: "var(--text-muted)" }}>
              ضربه یا نگه داشتن برای نیت
            </p>

            <BookEdgeRiffle
              disabled={isOpening}
              onRelease={(entropy) => void triggerFal(entropy)}
            />
          </section>

          {/* Daily Ghazal Preview */}
          {dailyGhazal && (
            <section
              className={playIntro ? "animate-fade-up" : ""}
              style={stagger(90)}
            >
              <div className="mb-2 flex items-center justify-between px-1">
                <h3
                  className="text-xs font-medium"
                  style={{ color: "var(--accent-gold)" }}
                >
                  غزل روز
                </h3>
                <span
                  className="tabular-nums text-xs"
                  style={{ color: "var(--text-muted)" }}
                >
                  غزل {toPersianDigits(dailyGhazal.id)}
                </span>
              </div>
              <button
                type="button"
                onClick={() => onOpenGhazal(dailyGhazal.id)}
                className="paper-card tap-press flex w-full items-center justify-between rounded-2xl px-5 py-4 text-right"
              >
                <div className="min-w-0 flex-1 pl-3">
                  <p className="font-poetry truncate text-base font-medium">
                    {dailyGhazal.title}
                  </p>
                </div>
                <ChevronLeft
                  className="h-[18px] w-[18px] shrink-0"
                  strokeWidth={1.5}
                  style={{ color: "var(--text-muted)" }}
                />
              </button>
            </section>
          )}

          {/* Quiet real stats linking straight to Bookmarks & Search */}
          <section
            className={`grid grid-cols-2 gap-3 ${
              playIntro ? "animate-fade-up" : ""
            }`}
            style={stagger(130)}
          >
            <button
              type="button"
              onClick={() => onNavigateTab("bookmarks")}
              className="paper-card tap-press rounded-2xl px-4 py-4 text-right"
            >
              <p className="text-xs" style={{ color: "var(--text-muted)" }}>
                نشان‌شده‌ها
              </p>
              <p
                key={bookmarkCount}
                className="animate-counter-roll tabular-nums mt-1.5 text-2xl font-medium"
              >
                {toPersianDigits(bookmarkCount)}
              </p>
            </button>
            <button
              type="button"
              onClick={() => onNavigateTab("search")}
              className="paper-card tap-press rounded-2xl px-4 py-4 text-right"
            >
              <p className="text-xs" style={{ color: "var(--text-muted)" }}>
                جستجو در دیوان
              </p>
              <p className="tabular-nums mt-1.5 text-2xl font-medium">۴۹۵</p>
            </button>
          </section>
        </div>
      </div>
    </div>
  );
};
