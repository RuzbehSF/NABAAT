import React, { useCallback, useEffect, useRef, useState } from "react";
import { Bookmark, ChevronLeft, Search, X } from "lucide-react";
import { api } from "../api";
import type { GhazalSummary } from "../types";
import { toPersianDigits } from "../utils/persian";

interface DivanScreenProps {
  mode: "divan" | "bookmarks" | "search";
  refreshKey: number;
  onOpenGhazal: (id: number) => void;
  onDataChanged: () => void;
  onToast: (msg: string, variant?: "success" | "error") => void;
}

const PAGE_SIZE = 40;

/** Normalize Arabic/Persian char variants and ZWNJ for visual match highlighting */
function normalizeChar(ch: string): string {
  switch (ch) {
    case "ي":
    case "ى":
    case "ئ":
      return "ی";
    case "ك":
      return "ک";
    case "ة":
      return "ه";
    case "أ":
    case "إ":
    case "آ":
      return "ا";
    case "\u200C":
      return " ";
    default:
      return ch;
  }
}

function renderHighlighted(text: string, rawQuery: string): React.ReactNode {
  const tokens = rawQuery
    .trim()
    .split(/\s+/)
    .map((t) =>
      Array.from(t)
        .filter((c) => /[\p{L}\p{N}]/u.test(c))
        .map(normalizeChar)
        .join("")
    )
    .filter(Boolean);

  if (tokens.length === 0) return text;

  const chars = Array.from(text);
  const normChars = chars.map(normalizeChar);
  const normStr = normChars.join("");
  const hit = new Array<boolean>(chars.length).fill(false);

  for (const tok of tokens) {
    let start = 0;
    while (start <= normStr.length - tok.length) {
      const idx = normStr.indexOf(tok, start);
      if (idx === -1) break;
      for (let i = idx; i < idx + tok.length; i++) {
        hit[i] = true;
      }
      start = idx + tok.length;
    }
  }

  const parts: React.ReactNode[] = [];
  let i = 0;
  while (i < chars.length) {
    const isHit = hit[i];
    let j = i + 1;
    while (j < chars.length && hit[j] === isHit) j++;
    const slice = chars.slice(i, j).join("");
    parts.push(
      isHit ? (
        <mark
          key={i}
          className="rounded px-0.5 font-medium"
          style={{
            backgroundColor: "var(--accent-gold-soft)",
            color: "var(--accent-gold)",
          }}
        >
          {slice}
        </mark>
      ) : (
        <React.Fragment key={i}>{slice}</React.Fragment>
      )
    );
    i = j;
  }
  return parts;
}

export const DivanScreen: React.FC<DivanScreenProps> = ({
  mode,
  refreshKey,
  onOpenGhazal,
  onDataChanged,
  onToast,
}) => {
  const [query, setQuery] = useState("");
  const [debouncedQuery, setDebouncedQuery] = useState("");
  const [items, setItems] = useState<GhazalSummary[]>([]);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(false);
  const [removingIds, setRemovingIds] = useState<Set<number>>(() => new Set());
  const inputRef = useRef<HTMLInputElement | null>(null);
  const reqIdRef = useRef(0);
  const removeTimersRef = useRef<Map<number, ReturnType<typeof setTimeout>>>(
    new Map()
  );

  useEffect(() => {
    const timers = removeTimersRef.current;
    return () => {
      for (const t of timers.values()) clearTimeout(t);
      timers.clear();
    };
  }, []);

  useEffect(() => {
    if (mode === "search") {
      inputRef.current?.focus();
    }
  }, [mode]);

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedQuery(query), 150);
    return () => clearTimeout(timer);
  }, [query]);

  const loadList = useCallback(
    async (offset: number, append: boolean) => {
      if (mode === "search" && !debouncedQuery.trim()) {
        reqIdRef.current++;
        setItems([]);
        setHasMore(false);
        setLoading(false);
        return;
      }
      const reqId = ++reqIdRef.current;
      setLoading(true);
      try {
        const searchTerm = mode === "search" ? debouncedQuery : "";
        const results = await api.searchGhazals(
          searchTerm,
          null,
          mode === "bookmarks",
          PAGE_SIZE,
          offset
        );
        if (reqId !== reqIdRef.current) return;
        const ordered =
          mode === "search" ? results : [...results].sort((a, b) => a.id - b.id);
        setItems((prev) => (append ? [...prev, ...ordered] : ordered));
        setHasMore(results.length === PAGE_SIZE);
      } catch {
        if (reqId === reqIdRef.current) {
          onToast("بارگذاری فهرست ناموفق بود", "error");
        }
      } finally {
        if (reqId === reqIdRef.current) {
          setLoading(false);
        }
      }
    },
    [mode, debouncedQuery, onToast]
  );

  useEffect(() => {
    void loadList(0, false);
  }, [loadList, refreshKey]);

  const handleRemoveBookmark = async (ghazalId: number) => {
    if (removingIds.has(ghazalId)) return;
    setRemovingIds((prev) => new Set(prev).add(ghazalId));
    try {
      await api.toggleBookmark(ghazalId);
      onDataChanged();
      onToast("از نشان‌شده‌ها حذف شد");
    } catch {
      setRemovingIds((prev) => {
        const copy = new Set(prev);
        copy.delete(ghazalId);
        return copy;
      });
      onToast("حذف نشان ناموفق بود", "error");
      return;
    }

    const prefersReduced =
      typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    const finalize = () => {
      removeTimersRef.current.delete(ghazalId);
      setItems((prev) => prev.filter((item) => item.id !== ghazalId));
      setRemovingIds((prev) => {
        const copy = new Set(prev);
        copy.delete(ghazalId);
        return copy;
      });
    };

    if (prefersReduced) {
      finalize();
    } else {
      const t = setTimeout(finalize, 180);
      removeTimersRef.current.set(ghazalId, t);
    }
  };

  const titleMap = {
    divan: "دیوان حافظ",
    bookmarks: "فال‌های نشان‌شده",
    search: "جستجو",
  };

  const countLabel =
    mode === "divan"
      ? "۴۹۵ غزل"
      : items.length > 0
      ? `${toPersianDigits(items.length)}${hasMore ? "+" : ""} نتیجه`
      : "";

  return (
    <div className="animate-enter no-scrollbar flex min-h-0 flex-1 flex-col overflow-x-hidden overflow-y-auto">
      <div
        className="mx-auto flex w-full max-w-lg flex-col px-4 pt-safe"
        style={{
          paddingBottom: "calc(env(safe-area-inset-bottom, 0px) + 108px)",
        }}
      >
        {/* Clean Header */}
        <header className="flex items-center justify-between py-4">
          <div className="flex items-baseline gap-2">
            <h1 className="text-lg font-semibold">{titleMap[mode]}</h1>
            {countLabel && (
              <span
                className="tabular-nums text-xs"
                style={{ color: "var(--text-muted)" }}
              >
                {countLabel}
              </span>
            )}
          </div>
        </header>

        {/* Dedicated Search Input */}
        {mode === "search" && (
          <div
            className="search-shell flex h-12 items-center gap-2 rounded-xl border px-3.5"
            style={{
              backgroundColor: "var(--bg-surface)",
              borderColor: "var(--border-subtle)",
            }}
          >
            <Search
              className="h-[18px] w-[18px] shrink-0"
              strokeWidth={1.5}
              style={{ color: "var(--text-muted)" }}
            />
            <input
              ref={inputRef}
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="هر کلمه، مصرع، نام یا شماره غزل"
              className="w-full bg-transparent text-sm outline-none placeholder:text-xs"
              style={{ color: "var(--text-primary)" }}
            />
            {query && (
              <button
                type="button"
                onClick={() => {
                  setQuery("");
                  inputRef.current?.focus();
                }}
                aria-label="پاک کردن جستجو"
                className="animate-scale-in tap-press flex h-7 w-7 shrink-0 items-center justify-center rounded-lg"
                style={{
                  backgroundColor: "var(--bg-elevated)",
                  color: "var(--text-secondary)",
                }}
              >
                <X className="h-4 w-4" strokeWidth={1.5} />
              </button>
            )}
          </div>
        )}

        {/* Content */}
        <div className="mt-4 flex-1 space-y-2">
          {mode === "search" && !debouncedQuery.trim() ? (
            <div className="paper-card animate-fade-up mt-4 rounded-2xl px-5 py-7 text-center">
              <Search
                className="mx-auto mb-2.5 h-6 w-6"
                strokeWidth={1.5}
                style={{ color: "var(--text-muted)" }}
              />
              <p className="text-sm font-medium">جستجو در غزل‌ها و تعبیرها</p>
              <p
                className="mt-1.5 text-xs leading-6"
                style={{ color: "var(--text-muted)" }}
              >
                نام، کلمه، مصرع یا شماره غزل را بنویسید
              </p>
            </div>
          ) : items.length === 0 && !loading ? (
            <div className="paper-card animate-fade-up mt-8 flex flex-col items-center rounded-2xl px-6 py-12 text-center">
              {mode === "bookmarks" ? (
                <Bookmark
                  className="mb-3 h-7 w-7"
                  strokeWidth={1.5}
                  style={{ color: "var(--text-muted)" }}
                />
              ) : (
                <Search
                  className="mb-3 h-7 w-7"
                  strokeWidth={1.5}
                  style={{ color: "var(--text-muted)" }}
                />
              )}
              <p className="text-sm font-medium">
                {mode === "bookmarks"
                  ? "هنوز غزلی نشان‌گذاری نشده است"
                  : "نتیجه‌ای یافت نشد"}
              </p>
              <p
                className="mt-2 text-xs leading-6"
                style={{ color: "var(--text-muted)" }}
              >
                {mode === "bookmarks"
                  ? "در صفحه خواندن هر غزل، نشان‌گذاری را لمس کنید"
                  : "کلمه، مصرع یا شماره غزل دیگری امتحان کنید"}
              </p>
            </div>
          ) : (
            <>
              {items.map((item, idx) => {
                const isRemoving = removingIds.has(item.id);
                const mv = mode === "search" ? item.matched_verse : null;
                const enterClass =
                  mode === "search" && idx < 6 ? "animate-fade-up" : "";
                return (
                  <div
                    key={item.id}
                    className={`paper-card flex w-full items-stretch rounded-xl ${enterClass} ${
                      isRemoving ? "row-removing" : ""
                    }`}
                    style={
                      mode === "search" && idx < 6
                        ? { animationDelay: `${idx * 25}ms` }
                        : undefined
                    }
                  >
                    <button
                      type="button"
                      onClick={() => onOpenGhazal(item.id)}
                      className="tap-press flex min-w-0 flex-1 items-center justify-between gap-3 rounded-xl px-4 py-3 text-right"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <span
                            className="tabular-nums shrink-0 text-xs font-medium"
                            style={{ color: "var(--accent-gold)" }}
                          >
                            غزل {toPersianDigits(item.id)}
                          </span>
                          {mv ? (
                            <span
                              className="tabular-nums text-xs"
                              style={{ color: "var(--text-muted)" }}
                            >
                              بیت {toPersianDigits(mv.verse_number)}
                            </span>
                          ) : (
                            mode === "search" && (
                              <span
                                className="truncate text-xs"
                                style={{ color: "var(--text-muted)" }}
                              >
                                یافت‌شده در تعبیر
                              </span>
                            )
                          )}
                        </div>

                        {mv ? (
                          <div className="font-poetry mt-1.5 space-y-1 text-[15.5px] leading-7">
                            <p className="break-words">
                              {renderHighlighted(mv.hemistich_1, debouncedQuery)}
                            </p>
                            <p className="break-words">
                              {renderHighlighted(mv.hemistich_2, debouncedQuery)}
                            </p>
                          </div>
                        ) : (
                          <p className="font-poetry mt-1 truncate text-[15.5px] font-normal">
                            {item.title}
                          </p>
                        )}
                      </div>
                      <div className="flex shrink-0 items-center gap-2">
                        {mode !== "bookmarks" && item.is_bookmarked && (
                          <Bookmark
                            className="h-4 w-4"
                            strokeWidth={1.5}
                            style={{ color: "var(--accent-gold)" }}
                            fill="currentColor"
                          />
                        )}
                        <ChevronLeft
                          className="h-4 w-4"
                          strokeWidth={1.5}
                          style={{ color: "var(--text-muted)" }}
                        />
                      </div>
                    </button>

                    {mode === "bookmarks" && (
                      <button
                        type="button"
                        onClick={() => void handleRemoveBookmark(item.id)}
                        aria-label={`حذف غزل ${toPersianDigits(item.id)} از نشان‌شده‌ها`}
                        className="tap-press flex w-12 shrink-0 items-center justify-center rounded-l-xl border-r"
                        style={{
                          borderColor: "var(--border-subtle)",
                          color: "var(--accent-gold)",
                        }}
                      >
                        <Bookmark
                          className="h-4 w-4"
                          strokeWidth={1.5}
                          fill="currentColor"
                        />
                      </button>
                    )}
                  </div>
                );
              })}

              {hasMore && (
                <button
                  type="button"
                  onClick={() => void loadList(items.length, true)}
                  disabled={loading}
                  className="gold-btn-outline mt-2 h-11 w-full rounded-xl text-xs font-medium disabled:opacity-60"
                >
                  {loading ? "در حال بارگذاری" : "نمایش بیشتر"}
                </button>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
};
