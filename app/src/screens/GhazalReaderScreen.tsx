import React, { useEffect, useState } from "react";
import {
  ArrowRight,
  Bookmark,
  BookOpenText,
  Check,
  RefreshCw,
  Share2,
} from "lucide-react";
import { CornerOrnament } from "../components/CornerOrnament";
import type { GhazalDetail } from "../types";
import { formatGhazalForShare, toPersianDigits } from "../utils/persian";

interface GhazalReaderScreenProps {
  ghazal: GhazalDetail;
  fontScale: number;
  onChangeFontScale: (delta: number) => void;
  onBack: () => void;
  onToggleBookmark: () => void;
  onOpenTafsir: () => void;
  onTakeAnotherFal: () => void;
  onToast: (msg: string) => void;
}

export const GhazalReaderScreen: React.FC<GhazalReaderScreenProps> = ({
  ghazal,
  fontScale,
  onChangeFontScale,
  onBack,
  onToggleBookmark,
  onOpenTafsir,
  onTakeAnotherFal,
  onToast,
}) => {
  const [copied, setCopied] = useState(false);
  const [bmPopKey, setBmPopKey] = useState(0);
  const [redrawFlash, setRedrawFlash] = useState(false);

  // Brief golden flash whenever user draws another Fal in-place
  useEffect(() => {
    setCopied(false);
  }, [ghazal.id]);

  const handleBookmark = () => {
    setBmPopKey((k) => k + 1);
    onToggleBookmark();
  };

  const handleRedraw = () => {
    setRedrawFlash(true);
    setTimeout(() => setRedrawFlash(false), 480);
    onTakeAnotherFal();
  };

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
      setTimeout(() => setCopied(false), 1800);
    } catch {
      onToast("کپی متن در دسترس نیست");
    }
  };

  const verseSizePx = Math.round(16.5 * fontScale);
  const lineHeightPx = Math.round(33 * fontScale);

  return (
    <div className="flex min-h-full flex-col">
      {/* Authentic RTL Top App Bar */}
      <header
        className="pt-safe sticky top-0 z-20 border-b backdrop-blur-md"
        style={{
          backgroundColor:
            "color-mix(in srgb, var(--bg-canvas) 90%, transparent)",
          borderColor: "var(--border-subtle)",
        }}
      >
        <div className="mx-auto flex h-14 max-w-md items-center justify-between gap-2 px-3">
          {/* Right side in RTL: Back + Title */}
          <div className="flex min-w-0 flex-1 items-center gap-1.5">
            <button
              type="button"
              onClick={onBack}
              aria-label="بازگشت"
              className="tap-press flex h-10 w-10 shrink-0 items-center justify-center rounded-xl"
              style={{ color: "var(--text-primary)" }}
            >
              <ArrowRight className="h-5 w-5" />
            </button>
            <div key={ghazal.id} className="animate-enter min-w-0">
              <p
                className="text-[11px] font-semibold"
                style={{ color: "var(--accent-gold)" }}
              >
                غزل {toPersianDigits(ghazal.id)}
              </p>
              <h1 className="truncate text-[13.5px] font-bold">
                {ghazal.title}
              </h1>
            </div>
          </div>

          {/* Left side in RTL: Font Stepper + Bookmark + Share */}
          <div className="flex shrink-0 items-center gap-1">
            <div
              className="flex items-center overflow-hidden rounded-xl border"
              style={{
                backgroundColor: "var(--bg-surface)",
                borderColor: "var(--border-subtle)",
              }}
            >
              <button
                type="button"
                onClick={() => onChangeFontScale(0.1)}
                disabled={fontScale >= 1.44}
                aria-label="بزرگ‌تر کردن متن"
                className="tap-press px-2 py-1.5 text-[11px] font-bold disabled:opacity-35"
                style={{ color: "var(--text-primary)" }}
              >
                A+
              </button>
              <span
                className="h-4 w-px"
                style={{ backgroundColor: "var(--border-subtle)" }}
              />
              <button
                type="button"
                onClick={() => onChangeFontScale(-0.1)}
                disabled={fontScale <= 0.86}
                aria-label="کوچک‌تر کردن متن"
                className="tap-press px-2 py-1.5 text-[11px] font-bold disabled:opacity-35"
                style={{ color: "var(--text-primary)" }}
              >
                A−
              </button>
            </div>

            <button
              type="button"
              onClick={handleBookmark}
              aria-label={ghazal.is_bookmarked ? "حذف نشان" : "نشان کردن غزل"}
              className="tap-press flex h-9 w-9 items-center justify-center rounded-xl"
              style={{
                color: ghazal.is_bookmarked
                  ? "var(--accent-gold)"
                  : "var(--text-secondary)",
              }}
            >
              <span key={bmPopKey} className={bmPopKey > 0 ? "animate-pop" : ""}>
                <Bookmark
                  className="h-[18px] w-[18px]"
                  fill={ghazal.is_bookmarked ? "currentColor" : "none"}
                />
              </span>
            </button>

            <button
              type="button"
              onClick={handleShare}
              aria-label="کپی یا اشتراک‌گذاری غزل"
              className="tap-press flex h-9 w-9 items-center justify-center rounded-xl"
              style={{ color: "var(--text-secondary)" }}
            >
              {copied ? (
                <span className="animate-pop">
                  <Check
                    className="h-[18px] w-[18px]"
                    style={{ color: "var(--accent-gold)" }}
                  />
                </span>
              ) : (
                <Share2 className="h-[18px] w-[18px]" />
              )}
            </button>
          </div>
        </div>
      </header>

      {/* Main Content — keyed by ghazal.id for smooth "تفأل دوباره" cross-dissolve */}
      <main
        key={ghazal.id}
        className="animate-poem-swap mx-auto w-full max-w-md flex-1 px-4 pt-4 pb-28"
      >
        {/* Metadata Pill */}
        {(ghazal.metre || ghazal.rhyme) && (
          <div className="mb-4 flex flex-wrap items-center justify-center gap-2">
            {ghazal.metre && (
              <span
                className="rounded-full border px-3 py-1 text-[11px]"
                style={{
                  backgroundColor: "var(--bg-surface)",
                  borderColor: "var(--border-subtle)",
                  color: "var(--text-secondary)",
                }}
              >
                وزن: {ghazal.metre}
              </span>
            )}
            {ghazal.rhyme && (
              <span
                className="rounded-full border px-3 py-1 text-[11px] font-medium"
                style={{
                  backgroundColor: "var(--accent-gold-soft)",
                  borderColor: "var(--border-gold)",
                  color: "var(--accent-gold)",
                }}
              >
                قافیه: {ghazal.rhyme}
              </span>
            )}
          </div>
        )}

        {/* Poem Card — Vertically stacked paired hemistichs */}
        <article className="gold-card relative overflow-hidden rounded-3xl px-5 py-7">
          {redrawFlash && (
            <div
              aria-hidden="true"
              className="animate-gold-bloom pointer-events-none absolute inset-0 rounded-3xl"
              style={{
                background:
                  "radial-gradient(circle at 50% 35%, rgba(201,164,92,0.28) 0%, transparent 72%)",
              }}
            />
          )}

          <CornerOrnament position="top-right" size={22} />
          <CornerOrnament position="top-left" size={22} />
          <CornerOrnament position="bottom-right" size={22} />
          <CornerOrnament position="bottom-left" size={22} />

          <div className="relative space-y-6">
            {ghazal.verses.map((v, idx) => (
              <div
                key={v.verse_number}
                className={`animate-fade-up relative text-center ${
                  idx < ghazal.verses.length - 1 ? "border-b pb-5" : ""
                }`}
                style={{
                  borderColor: "var(--border-subtle)",
                  // Cap stagger at 240ms so long ghazals appear rapidly
                  animationDelay: `${Math.min(idx * 24, 240)}ms`,
                }}
              >
                <span
                  className="mb-2 inline-flex h-5 min-w-[20px] items-center justify-center rounded-full px-1.5 text-[10px] font-medium"
                  style={{
                    backgroundColor: "var(--bg-elevated)",
                    color: "var(--text-secondary)",
                  }}
                >
                  {toPersianDigits(v.verse_number)}
                </span>
                <p
                  className="font-medium break-words"
                  style={{
                    fontSize: `${verseSizePx}px`,
                    lineHeight: `${lineHeightPx}px`,
                    color: "var(--text-primary)",
                  }}
                >
                  {v.hemistich_1}
                </p>
                <p
                  className="mt-1.5 font-medium break-words"
                  style={{
                    fontSize: `${verseSizePx}px`,
                    lineHeight: `${lineHeightPx}px`,
                    color: "var(--text-primary)",
                  }}
                >
                  {v.hemistich_2}
                </p>
              </div>
            ))}
          </div>
        </article>
      </main>

      {/* Sticky Bottom Action Bar */}
      <footer
        className="pb-safe fixed right-0 bottom-0 left-0 z-20 border-t backdrop-blur-md"
        style={{
          backgroundColor:
            "color-mix(in srgb, var(--bg-surface) 94%, transparent)",
          borderColor: "var(--border-subtle)",
        }}
      >
        <div className="mx-auto flex max-w-md items-center gap-2.5 px-4 py-3">
          <button
            type="button"
            onClick={onOpenTafsir}
            className="gold-btn flex flex-[1.5] items-center justify-center gap-2 rounded-2xl px-4 py-3 text-[13.5px] font-bold"
          >
            <BookOpenText className="h-4 w-4" />
            <span>مشاهده تعبیر فال</span>
          </button>
          <button
            type="button"
            onClick={handleRedraw}
            className="gold-btn-outline flex flex-1 items-center justify-center gap-1.5 rounded-2xl px-3 py-3 text-[13px] font-semibold"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${redrawFlash ? "animate-pop" : ""}`}
            />
            <span>تفأل دوباره</span>
          </button>
        </div>
      </footer>
    </div>
  );
};
