import React, { useEffect } from "react";
import { Minus, Moon, Plus, Sun } from "lucide-react";

interface ReadingSettingsPopoverProps {
  open: boolean;
  fontScale: number;
  theme: "dark" | "light";
  onChangeFontScale: (delta: number) => void;
  onSelectTheme: (theme: "dark" | "light") => void;
  onClose: () => void;
}

const SCALE_STEPS = [0.85, 0.95, 1.05, 1.2, 1.35];

function fontScaleLabel(scale: number): string {
  if (scale <= 0.9) return "کوچک";
  if (scale <= 1.05) return "عادی";
  if (scale <= 1.25) return "بزرگ";
  return "درشت";
}

function activeDotIndex(scale: number): number {
  let bestIdx = 0;
  let bestDist = Infinity;
  for (let i = 0; i < SCALE_STEPS.length; i++) {
    const d = Math.abs(scale - SCALE_STEPS[i]);
    if (d < bestDist) {
      bestDist = d;
      bestIdx = i;
    }
  }
  return bestIdx;
}

export const ReadingSettingsPopover: React.FC<ReadingSettingsPopoverProps> = ({
  open,
  fontScale,
  theme,
  onChangeFontScale,
  onSelectTheme,
  onClose,
}) => {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const dotIdx = activeDotIndex(fontScale);
  const canDecrease = fontScale > 0.86;
  const canIncrease = fontScale < 1.44;

  return (
    <>
      {/* Transparent click-catcher so live font preview remains completely clear */}
      <div
        aria-hidden="true"
        className="fixed inset-0 z-30"
        onClick={onClose}
      />

      <div
        role="dialog"
        aria-label="تنظیمات خواندن"
        data-no-swipe
        className="animate-popover-in fixed z-40 w-[240px] rounded-2xl border p-4"
        style={{
          left: "16px",
          top: "calc(env(safe-area-inset-top, 0px) + 60px)",
          backgroundColor: "var(--bg-surface)",
          borderColor: "var(--border-gold)",
          boxShadow:
            "0 14px 36px -8px rgba(0, 0, 0, 0.28), 0 4px 12px -2px rgba(0, 0, 0, 0.12)",
        }}
      >
        {/* Font Size Section */}
        <div>
          <div className="mb-3 flex items-center justify-between">
            <span
              className="text-xs font-medium"
              style={{ color: "var(--text-secondary)" }}
            >
              اندازهٔ متن
            </span>
            <span
              className="text-xs font-semibold"
              style={{ color: "var(--accent-gold)" }}
            >
              {fontScaleLabel(fontScale)}
            </span>
          </div>

          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => onChangeFontScale(-0.1)}
              disabled={!canDecrease}
              aria-label="کوچک‌تر کردن اندازه متن"
              className="tap-press flex h-9 w-9 shrink-0 items-center justify-center rounded-full border disabled:opacity-35"
              style={{
                backgroundColor: "var(--bg-canvas)",
                borderColor: "var(--border-subtle)",
                color: "var(--text-primary)",
              }}
            >
              <Minus className="h-4 w-4" strokeWidth={1.5} />
            </button>

            <div
              aria-hidden="true"
              className="flex flex-1 items-center justify-center gap-1.5"
            >
              {SCALE_STEPS.map((_, idx) => {
                const active = idx === dotIdx;
                return (
                  <span
                    key={idx}
                    className="rounded-full transition-colors duration-150"
                    style={{
                      width: active ? "16px" : "6px",
                      height: "6px",
                      backgroundColor: active
                        ? "var(--accent-gold)"
                        : "var(--border-gold)",
                      opacity: active ? 1 : 0.45,
                    }}
                  />
                );
              })}
            </div>

            <button
              type="button"
              onClick={() => onChangeFontScale(0.1)}
              disabled={!canIncrease}
              aria-label="بزرگ‌تر کردن اندازه متن"
              className="tap-press flex h-9 w-9 shrink-0 items-center justify-center rounded-full border disabled:opacity-35"
              style={{
                backgroundColor: "var(--bg-canvas)",
                borderColor: "var(--border-subtle)",
                color: "var(--text-primary)",
              }}
            >
              <Plus className="h-4 w-4" strokeWidth={1.5} />
            </button>
          </div>
        </div>

        {/* Hairline Divider */}
        <div
          className="my-3.5 h-px w-full"
          style={{ backgroundColor: "var(--border-subtle)" }}
        />

        {/* Theme Switcher */}
        <div>
          <span
            className="mb-2.5 block text-xs font-medium"
            style={{ color: "var(--text-secondary)" }}
          >
            حالت نمایش
          </span>
          <div
            className="grid grid-cols-2 gap-1 rounded-xl border p-1"
            style={{
              backgroundColor: "var(--bg-canvas)",
              borderColor: "var(--border-subtle)",
            }}
          >
            <button
              type="button"
              onClick={() => onSelectTheme("light")}
              aria-pressed={theme === "light"}
              className="tap-press flex h-9 items-center justify-center gap-1.5 rounded-lg text-xs font-medium"
              style={{
                backgroundColor:
                  theme === "light" ? "var(--bg-surface)" : "transparent",
                color:
                  theme === "light"
                    ? "var(--accent-gold)"
                    : "var(--text-muted)",
                boxShadow:
                  theme === "light"
                    ? "0 1px 4px rgba(31, 27, 22, 0.1)"
                    : "none",
              }}
            >
              <Sun className="h-4 w-4" strokeWidth={1.5} />
              <span>روز</span>
            </button>
            <button
              type="button"
              onClick={() => onSelectTheme("dark")}
              aria-pressed={theme === "dark"}
              className="tap-press flex h-9 items-center justify-center gap-1.5 rounded-lg text-xs font-medium"
              style={{
                backgroundColor:
                  theme === "dark" ? "var(--bg-surface)" : "transparent",
                color:
                  theme === "dark"
                    ? "var(--accent-gold)"
                    : "var(--text-muted)",
                boxShadow:
                  theme === "dark" ? "0 1px 4px rgba(0, 0, 0, 0.25)" : "none",
              }}
            >
              <Moon className="h-4 w-4" strokeWidth={1.5} />
              <span>شب</span>
            </button>
          </div>
        </div>
      </div>
    </>
  );
};
