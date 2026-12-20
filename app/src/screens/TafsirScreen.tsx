import React, { useEffect, useRef, useState } from "react";
import {
  ArrowRight,
  Check,
  Compass,
  Heart,
  ImageDown,
  ScrollText,
  Share2,
  SunMedium,
} from "lucide-react";
import { CornerOrnament } from "../components/CornerOrnament";
import { NabaatLogo } from "../components/NabaatLogo";
import { useRevealOnce } from "../hooks/useRevealOnce";
import { useScrollProgress } from "../hooks/useScrollProgress";
import { useSwipe } from "../hooks/useSwipe";
import type { GhazalDetail } from "../types";
import { toPersianDigits } from "../utils/persian";
import { shareStoryCard } from "../utils/storyCard";

interface RevealSectionProps {
  children: React.ReactNode;
  delayMs?: number;
}

const RevealSection: React.FC<RevealSectionProps> = ({
  children,
  delayMs = 0,
}) => {
  const { ref, visible } = useRevealOnce<HTMLDivElement>();
  return (
    <div
      ref={ref}
      className={`reveal-card ${visible ? "is-visible" : ""}`}
      style={{ transitionDelay: `${delayMs}ms` }}
    >
      {children}
    </div>
  );
};

interface TafsirScreenProps {
  ghazal: GhazalDetail;
  theme: "dark" | "light";
  onBack: () => void;
  onToast: (msg: string, variant?: "success" | "error") => void;
}

export const TafsirScreen: React.FC<TafsirScreenProps> = ({
  ghazal,
  theme,
  onBack,
  onToast,
}) => {
  const [sharing, setSharing] = useState(false);
  const [sharedOk, setSharedOk] = useState(false);
  const sharedTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const headingRef = useRef<HTMLHeadingElement | null>(null);
  const { scrollRef, barRef } = useScrollProgress<HTMLElement, HTMLDivElement>(
    ghazal.id
  );

  // Move focus to heading once on mount for screen-reader/keyboard orientation
  useEffect(() => {
    headingRef.current?.focus({ preventScroll: true });
    return () => {
      if (sharedTimerRef.current) clearTimeout(sharedTimerRef.current);
    };
  }, []);

  // Swipe R→L pulls the parent ghazal (sitting to the right in RTL) back into view
  const swipeHandlers = useSwipe({
    onSwipeLeft: onBack,
  });

  const summaryParagraphs = (ghazal.tafsir_summary ?? "")
    .split(/\n\n+/)
    .map((p) => p.trim())
    .filter(Boolean);

  const [verse1, verse2] = (ghazal.inspiring_verse ?? "")
    .split("/")
    .map((s) => s.trim());

  const handleStoryShare = async () => {
    if (sharing) return;
    setSharing(true);
    try {
      const mode = await shareStoryCard(ghazal, theme);
      setSharedOk(true);
      if (sharedTimerRef.current) clearTimeout(sharedTimerRef.current);
      sharedTimerRef.current = setTimeout(() => setSharedOk(false), 1800);
      onToast(
        mode === "shared"
          ? "کارت تصویری به اشتراک گذاشته شد"
          : "کارت استوری ذخیره شد"
      );
    } catch (err) {
      if ((err as Error)?.name !== "AbortError") {
        onToast("ساخت یا اشتراک‌گذاری کارت ناموفق بود", "error");
      }
    } finally {
      setSharing(false);
    }
  };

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

      {/* Harmonized Floating Wall-Less Top Bar */}
      <header className="pt-safe pointer-events-none fixed top-0 right-0 left-0 z-20">
        <div
          aria-hidden="true"
          className="floating-header-fade pointer-events-none absolute inset-0 -bottom-3"
        />
        <div className="relative mx-auto flex h-14 max-w-lg items-center justify-between gap-2 px-4">
          <button
            type="button"
            onClick={onBack}
            aria-label="بازگشت به غزل"
            className="floating-control pointer-events-auto flex h-10 w-10 shrink-0 items-center justify-center rounded-full active:scale-[0.94]"
            style={{ color: "var(--text-primary)" }}
          >
            <ArrowRight className="h-[18px] w-[18px]" strokeWidth={1.5} />
          </button>

          <h1
            ref={headingRef}
            tabIndex={-1}
            className="floating-control tabular-nums flex h-9 items-center justify-center rounded-full px-4 text-xs font-semibold outline-none"
            style={{
              color: "var(--text-primary)",
              borderColor: "var(--border-gold)",
            }}
          >
            تعبیر غزل {toPersianDigits(ghazal.id)}
          </h1>

          <button
            type="button"
            onClick={handleStoryShare}
            disabled={sharing}
            aria-label="اشتراک‌گذاری کارت استوری"
            className="floating-control pointer-events-auto flex h-10 w-10 shrink-0 items-center justify-center rounded-full active:scale-[0.94] disabled:opacity-50"
            style={{ color: "var(--accent-gold)" }}
          >
            <Share2 className="h-[18px] w-[18px]" strokeWidth={1.5} />
          </button>
        </div>
      </header>

      {/* Single-Column Reading Flow (swipe R→L returns to ghazal) */}
      <main
        ref={scrollRef}
        {...swipeHandlers}
        className="no-scrollbar min-h-0 flex-1 touch-pan-y overflow-x-hidden overflow-y-auto"
      >
        <div
          className="mx-auto w-full max-w-lg space-y-4 px-4 pb-8"
          style={{ paddingTop: "calc(env(safe-area-inset-top, 0px) + 68px)" }}
        >
          {/* 1. تعبیر کلی فال (Quiet paper card) */}
          {summaryParagraphs.length > 0 && (
            <RevealSection delayMs={0}>
              <section className="paper-card rounded-2xl p-5">
                <div className="mb-3 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <ScrollText
                      className="h-4 w-4 shrink-0"
                      strokeWidth={1.5}
                      style={{ color: "var(--text-muted)" }}
                    />
                    <h2 className="text-[15px] font-semibold">تعبیر کلی فال</h2>
                  </div>
                  <span
                    className="tabular-nums text-xs"
                    style={{ color: "var(--text-muted)" }}
                  >
                    غزل {toPersianDigits(ghazal.id)}
                  </span>
                </div>
                <div
                  className="space-y-3 text-justify text-sm leading-8"
                  style={{ color: "var(--text-primary)" }}
                >
                  {summaryParagraphs.map((p, i) => (
                    <p key={i}>{p}</p>
                  ))}
                </div>
              </section>
            </RevealSection>
          )}

          {/* 2. بیت الهام‌بخش — Signature Highlight Moment (no nested double box) */}
          {(ghazal.inspiring_verse || ghazal.inspiring_explanation) && (
            <RevealSection delayMs={40}>
              <section className="gold-card relative rounded-2xl p-5">
                <CornerOrnament position="top-right" size={18} />
                <CornerOrnament position="top-left" size={18} />
                <div className="mb-4 flex items-center gap-2">
                  <span style={{ color: "var(--accent-gold)" }}>
                    <NabaatLogo size={16} />
                  </span>
                  <h2
                    className="text-[15px] font-semibold"
                    style={{ color: "var(--accent-gold)" }}
                  >
                    بیت الهام‌بخش
                  </h2>
                </div>

                {ghazal.inspiring_verse && (
                  <blockquote className="relative mb-4 pr-4 text-right">
                    <span
                      aria-hidden="true"
                      className="quote-bar-draw absolute top-0 right-0 bottom-0 w-[2px] rounded-full"
                      style={{ backgroundColor: "var(--accent-gold)" }}
                    />
                    <p className="font-poetry text-lg leading-9 font-medium">
                      {verse1}
                    </p>
                    {verse2 && (
                      <p className="font-poetry mt-1.5 text-lg leading-9 font-medium">
                        {verse2}
                      </p>
                    )}
                  </blockquote>
                )}

                {ghazal.inspiring_explanation && (
                  <p
                    className="text-justify text-sm leading-8"
                    style={{ color: "var(--text-secondary)" }}
                  >
                    {ghazal.inspiring_explanation}
                  </p>
                )}
              </section>
            </RevealSection>
          )}

          {/* 3. راهنمایی عملی */}
          {ghazal.practical_guide && (
            <RevealSection delayMs={40}>
              <section className="paper-card rounded-2xl p-5">
                <div className="mb-3 flex items-center gap-2">
                  <Compass
                    className="h-4 w-4 shrink-0"
                    strokeWidth={1.5}
                    style={{ color: "var(--text-muted)" }}
                  />
                  <h2 className="text-[15px] font-semibold">راهنمایی عملی</h2>
                </div>
                <p className="text-justify text-sm leading-8">{ghazal.practical_guide}</p>
              </section>
            </RevealSection>
          )}

          {/* 4. پیام احساسی و عاطفی */}
          {ghazal.emotional_message && (
            <RevealSection delayMs={40}>
              <section className="paper-card rounded-2xl p-5">
                <div className="mb-3 flex items-center gap-2">
                  <Heart
                    className="h-4 w-4 shrink-0"
                    strokeWidth={1.5}
                    style={{ color: "var(--text-muted)" }}
                  />
                  <h2 className="text-[15px] font-semibold">
                    پیام احساسی و عاطفی
                  </h2>
                </div>
                <p className="text-justify text-sm leading-8">{ghazal.emotional_message}</p>
              </section>
            </RevealSection>
          )}

          {/* 5. پیام معنوی */}
          {ghazal.spiritual_message && (
            <RevealSection delayMs={40}>
              <section className="paper-card rounded-2xl p-5">
                <div className="mb-3 flex items-center gap-2">
                  <SunMedium
                    className="h-4 w-4 shrink-0"
                    strokeWidth={1.5}
                    style={{ color: "var(--text-muted)" }}
                  />
                  <h2 className="text-[15px] font-semibold">پیام معنوی</h2>
                </div>
                <p className="text-justify text-sm leading-8">{ghazal.spiritual_message}</p>
              </section>
            </RevealSection>
          )}

          {/* 6. نتیجه نهایی فال */}
          {ghazal.final_result && (
            <RevealSection delayMs={40}>
              <section
                className="relative rounded-2xl border p-5"
                style={{
                  backgroundColor: "var(--accent-gold-soft)",
                  borderColor: "var(--border-gold)",
                }}
              >
                <CornerOrnament position="bottom-right" size={18} />
                <CornerOrnament position="bottom-left" size={18} />
                <h2
                  className="mb-2 text-[15px] font-semibold"
                  style={{ color: "var(--accent-gold)" }}
                >
                  نتیجه نهایی فال
                </h2>
                <p className="text-justify text-sm leading-8 font-normal">
                  {ghazal.final_result}
                </p>
              </section>
            </RevealSection>
          )}
        </div>
      </main>

      {/* Permanently Pinned Share Story PNG CTA */}
      <footer
        className="pb-safe z-20 shrink-0 border-t"
        style={{
          backgroundColor: "var(--bg-surface)",
          borderColor: "var(--border-subtle)",
        }}
      >
        <div className="mx-auto max-w-lg px-4 py-3">
          <button
            type="button"
            onClick={handleStoryShare}
            disabled={sharing}
            aria-busy={sharing}
            className="gold-btn flex h-11 w-full items-center justify-center gap-2 rounded-xl px-4 text-sm font-semibold disabled:opacity-80"
          >
            {sharedOk ? (
              <Check
                className="animate-scale-in h-[18px] w-[18px] shrink-0"
                strokeWidth={1.5}
              />
            ) : (
              <ImageDown
                className="h-[18px] w-[18px] shrink-0"
                strokeWidth={1.5}
              />
            )}
            <span>
              {sharing
                ? "در حال ساخت کارت"
                : sharedOk
                ? "کارت آماده شد"
                : "اشتراک‌گذاری کارت استوری"}
            </span>
          </button>
        </div>
      </footer>
    </div>
  );
};
