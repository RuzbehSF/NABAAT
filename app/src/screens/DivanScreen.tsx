import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  Bookmark,
  ChevronLeft,
  History,
  Search,
  Trash2,
  X,
} from "lucide-react";
import { api } from "../api";
import type { GhazalSummary, HistoryEntry } from "../types";
import {
  formatPersianDateTime,
  rhymeChipLabel,
  toPersianDigits,
} from "../utils/persian";

interface DivanScreenProps {
  mode: "divan" | "bookmarks" | "history";
  rhymeLetters: string[];
  refreshKey: number;
  onOpenGhazal: (id: number) => void;
  onToast: (msg: string) => void;
}

const PAGE_SIZE = 40;

export const DivanScreen: React.FC<DivanScreenProps> = ({
  mode,
  rhymeLetters,
  refreshKey,
  onOpenGhazal,
  onToast,
}) => {
  const [query, setQuery] = useState("");
  const [debouncedQuery, setDebouncedQuery] = useState("");
  const [selectedRhyme, setSelectedRhyme] = useState<string | null>(null);
  const [items, setItems] = useState<GhazalSummary[]>([]);
  const [historyItems, setHistoryItems] = useState<HistoryEntry[]>([]);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(false);
  const [confirmClear, setConfirmClear] = useState(false);
  const [removingIds, setRemovingIds] = useState<Set<number>>(() => new Set());
  const chipRefs = useRef<Record<string, HTMLButtonElement | null>>({});

  // 150ms debounce for instant FTS5 search
  useEffect(() => {
    const timer = setTimeout(() => setDebouncedQuery(query), 150);
    return () => clearTimeout(timer);
  }, [query]);

  const loadList = useCallback(
    async (offset: number, append: boolean) => {
      setLoading(true);
      try {
        if (mode === "history") {
          const hist = await api.getHistory(150);
          setHistoryItems(hist);
          setHasMore(false);
          return;
        }
        const results = await api.searchGhazals(
          debouncedQuery,
          selectedRhyme,
          mode === "bookmarks",
          PAGE_SIZE,
          offset
        );
        setItems((prev) => (append ? [...prev, ...results] : results));
        setHasMore(results.length === PAGE_SIZE);
      } finally {
        setLoading(false);
      }
    },
    [mode, debouncedQuery, selectedRhyme]
  );

  useEffect(() => {
    void loadList(0, false);
  }, [loadList, refreshKey]);

  const handleSelectRhyme = (letter: string | null) => {
    const next = selectedRhyme === letter ? null : letter;
    setSelectedRhyme(next);
    const key = next ?? "__all__";
    const el = chipRefs.current[key];
    if (el) {
      el.scrollIntoView({
        behavior: "smooth",
        inline: "center",
        block: "nearest",
      });
    }
  };

  const handleRemoveBookmark = async (
    e: React.MouseEvent,
    ghazalId: number
  ) => {
    e.stopPropagation();
    if (removingIds.has(ghazalId)) return;
    setRemovingIds((prev) => new Set(prev).add(ghazalId));
    await api.toggleBookmark(ghazalId);
    onToast("از نشان‌شده‌ها حذف شد");
    setTimeout(() => {
      setItems((prev) => prev.filter((item) => item.id !== ghazalId));
      setRemovingIds((prev) => {
        const copy = new Set(prev);
        copy.delete(ghazalId);
        return copy;
      });
    }, 200);
  };

  const handleClearHistory = async () => {
    await api.clearHistory();
    setHistoryItems([]);
    setConfirmClear(false);
    onToast("تاریخچه تفأل‌ها پاک شد");
  };

  const titleMap = {
    divan: "دیوان حافظ",
    bookmarks: "فال‌های نشان‌شده",
    history: "تاریخچه تفأل‌ها",
  };

  return (
    <div className="animate-enter mx-auto flex min-h-full max-w-md flex-col px-4 pt-safe pb-24">
      {/* Header */}
      <header className="flex items-center justify-between py-4">
        <h1 className="text-lg font-bold">{titleMap[mode]}</h1>
        {mode === "history" && historyItems.length > 0 && !confirmClear && (
          <button
            type="button"
            onClick={() => setConfirmClear(true)}
            className="tap-press animate-scale-in flex items-center gap-1 rounded-xl border px-3 py-1.5 text-xs font-medium"
            style={{
              borderColor: "var(--border-subtle)",
              color: "var(--danger)",
              backgroundColor: "var(--bg-surface)",
            }}
          >
            <Trash2 className="h-3.5 w-3.5" />
            <span>پاک کردن تاریخچه</span>
          </button>
        )}
      </header>

      {/* Inline Clear Confirmation */}
      {mode === "history" && confirmClear && (
        <div
          className="animate-fade-up mb-3 flex items-center justify-between gap-2 rounded-2xl border px-4 py-3"
          style={{
            backgroundColor: "var(--bg-surface)",
            borderColor: "var(--danger)",
          }}
        >
          <p className="text-xs font-medium">تمام تاریخچه تفأل‌ها پاک شود؟</p>
          <div className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              onClick={handleClearHistory}
              className="tap-press rounded-xl px-3 py-1.5 text-xs font-bold text-white"
              style={{ backgroundColor: "var(--danger)" }}
            >
              بله، پاک کن
            </button>
            <button
              type="button"
              onClick={() => setConfirmClear(false)}
              className="tap-press rounded-xl border px-3 py-1.5 text-xs"
              style={{
                borderColor: "var(--border-subtle)",
                color: "var(--text-secondary)",
              }}
            >
              انصراف
            </button>
          </div>
        </div>
      )}

      {/* Search + Rhyme Chips (Divan & Bookmarks) */}
      {mode !== "history" && (
        <>
          <div
            className="search-shell flex items-center gap-2 rounded-2xl border px-3.5 py-2.5"
            style={{
              backgroundColor: "var(--bg-surface)",
              borderColor: "var(--border-subtle)",
            }}
          >
            <Search
              className="h-4 w-4 shrink-0"
              style={{ color: "var(--text-secondary)" }}
            />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="جستجو در متن غزل، شماره یا تعبیر..."
              className="w-full bg-transparent text-[13.5px] outline-none placeholder:text-[12.5px]"
              style={{ color: "var(--text-primary)" }}
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery("")}
                aria-label="پاک کردن جستجو"
                className="animate-scale-in tap-press flex h-6 w-6 shrink-0 items-center justify-center rounded-full"
                style={{
                  backgroundColor: "var(--bg-elevated)",
                  color: "var(--text-secondary)",
                }}
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          {/* Horizontal Scrollable Persian Rhyme Letter Chips */}
          {rhymeLetters.length > 0 && (
            <div className="no-scrollbar -mx-4 mt-3 flex gap-1.5 overflow-x-auto px-4 pb-1">
              <button
                ref={(el) => {
                  chipRefs.current.__all__ = el;
                }}
                type="button"
                onClick={() => handleSelectRhyme(null)}
                className="tap-press shrink-0 rounded-full border px-3.5 py-1.5 text-xs font-medium"
                style={{
                  backgroundColor:
                    selectedRhyme === null
                      ? "var(--accent-gold)"
                      : "var(--bg-surface)",
                  borderColor:
                    selectedRhyme === null
                      ? "var(--accent-gold)"
                      : "var(--border-subtle)",
                  color:
                    selectedRhyme === null
                      ? "var(--accent-gold-text)"
                      : "var(--text-secondary)",
                }}
              >
                همه
              </button>
              {rhymeLetters.map((letter) => {
                const active = selectedRhyme === letter;
                return (
                  <button
                    key={letter}
                    ref={(el) => {
                      chipRefs.current[letter] = el;
                    }}
                    type="button"
                    onClick={() => handleSelectRhyme(letter)}
                    className="tap-press shrink-0 rounded-full border px-3.5 py-1.5 text-xs font-medium"
                    style={{
                      backgroundColor: active
                        ? "var(--accent-gold)"
                        : "var(--bg-surface)",
                      borderColor: active
                        ? "var(--accent-gold)"
                        : "var(--border-subtle)",
                      color: active
                        ? "var(--accent-gold-text)"
                        : "var(--text-primary)",
                    }}
                  >
                    {rhymeChipLabel(letter)}
                  </button>
                );
              })}
            </div>
          )}
        </>
      )}

      {/* Results List */}
      <div className="mt-4 flex-1 space-y-2">
        {mode === "history" ? (
          historyItems.length === 0 && !loading ? (
            <div
              className="animate-fade-up mt-10 flex flex-col items-center rounded-3xl border px-6 py-12 text-center"
              style={{
                backgroundColor: "var(--bg-surface)",
                borderColor: "var(--border-subtle)",
              }}
            >
              <History
                className="mb-3 h-9 w-9"
                style={{ color: "var(--accent-gold)", opacity: 0.7 }}
              />
              <p className="text-sm font-semibold">تاریخچه‌ای ثبت نشده است</p>
              <p
                className="mt-1.5 text-xs leading-6"
                style={{ color: "var(--text-secondary)" }}
              >
                با گرفتن اولین تفأل در صفحه خانه، غزل‌های شما اینجا ثبت می‌شوند.
              </p>
            </div>
          ) : (
            historyItems.map((entry, idx) => (
              <button
                key={entry.id}
                type="button"
                onClick={() => onOpenGhazal(entry.ghazal_id)}
                className="tap-press animate-fade-up flex w-full items-center justify-between gap-3 rounded-2xl border px-4 py-3.5 text-right"
                style={{
                  backgroundColor: "var(--bg-surface)",
                  borderColor: "var(--border-subtle)",
                  animationDelay: `${Math.min(idx * 18, 180)}ms`,
                }}
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <span
                      className="text-[11px] font-semibold"
                      style={{ color: "var(--accent-gold)" }}
                    >
                      غزل {toPersianDigits(entry.ghazal_id)}
                    </span>
                    <span
                      className="text-[10.5px]"
                      style={{ color: "var(--text-secondary)" }}
                    >
                      • {formatPersianDateTime(entry.created_at)}
                    </span>
                  </div>
                  <p className="mt-1 truncate text-[13.5px] font-medium">
                    {entry.title}
                  </p>
                </div>
                <ChevronLeft
                  className="h-4 w-4 shrink-0"
                  style={{ color: "var(--text-secondary)" }}
                />
              </button>
            ))
          )
        ) : items.length === 0 && !loading ? (
          <div
            className="animate-fade-up mt-10 flex flex-col items-center rounded-3xl border px-6 py-12 text-center"
            style={{
              backgroundColor: "var(--bg-surface)",
              borderColor: "var(--border-subtle)",
            }}
          >
            {mode === "bookmarks" ? (
              <Bookmark
                className="mb-3 h-9 w-9"
                style={{ color: "var(--accent-gold)", opacity: 0.7 }}
              />
            ) : (
              <Search
                className="mb-3 h-9 w-9"
                style={{ color: "var(--accent-gold)", opacity: 0.7 }}
              />
            )}
            <p className="text-sm font-semibold">
              {mode === "bookmarks"
                ? "هنوز غزلی نشان‌گذاری نشده است"
                : "نتیجه‌ای یافت نشد"}
            </p>
            <p
              className="mt-1.5 text-xs leading-6"
              style={{ color: "var(--text-secondary)" }}
            >
              {mode === "bookmarks"
                ? "در صفحه خواندن هر غزل، آیکون نشان‌گذاری را لمس کنید."
                : "عبارت، شماره غزل (۱ تا ۴۹۵) یا فیلتر قافیه را تغییر دهید."}
            </p>
          </div>
        ) : (
          <>
            {items.map((item) => {
              const isRemoving = removingIds.has(item.id);
              return (
                <div
                  key={item.id}
                  role="button"
                  tabIndex={0}
                  onClick={() => onOpenGhazal(item.id)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      onOpenGhazal(item.id);
                    }
                  }}
                  className={`tap-press flex w-full cursor-pointer items-center justify-between gap-3 rounded-2xl border px-4 py-3.5 text-right ${
                    isRemoving ? "row-removing" : ""
                  }`}
                  style={{
                    backgroundColor: "var(--bg-surface)",
                    borderColor: "var(--border-subtle)",
                  }}
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span
                        className="text-[11px] font-semibold"
                        style={{ color: "var(--accent-gold)" }}
                      >
                        غزل {toPersianDigits(item.id)}
                      </span>
                      {item.rhyme && (
                        <span
                          className="rounded-md px-1.5 py-0.5 text-[10px]"
                          style={{
                            backgroundColor: "var(--bg-elevated)",
                            color: "var(--text-secondary)",
                          }}
                        >
                          {item.rhyme}
                        </span>
                      )}
                    </div>
                    <p className="mt-1 truncate text-[13.5px] font-medium">
                      {item.title}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-1.5">
                    {mode === "bookmarks" ? (
                      <button
                        type="button"
                        onClick={(e) => void handleRemoveBookmark(e, item.id)}
                        aria-label="حذف از نشان‌شده‌ها"
                        className="tap-press flex h-8 w-8 items-center justify-center rounded-lg"
                        style={{ color: "var(--accent-gold)" }}
                      >
                        <Bookmark className="h-4 w-4" fill="currentColor" />
                      </button>
                    ) : (
                      item.is_bookmarked && (
                        <Bookmark
                          className="h-3.5 w-3.5"
                          style={{ color: "var(--accent-gold)" }}
                          fill="currentColor"
                        />
                      )
                    )}
                    <ChevronLeft
                      className="h-4 w-4"
                      style={{ color: "var(--text-secondary)" }}
                    />
                  </div>
                </div>
              );
            })}

            {hasMore && (
              <button
                type="button"
                onClick={() => void loadList(items.length, true)}
                disabled={loading}
                className="gold-btn-outline mt-2 w-full rounded-2xl py-3 text-xs font-semibold disabled:opacity-60"
              >
                {loading ? "در حال بارگذاری..." : "نمایش بیشتر"}
              </button>
            )}
          </>
        )}
      </div>
    </div>
  );
};
