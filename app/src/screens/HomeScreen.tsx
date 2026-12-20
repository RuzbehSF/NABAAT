import React, { useEffect, useState } from "react";
import {
  Bookmark,
  BookOpen,
  ChevronLeft,
  History,
  Moon,
  Sparkles,
  Sun,
} from "lucide-react";
import { CornerOrnament } from "../components/CornerOrnament";
import { NabaatLogo } from "../components/NabaatLogo";
import type { GhazalSummary, TabKey } from "../types";
import { toPersianDigits } from "../utils/persian";

// Stagger entrance plays once per session, not on every tab switch
let hasPlayedHomeIntro = false;

interface HomeScreenProps {
  theme: "dark" | "light";
  onToggleTheme: () => void;
  dailyGhazal: GhazalSummary | null;
  onTakeFal: () => Promise<void>;
  onOpenGhazal: (id: number) => void;
  onNavigateTab: (tab: TabKey) => void;
}

export const HomeScreen: React.FC<HomeScreenProps> = ({
  theme,
  onToggleTheme,
  dailyGhazal,
  onTakeFal,
  onOpenGhazal,
  onNavigateTab,
}) => {
  const [isOpening, setIsOpening] = useState(false);
  const [playIntro] = useState(() => !hasPlayedHomeIntro);

  useEffect(() => {
    hasPlayedHomeIntro = true;
  }, []);

  const handleFalClick = async () => {
    if (isOpening) return;
    setIsOpening(true);
    try {
      await Promise.all([
        onTakeFal(),
        new Promise((resolve) => setTimeout(resolve, 440)),
      ]);
    } finally {
      setIsOpening(false);
    }
  };

  const stagger = (delayMs: number): React.CSSProperties | undefined =>
    playIntro ? { animationDelay: `${delayMs}ms` } : undefined;

  return (
    <div className="animate-enter mx-auto flex min-h-full max-w-md flex-col px-4 pt-safe pb-24">
      {/* Top App Bar */}
      <header
        className={`flex items-center justify-between py-4 ${
          playIntro ? "animate-fade-up" : ""
        }`}
        style={stagger(0)}
      >
        <div className="flex items-center gap-2.5">
          <span
            className="flex h-10 w-10 items-center justify-center rounded-xl border"
            style={{
              backgroundColor: "var(--accent-gold-soft)",
              borderColor: "var(--border-gold)",
              color: "var(--accent-gold)",
            }}
          >
            <NabaatLogo size={24} />
          </span>
          <div>
            <h1 className="text-base font-bold tracking-tight">نبات</h1>
            <p
              className="text-[11px]"
              style={{ color: "var(--text-secondary)" }}
            >
              دیوان و فال حافظ • ۴۹۵ غزل
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={onToggleTheme}
          aria-label={theme === "dark" ? "حالت روشن" : "حالت تاریک"}
          className="tap-press relative flex h-10 w-10 items-center justify-center overflow-hidden rounded-xl border"
          style={{
            backgroundColor: "var(--bg-surface)",
            borderColor: "var(--border-subtle)",
            color: "var(--accent-gold)",
          }}
        >
          <span
            className="absolute inset-0 flex items-center justify-center"
            style={{
              opacity: theme === "dark" ? 1 : 0,
              transform:
                theme === "dark"
                  ? "rotate(0deg) scale(1)"
                  : "rotate(-90deg) scale(0.65)",
              transition:
                "transform 220ms var(--ease-out-expo), opacity 180ms ease",
            }}
          >
            <Sun className="h-[19px] w-[19px]" />
          </span>
          <span
            className="absolute inset-0 flex items-center justify-center"
            style={{
              opacity: theme === "light" ? 1 : 0,
              transform:
                theme === "light"
                  ? "rotate(0deg) scale(1)"
                  : "rotate(90deg) scale(0.65)",
              transition:
                "transform 220ms var(--ease-out-expo), opacity 180ms ease",
            }}
          >
            <Moon className="h-[19px] w-[19px]" />
          </span>
        </button>
      </header>

      {/* Centerpiece Intention Card */}
      <section
        className={`gold-card relative mt-2 overflow-hidden rounded-3xl px-6 py-8 text-center ${
          playIntro ? "animate-fade-up" : ""
        } ${isOpening ? "animate-fal-open" : ""}`}
        style={stagger(40)}
      >
        {/* Signature radial golden light bloom during Fal ritual */}
        {isOpening && (
          <div
            aria-hidden="true"
            className="animate-gold-bloom pointer-events-none absolute inset-0 rounded-3xl"
            style={{
              background:
                "radial-gradient(circle at 50% 42%, rgba(201,164,92,0.34) 0%, rgba(201,164,92,0.08) 48%, transparent 72%)",
            }}
          />
        )}

        <CornerOrnament position="top-right" size={26} />
        <CornerOrnament position="top-left" size={26} />
        <CornerOrnament position="bottom-right" size={26} />
        <CornerOrnament position="bottom-left" size={26} />

        <div
          className="animate-breath relative mx-auto mb-5 flex h-16 w-16 items-center justify-center rounded-2xl border"
          style={{
            backgroundColor: "var(--accent-gold-soft)",
            borderColor: "var(--border-gold)",
            color: "var(--accent-gold)",
          }}
        >
          <NabaatLogo size={38} />
        </div>

        <h2 className="relative text-[22px] leading-snug font-bold">
          نیت کنید و فال بگیرید
        </h2>
        <p
          className="relative mx-auto mt-3 max-w-[260px] text-[13px] leading-7"
          style={{ color: "var(--text-secondary)" }}
        >
          چشم‌ها را ببندید، نیت کنید و صلوات یا فاتحه‌ای بخوانید
        </p>

        <div className="relative mx-auto my-5 flex w-36 items-center gap-2">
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
          onClick={handleFalClick}
          disabled={isOpening}
          className="gold-btn gold-btn-sheen relative flex w-full items-center justify-center gap-2 rounded-2xl px-5 py-3.5 text-[15px] font-bold shadow-md disabled:opacity-90"
        >
          <Sparkles className={`h-4 w-4 ${isOpening ? "animate-pop" : ""}`} />
          <span>{isOpening ? "در حال گشودن دیوان..." : "تفأل (گرفتن فال)"}</span>
        </button>
      </section>

      {/* Deterministic Daily Ghazal */}
      {dailyGhazal && (
        <section
          className={`mt-5 ${playIntro ? "animate-fade-up" : ""}`}
          style={stagger(95)}
        >
          <div className="mb-2 flex items-center justify-between px-1">
            <h3
              className="text-xs font-semibold"
              style={{ color: "var(--accent-gold)" }}
            >
              غزل روز
            </h3>
            <span
              className="text-[11px]"
              style={{ color: "var(--text-secondary)" }}
            >
              غزل {toPersianDigits(dailyGhazal.id)}
            </span>
          </div>
          <button
            type="button"
            onClick={() => onOpenGhazal(dailyGhazal.id)}
            className="gold-card tap-press flex w-full items-center justify-between rounded-2xl px-4 py-4 text-right"
          >
            <div className="min-w-0 flex-1 pl-3">
              <p className="truncate text-[14.5px] font-semibold">
                {dailyGhazal.title}
              </p>
              {dailyGhazal.metre && (
                <p
                  className="mt-1 truncate text-[11.5px]"
                  style={{ color: "var(--text-secondary)" }}
                >
                  {dailyGhazal.metre}
                </p>
              )}
            </div>
            <ChevronLeft
              className="h-5 w-5 shrink-0"
              style={{ color: "var(--accent-gold)" }}
            />
          </button>
        </section>
      )}

      {/* Quick Access Cards */}
      <section className="mt-5 space-y-2.5">
        {[
          {
            tab: "divan" as TabKey,
            title: "جستجو در دیوان (۴۹۵ غزل)",
            subtitle: "فهرست کامل، جستجوی آنی و فیلتر قافیه",
            Icon: BookOpen,
          },
          {
            tab: "bookmarks" as TabKey,
            title: "فال‌های نشان‌شده",
            subtitle: "غزل‌هایی که ذخیره کرده‌اید",
            Icon: Bookmark,
          },
          {
            tab: "history" as TabKey,
            title: "تاریخچه تفأل‌ها",
            subtitle: "مرور فال‌های پیشین شما",
            Icon: History,
          },
        ].map(({ tab, title, subtitle, Icon }, idx) => (
          <button
            key={tab}
            type="button"
            onClick={() => onNavigateTab(tab)}
            className={`tap-press flex w-full items-center gap-3.5 rounded-2xl border px-4 py-3.5 text-right ${
              playIntro ? "animate-fade-up" : ""
            }`}
            style={{
              backgroundColor: "var(--bg-surface)",
              borderColor: "var(--border-subtle)",
              ...(playIntro ? { animationDelay: `${135 + idx * 40}ms` } : {}),
            }}
          >
            <span
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl"
              style={{
                backgroundColor: "var(--bg-elevated)",
                color: "var(--accent-gold)",
              }}
            >
              <Icon className="h-[18px] w-[18px]" />
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-[13.5px] font-semibold">{title}</p>
              <p
                className="mt-0.5 text-[11.5px]"
                style={{ color: "var(--text-secondary)" }}
              >
                {subtitle}
              </p>
            </div>
            <ChevronLeft
              className="h-4 w-4 shrink-0"
              style={{ color: "var(--text-secondary)" }}
            />
          </button>
        ))}
      </section>
    </div>
  );
};
