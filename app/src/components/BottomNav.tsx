import React from "react";
import { Bookmark, BookOpen, Search, type LucideIcon } from "lucide-react";
import { NabaatLogo } from "./NabaatLogo";
import type { TabKey } from "../types";

interface BottomNavProps {
  active: TabKey;
  onSelect: (tab: TabKey) => void;
}

const PILL_ITEMS: Array<{
  key: Exclude<TabKey, "home">;
  label: string;
  Icon: LucideIcon;
}> = [
  { key: "divan", label: "دیوان", Icon: BookOpen },
  { key: "bookmarks", label: "نشان‌شده‌ها", Icon: Bookmark },
  { key: "search", label: "جستجو", Icon: Search },
];

export const BottomNav: React.FC<BottomNavProps> = ({ active, onSelect }) => {
  const isHome = active === "home";
  const subIdx = PILL_ITEMS.findIndex((item) => item.key === active);

  return (
    <nav
      aria-label="منوی اصلی"
      className="pointer-events-none fixed right-0 bottom-0 left-0 z-30"
      style={{
        paddingTop: "28px",
        paddingBottom: "calc(env(safe-area-inset-bottom, 0px) + 14px)",
        background:
          "linear-gradient(to top, color-mix(in srgb, var(--bg-canvas) 94%, transparent) 0%, color-mix(in srgb, var(--bg-canvas) 72%, transparent) 55%, transparent 100%)",
      }}
    >
      <div className="mx-auto flex max-w-lg items-center gap-3 px-4">
        {/* Right in RTL: Standalone circular Home button with clear label */}
        <button
          type="button"
          onClick={() => onSelect("home")}
          aria-label="خانه"
          aria-current={isHome ? "page" : undefined}
          className="pointer-events-auto flex h-14 w-14 shrink-0 flex-col items-center justify-center gap-0.5 rounded-full border active:scale-[0.94]"
          style={{
            background: isHome
              ? "var(--accent-gold-gradient)"
              : "var(--bg-surface)",
            borderColor: isHome
              ? "rgba(184, 144, 71, 0.5)"
              : "var(--border-subtle)",
            color: isHome ? "var(--accent-gold-text)" : "var(--text-muted)",
            boxShadow: isHome
              ? "inset 0 1px 0 rgba(255, 255, 255, 0.25), 0 12px 26px -6px rgba(155, 116, 46, 0.36)"
              : "0 10px 24px -6px rgba(0, 0, 0, 0.16), 0 4px 10px -2px rgba(0, 0, 0, 0.08)",
            transition:
              "transform 120ms var(--ease-out), background 200ms var(--ease-out), border-color 200ms var(--ease-out), color 200ms var(--ease-out)",
          }}
        >
          <span
            className="flex items-center justify-center"
            style={{
              transform: isHome ? "scale(1.06)" : "scale(1)",
              transition: "transform 180ms var(--ease-out)",
            }}
          >
            <NabaatLogo size={19} />
          </span>
          <span className="text-[11px] leading-none font-medium">خانه</span>
        </button>

        {/* Left in RTL: Floating 3-tab capsule */}
        <div
          className="pointer-events-auto relative grid h-14 flex-1 grid-cols-3 rounded-full border p-1"
          style={{
            backgroundColor: "var(--bg-surface)",
            borderColor: "var(--border-subtle)",
            boxShadow:
              "0 12px 30px -6px rgba(0, 0, 0, 0.22), 0 4px 10px -2px rgba(0, 0, 0, 0.10)",
            transition: "background-color 220ms var(--ease-out)",
          }}
        >
          {/* Sliding inner pill (outer 56px/28r - 4px pad = inner 48px/24r) */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute top-1 right-1 bottom-1 w-[calc((100%-8px)/3)] rounded-full"
            style={{
              backgroundColor: "var(--bg-elevated)",
              opacity: subIdx >= 0 ? 1 : 0,
              transform: `translate3d(${-Math.max(0, subIdx) * 100}%, 0, 0) scale(${
                subIdx >= 0 ? 1 : 0.92
              })`,
              transition:
                "transform 220ms var(--ease-out), opacity 180ms var(--ease-out)",
            }}
          />

          {PILL_ITEMS.map(({ key, label, Icon }) => {
            const isActive = active === key;
            return (
              <button
                key={key}
                type="button"
                onClick={() => onSelect(key)}
                aria-current={isActive ? "page" : undefined}
                className="relative z-10 flex flex-col items-center justify-center gap-0.5 rounded-full px-1 text-[11px] font-medium whitespace-nowrap active:scale-[0.95]"
                style={{
                  color: isActive ? "var(--text-primary)" : "var(--text-muted)",
                  transition:
                    "transform 120ms var(--ease-out), color 180ms var(--ease-out)",
                }}
              >
                <span
                  style={{
                    color: isActive ? "var(--accent-gold)" : "inherit",
                    transform: isActive
                      ? "translate3d(0, -1px, 0) scale(1.06)"
                      : "translate3d(0, 0, 0) scale(1)",
                    transition:
                      "transform 180ms var(--ease-out), color 180ms var(--ease-out)",
                  }}
                >
                  <Icon className="h-[18px] w-[18px]" strokeWidth={1.5} />
                </span>
                <span>{label}</span>
              </button>
            );
          })}
        </div>
      </div>
    </nav>
  );
};
