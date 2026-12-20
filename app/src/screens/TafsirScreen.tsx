import React, { useState } from "react";
import {
  ArrowRight,
  Compass,
  Heart,
  ImageDown,
  ScrollText,
  Sparkles,
  SunMedium,
} from "lucide-react";
import { CornerOrnament } from "../components/CornerOrnament";
import { useRevealOnce } from "../hooks/useRevealOnce";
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
  onToast: (msg: string) => void;
}

export const TafsirScreen: React.FC<TafsirScreenProps> = ({
  ghazal,
  theme,
  onBack,
  onToast,
}) => {
  const [sharing, setSharing] = useState(false);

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
      onToast(
        mode === "shared"
          ? "کارت تصویری با موفقیت به اشتراک گذاشته شد"
          : "کارت استوری (۱۰۸۰×۱۹۲۰) ذخیره شد"
      );
    } catch (err) {
      if ((err as Error)?.name !== "AbortError") {
        onToast("ساخت یا اشتراک‌گذاری کارت با خطا مواجه شد");
      }
    } finally {
      setSharing(false);
    }
  };

  return (
    <div className="flex min-h-full flex-col">
      {/* RTL Top App Bar */}
      <header
        className="pt-safe sticky top-0 z-20 border-b backdrop-blur-md"
        style={{
          backgroundColor:
            "color-mix(in srgb, var(--bg-canvas) 90%, transparent)",
          borderColor: "var(--border-subtle)",
        }}
      >
        <div className="mx-auto flex h-14 max-w-md items-center gap-2 px-3">
          <button
            type="button"
            onClick={onBack}
            aria-label="بازگشت به غزل"
            className="tap-press flex h-10 w-10 shrink-0 items-center justify-center rounded-xl"
            style={{ color: "var(--text-primary)" }}
          >
            <ArrowRight className="h-5 w-5" />
          </button>
          <div className="min-w-0">
            <h1 className="truncate text-[14.5px] font-bold">تعبیر جامع فال</h1>
            <p
              className="truncate text-[11px]"
              style={{ color: "var(--accent-gold)" }}
            >
              غزل {toPersianDigits(ghazal.id)} — {ghazal.title}
            </p>
          </div>
        </div>
      </header>

      {/* Single-Column Vertical Stack with once-only scroll reveal */}
      <main className="mx-auto w-full max-w-md flex-1 space-y-4 px-4 pt-4 pb-10">
        {/* 1. تعبیر کلی فال */}
        {summaryParagraphs.length > 0 && (
          <RevealSection delayMs={0}>
            <section
              className="rounded-2xl border p-5"
              style={{
                backgroundColor: "var(--bg-surface)",
                borderColor: "var(--border-subtle)",
              }}
            >
              <div className="mb-3 flex items-center gap-2">
                <ScrollText
                  className="h-4 w-4 shrink-0"
                  style={{ color: "var(--accent-gold)" }}
                />
                <h2 className="text-[14.5px] font-bold">تعبیر کلی فال</h2>
              </div>
              <div
                className="space-y-3 text-[14px] leading-8"
                style={{ color: "var(--text-primary)" }}
              >
                {summaryParagraphs.map((p, i) => (
                  <p key={i}>{p}</p>
                ))}
              </div>
            </section>
          </RevealSection>
        )}

        {/* 2. بیت الهام‌بخش */}
        {(ghazal.inspiring_verse || ghazal.inspiring_explanation) && (
          <RevealSection delayMs={45}>
            <section className="gold-card relative overflow-hidden rounded-2xl p-5">
              <CornerOrnament position="top-right" size={18} />
              <CornerOrnament position="top-left" size={18} />
              <div className="mb-3 flex items-center gap-2">
                <span className="animate-breath">
                  <Sparkles
                    className="h-4 w-4 shrink-0"
                    style={{ color: "var(--accent-gold)" }}
                  />
                </span>
                <h2
                  className="text-[14.5px] font-bold"
                  style={{ color: "var(--accent-gold)" }}
                >
                  بیت الهام‌بخش
                </h2>
              </div>

              {ghazal.inspiring_verse && (
                <blockquote
                  className="mb-3.5 rounded-xl border px-4 py-4 text-center"
                  style={{
                    backgroundColor: "var(--accent-gold-soft)",
                    borderColor: "var(--border-gold)",
                  }}
                >
                  <p className="text-[15px] leading-8 font-bold">{verse1}</p>
                  {verse2 && (
                    <p className="mt-1 text-[15px] leading-8 font-bold">
                      {verse2}
                    </p>
                  )}
                </blockquote>
              )}

              {ghazal.inspiring_explanation && (
                <p
                  className="text-[13.5px] leading-8"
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
          <RevealSection delayMs={70}>
            <section
              className="rounded-2xl border p-5"
              style={{
                backgroundColor: "var(--bg-surface)",
                borderColor: "var(--border-subtle)",
              }}
            >
              <div className="mb-2.5 flex items-center gap-2">
                <Compass
                  className="h-4 w-4 shrink-0"
                  style={{ color: "var(--accent-gold)" }}
                />
                <h2 className="text-[14.5px] font-bold">راهنمایی عملی</h2>
              </div>
              <p className="text-[14px] leading-8">{ghazal.practical_guide}</p>
            </section>
          </RevealSection>
        )}

        {/* 4. پیام احساسی و عاطفی */}
        {ghazal.emotional_message && (
          <RevealSection delayMs={40}>
            <section
              className="rounded-2xl border p-5"
              style={{
                backgroundColor: "var(--bg-surface)",
                borderColor: "var(--border-subtle)",
              }}
            >
              <div className="mb-2.5 flex items-center gap-2">
                <Heart
                  className="h-4 w-4 shrink-0"
                  style={{ color: "var(--accent-gold)" }}
                />
                <h2 className="text-[14.5px] font-bold">پیام احساسی و عاطفی</h2>
              </div>
              <p className="text-[14px] leading-8">
                {ghazal.emotional_message}
              </p>
            </section>
          </RevealSection>
        )}

        {/* 5. پیام معنوی */}
        {ghazal.spiritual_message && (
          <RevealSection delayMs={40}>
            <section
              className="rounded-2xl border p-5"
              style={{
                backgroundColor: "var(--bg-surface)",
                borderColor: "var(--border-subtle)",
              }}
            >
              <div className="mb-2.5 flex items-center gap-2">
                <SunMedium
                  className="h-4 w-4 shrink-0"
                  style={{ color: "var(--accent-gold)" }}
                />
                <h2 className="text-[14.5px] font-bold">پیام معنوی</h2>
              </div>
              <p className="text-[14px] leading-8">
                {ghazal.spiritual_message}
              </p>
            </section>
          </RevealSection>
        )}

        {/* 6. نتیجه نهایی فال */}
        {ghazal.final_result && (
          <RevealSection delayMs={50}>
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
                className="mb-2.5 text-[15px] font-bold"
                style={{ color: "var(--accent-gold)" }}
              >
                نتیجه نهایی فال
              </h2>
              <p className="text-[14.5px] leading-8 font-medium">
                {ghazal.final_result}
              </p>
            </section>
          </RevealSection>
        )}

        {/* Share Story PNG CTA */}
        <RevealSection delayMs={60}>
          <div className="pb-safe pt-2">
            <button
              type="button"
              onClick={handleStoryShare}
              disabled={sharing}
              className={`gold-btn flex w-full items-center justify-center gap-2 rounded-2xl px-4 py-3.5 text-[14px] font-bold shadow-md disabled:opacity-80 ${
                sharing ? "animate-pulse-soft" : ""
              }`}
            >
              <ImageDown className="h-4 w-4" />
              <span>
                {sharing
                  ? "در حال آماده‌سازی کارت..."
                  : "اشتراک‌گذاری کارت تصویری (استوری)"}
              </span>
            </button>
          </div>
        </RevealSection>
      </main>
    </div>
  );
};
