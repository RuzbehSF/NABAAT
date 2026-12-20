import React from "react";
import { Bookmark, BookOpen, History, Home } from "lucide-react";
import type { TabKey } from "../types";

interface BottomNavProps {
  active: TabKey;
  onSelect: (tab: TabKey) => void;
}

const ITEMS: Array<{
  key: TabKey;
  label: string;
  Icon: React.FC<{ className?: string }>;
}> = [
  { key: "home", label: "خانه", Icon: Home },
  { key: "divan", label: "دیوان", Icon: BookOpen },
  { key: "bookmarks", label: "نشان‌شده‌ها", Icon: Bookmark },
  { key: "history", label: "تاریخچه", Icon: History },
];

export const BottomNav: React.FC<BottomNavProps> = ({ active, onSelect }) => {
  const activeIdx = Math.max(
    0,
    ITEMS.findIndex((item) => item.key === active)
  );

  return (
    <nav
      aria-label="منوی اصلی"
      className="pb-safe fixed right-0 bottom-0 left-0 z-30 border-t"
      style={{
        backgroundColor: "var(--bg-surface)",
        borderColor: "var(--border-subtle)",
        transition: "background-color 220ms var(--ease-out-expo)",
      }}
    >
      <div className="relative mx-auto grid max-w-md grid-cols-4 px-2">
        {/* Sliding active indicator pill (RTL: column 0 is on the right, moves left via negative X) */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute top-2.5 right-2 h-7 w-[calc((100%-16px)/4)] px-2"
          style={{
            transform: `translate3d(${-activeIdx * 100}%, 0, 0)`,
            transition: "transform 240ms var(--ease-out-expo)",
          }}
        >
          <div
            className="mx-auto h-full w-12 rounded-full"
            style={{ backgroundColor: "var(--accent-gold-soft)" }}
          />
        </div>

        {ITEMS.map(({ key, label, Icon }) => {
          const isActive = active === key;
          return (
            <button
              key={key}
              type="button"
              onClick={() => onSelect(key)}
              aria-current={isActive ? "page" : undefined}
              className="tap-press relative z-10 flex flex-col items-center justify-center gap-1 py-2.5 text-[11px] font-medium"
              style={{
                color: isActive
                  ? "var(--accent-gold)"
                  : "var(--text-secondary)",
              }}
            >
              <span
                className="flex h-7 w-12 items-center justify-center"
                style={{
                  transform: isActive
                    ? "translate3d(0, -1px, 0) scale(1.1)"
                    : "translate3d(0, 0, 0) scale(1)",
                  transition: "transform 200ms var(--ease-spring-soft)",
                }}
              >
                <Icon className="h-[19px] w-[19px]" />
              </span>
              <span>{label}</span>
            </button>
          );
        })}
      </div>
    </nav>
  );
};
