import React, { useEffect, useRef, useState } from "react";
import { X } from "lucide-react";
import type { FalSpread, GhazalSpreadPreview } from "../types";
import { hapticSelect } from "../utils/haptics";
import { CornerOrnament } from "./CornerOrnament";

interface FalSpreadOverlayProps {
  spread: FalSpread;
  onSelect: (chosenId: number, oppositeId: number) => Promise<void>;
  onClose: () => void;
}

type Side = "right" | "left";

interface LeafContentProps {
  preview: GhazalSpreadPreview;
  side: Side;
  selectedSide: Side | null;
  disabled: boolean;
  onChoose: (side: Side) => void;
}

const BookLeaf: React.FC<LeafContentProps> = ({
  preview,
  side,
  selectedSide,
  disabled,
  onChoose,
}) => {
  const isRight = side === "right";
  const label = isRight ? "صفحهٔ راست" : "صفحهٔ چپ";

  let motionClass = isRight
    ? "spread-leaf-open-right"
    : "spread-leaf-open-left";
  if (selectedSide !== null) {
    if (selectedSide === side) {
      motionClass = isRight
        ? "spread-leaf-exit-selected-right"
        : "spread-leaf-exit-selected-left";
    } else {
      motionClass = isRight
        ? "spread-leaf-exit-unselected-right"
        : "spread-leaf-exit-unselected-left";
    }
  }

  return (
    <button
      type="button"
      onClick={() => onChoose(side)}
      disabled={disabled}
      aria-label={label}
      className={`group relative flex h-full w-full flex-col overflow-hidden p-3 text-center outline-none focus-visible:z-20 focus-visible:ring-2 focus-visible:ring-[var(--accent-gold)] focus-visible:ring-inset active:scale-[0.985] ${motionClass} ${
        isRight ? "pl-4" : "pr-4"
      }`}
      style={{
        backgroundColor: "var(--bg-surface)",
        transition:
          selectedSide === null
            ? "transform 140ms var(--ease-out), background-color 180ms var(--ease-out)"
            : undefined,
      }}
    >
      {/* Subtle outer corner ornaments */}
      <CornerOrnament
        position={isRight ? "top-right" : "top-left"}
        size={16}
      />
      <CornerOrnament
        position={isRight ? "bottom-right" : "bottom-left"}
        size={16}
      />

      {/* Real soft-blurred poetry (static blur — GPU-safe) */}
      <div
        aria-hidden="true"
        className="spread-blurred-poetry flex flex-1 flex-col items-center justify-start gap-2.5 overflow-hidden pt-5 pb-12"
      >
        <p
          className="font-poetry max-w-full truncate text-[12px] font-medium"
          style={{ color: "var(--accent-gold)" }}
        >
          {preview.title}
        </p>

        <div className="flex w-full flex-col gap-2.5">
          {preview.verses.map((v) => (
            <div
              key={v.verse_number}
              className="font-poetry space-y-0.5 text-[11px] leading-[18px]"
              style={{ color: "var(--text-primary)" }}
            >
              <p className="truncate">{v.hemistich_1}</p>
              <p className="truncate">{v.hemistich_2}</p>
            </div>
          ))}
        </div>
      </div>

      {/* Crisp unblurred choice seal floating in the lower-middle */}
      <div
        className="pointer-events-none absolute inset-x-3 bottom-[22%] flex flex-col items-center gap-2.5"
        style={{
          opacity: selectedSide !== null ? 0 : 1,
          transition: "opacity 160ms var(--ease-out)",
        }}
      >
        <div className="flex w-16 items-center gap-1.5" aria-hidden="true">
          <span
            className="h-px flex-1"
            style={{ backgroundColor: "var(--border-gold)" }}
          />
          <span
            className="h-1 w-1 rotate-45"
            style={{ backgroundColor: "var(--accent-gold)" }}
          />
          <span
            className="h-px flex-1"
            style={{ backgroundColor: "var(--border-gold)" }}
          />
        </div>

        <span
          className="inline-flex items-center justify-center rounded-full border px-4 py-1.5 text-xs font-semibold shadow-sm transition-colors duration-150 group-active:border-[var(--accent-gold)]"
          style={{
            backgroundColor: "var(--bg-surface)",
            borderColor: "var(--border-gold)",
            color: "var(--accent-gold)",
          }}
        >
          {label}
        </span>
      </div>

      {/* Gentle paper veil fading up over the lifted leaf during selection */}
      <div
        aria-hidden="true"
        className="spread-paper-veil pointer-events-none absolute inset-0"
      />
    </button>
  );
};

export const FalSpreadOverlay: React.FC<FalSpreadOverlayProps> = ({
  spread,
  onSelect,
  onClose,
}) => {
  const [selectedSide, setSelectedSide] = useState<Side | null>(null);
  const isCommittingRef = useRef(false);
  const mountedRef = useRef(true);
  const headingRef = useRef<HTMLHeadingElement | null>(null);
  const exitTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    mountedRef.current = true;
    headingRef.current?.focus({ preventScroll: true });
    return () => {
      mountedRef.current = false;
      if (exitTimerRef.current) clearTimeout(exitTimerRef.current);
    };
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !isCommittingRef.current) {
        onClose();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  const handleChoose = async (side: Side) => {
    if (isCommittingRef.current) return;
    isCommittingRef.current = true;
    setSelectedSide(side);
    hapticSelect();

    const chosen = side === "right" ? spread.right : spread.left;
    const opposite = side === "right" ? spread.left : spread.right;

    const prefersReduced =
      typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    const waitMs = prefersReduced ? 0 : 410;

    const delay =
      waitMs > 0
        ? new Promise<void>((resolve) => {
            exitTimerRef.current = setTimeout(resolve, waitMs);
          })
        : Promise.resolve();

    try {
      await Promise.all([onSelect(chosen.id, opposite.id), delay]);
    } catch {
      if (mountedRef.current) {
        isCommittingRef.current = false;
        setSelectedSide(null);
      }
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="fal-spread-title"
      className="spread-backdrop pt-safe pb-safe fixed inset-0 z-40 flex flex-col px-4"
    >
      {/* Top Bar */}
      <header
        className="mx-auto flex w-full max-w-[440px] shrink-0 items-center justify-between pt-3 pb-2"
        style={{
          opacity: selectedSide !== null ? 0 : 1,
          transform:
            selectedSide !== null
              ? "translate3d(0, -8px, 0)"
              : "translate3d(0, 0, 0)",
          transition:
            "opacity 200ms var(--ease-out), transform 220ms var(--ease-out)",
        }}
      >
        <button
          type="button"
          onClick={onClose}
          disabled={selectedSide !== null}
          aria-label="بستن"
          className="floating-control flex h-10 w-10 shrink-0 items-center justify-center rounded-full active:scale-[0.94] disabled:opacity-40"
          style={{ color: "var(--text-primary)" }}
        >
          <X className="h-[18px] w-[18px]" strokeWidth={1.5} />
        </button>

        <div
          className="animate-fade-up flex-1 text-center"
          style={{ animationDelay: "60ms" }}
        >
          <h2
            ref={headingRef}
            id="fal-spread-title"
            tabIndex={-1}
            className="text-base font-semibold outline-none"
            style={{ color: "var(--text-primary)" }}
          >
            دیوان گشوده شد
          </h2>
          <p
            className="mt-0.5 text-xs"
            style={{ color: "var(--text-secondary)" }}
          >
            با حس دل، صفحهٔ راست یا چپ را برگزینید
          </p>
        </div>

        {/* Visual spacer matching close button width */}
        <span className="h-10 w-10 shrink-0" aria-hidden="true" />
      </header>

      {/* Centered Two-Page Open Book — full half-page area is clickable */}
      <div className="spread-perspective flex min-h-0 flex-1 items-center justify-center pt-1 pb-4">
        <div
          className={`relative grid h-[min(73dvh,600px)] w-full max-w-[440px] grid-cols-2 rounded-2xl border ${
            selectedSide !== null
              ? "spread-book-committing overflow-visible"
              : "overflow-hidden"
          }`}
          style={{
            backgroundColor: "var(--bg-surface)",
            borderColor: "var(--border-gold)",
            boxShadow: "var(--shadow-card)",
          }}
        >
          {/* In RTL grid: col 1 = Right leaf, col 2 = Left leaf */}
          <BookLeaf
            preview={spread.right}
            side="right"
            selectedSide={selectedSide}
            disabled={selectedSide !== null}
            onChoose={(s) => void handleChoose(s)}
          />
          <BookLeaf
            preview={spread.left}
            side="left"
            selectedSide={selectedSide}
            disabled={selectedSide !== null}
            onChoose={(s) => void handleChoose(s)}
          />

          {/* Central vertical binding spine/gutter (dissolves cleanly on page pick) */}
          <div
            aria-hidden="true"
            className="spread-spine pointer-events-none absolute top-0 bottom-0 left-1/2 z-10 w-6 -translate-x-1/2"
            style={{
              opacity: selectedSide !== null ? 0 : 1,
              transition: "opacity 220ms var(--ease-out)",
            }}
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute top-0 bottom-0 left-1/2 z-10 w-px -translate-x-1/2"
            style={{
              backgroundColor: "var(--border-gold)",
              opacity: selectedSide !== null ? 0 : 0.4,
              transition: "opacity 200ms var(--ease-out)",
            }}
          />
        </div>
      </div>
    </div>
  );
};
