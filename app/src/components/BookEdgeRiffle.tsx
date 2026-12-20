import React, { useEffect, useRef } from "react";
import type { FalEntropy } from "../types";
import { hapticReady, hapticTick } from "../utils/haptics";

const LEAF_COUNT = 48;
const INFLUENCE_PX = 36;
const STEP_PX = 9;
const MIN_DRAG_PX = 8;
const TAP_MAX_MS = 500;
const BASE_OPACITIES = Array.from({ length: LEAF_COUNT }, (_, i) => {
  const mod = (i * 7 + 3) % 5;
  if (mod === 0) return 0.5;
  if (mod === 2) return 0.38;
  return 0.28;
});

const RIFFLE_SAFE_STYLE: React.CSSProperties = {
  touchAction: "none",
  userSelect: "none",
  WebkitUserSelect: "none",
  WebkitTouchCallout: "none",
};

interface BookEdgeRiffleProps {
  disabled?: boolean;
  onRelease: (entropy: FalEntropy) => void;
}

interface RiffleSession {
  pointerId: number;
  startX: number;
  lastX: number;
  lastY: number;
  startTime: number;
  lastStepX: number;
  ticks: number;
  maxTravel: number;
  trackLeft: number;
  trackWidth: number;
}

export const BookEdgeRiffle: React.FC<BookEdgeRiffleProps> = ({
  disabled = false,
  onRelease,
}) => {
  const trackRef = useRef<HTMLDivElement | null>(null);
  const leafRefs = useRef<Array<HTMLSpanElement | null>>([]);
  const caretRef = useRef<HTMLSpanElement | null>(null);
  const pulseRef = useRef<HTMLSpanElement | null>(null);
  const sessionRef = useRef<RiffleSession | null>(null);
  const rafRef = useRef(0);
  const pulseTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const latestXRef = useRef(0);

  const prefersReducedMotion = () =>
    typeof window !== "undefined" &&
    window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

  const restAll = (animated: boolean) => {
    const useTransition = animated && !prefersReducedMotion();
    const transition = useTransition
      ? "transform 180ms var(--ease-out), opacity 180ms var(--ease-out), background-color 180ms var(--ease-out)"
      : "none";

    for (let i = 0; i < LEAF_COUNT; i++) {
      const el = leafRefs.current[i];
      if (!el) continue;
      el.style.transition = transition;
      el.style.transform = "scaleY(1)";
      el.style.opacity = `${BASE_OPACITIES[i]}`;
      el.style.backgroundColor = "var(--text-muted)";
    }

    if (caretRef.current) {
      caretRef.current.style.transition = transition;
      caretRef.current.style.opacity = "0";
    }
  };

  const paintWave = () => {
    rafRef.current = 0;
    const s = sessionRef.current;
    if (!s || s.trackWidth <= 0) return;

    const localX = Math.max(0, Math.min(s.trackWidth, latestXRef.current - s.trackLeft));
    const padX = 12;
    const usableW = Math.max(1, s.trackWidth - padX * 2);
    const reduced = prefersReducedMotion();

    for (let i = 0; i < LEAF_COUNT; i++) {
      const el = leafRefs.current[i];
      if (!el) continue;
      const centerX = padX + (i / (LEAF_COUNT - 1)) * usableW;
      const dist = Math.abs(centerX - localX);
      el.style.transition = "none";

      if (dist < INFLUENCE_PX) {
        const t = 1 - dist / INFLUENCE_PX;
        const eased = t * t;
        const scale = reduced ? 1 : 1 + eased * 0.55;
        el.style.transform = `scaleY(${scale.toFixed(3)})`;
        el.style.backgroundColor = "var(--accent-gold)";
        el.style.opacity = `${(0.55 + eased * 0.45).toFixed(2)}`;
      } else {
        el.style.transform = "scaleY(1)";
        el.style.backgroundColor = "var(--text-muted)";
        el.style.opacity = `${BASE_OPACITIES[i]}`;
      }
    }

    if (caretRef.current) {
      caretRef.current.style.transition = "none";
      caretRef.current.style.opacity = "1";
      caretRef.current.style.transform = `translate3d(${localX.toFixed(1)}px, -50%, 0)`;
    }
  };

  const schedulePaint = () => {
    if (!rafRef.current) {
      rafRef.current = window.requestAnimationFrame(paintWave);
    }
  };

  const flashReleasePulse = (localX: number) => {
    if (!pulseRef.current || prefersReducedMotion()) return;
    const el = pulseRef.current;
    el.style.transition = "none";
    el.style.transform = `translate3d(${localX.toFixed(1)}px, -50%, 0) scaleY(1.25)`;
    el.style.opacity = "0.95";
    // Force commit on next frame for a clean 120ms fade
    window.requestAnimationFrame(() => {
      if (!pulseRef.current) return;
      pulseRef.current.style.transition =
        "opacity 120ms var(--ease-out), transform 120ms var(--ease-out)";
      pulseRef.current.style.opacity = "0";
      pulseRef.current.style.transform = `translate3d(${localX.toFixed(1)}px, -50%, 0) scaleY(0.8)`;
    });
    if (pulseTimerRef.current) clearTimeout(pulseTimerRef.current);
    pulseTimerRef.current = setTimeout(() => {
      if (pulseRef.current) pulseRef.current.style.opacity = "0";
    }, 150);
  };

  useEffect(() => {
    return () => {
      if (rafRef.current) window.cancelAnimationFrame(rafRef.current);
      if (pulseTimerRef.current) clearTimeout(pulseTimerRef.current);
    };
  }, []);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (disabled || !e.isPrimary) return;
    if (e.pointerType === "mouse" && e.button !== 0) return;

    const rect = trackRef.current?.getBoundingClientRect();
    if (!rect || rect.width <= 0) return;

    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Ignore if pointer capture is unavailable
    }

    sessionRef.current = {
      pointerId: e.pointerId,
      startX: e.clientX,
      lastX: e.clientX,
      lastY: e.clientY,
      startTime: performance.now(),
      lastStepX: e.clientX,
      ticks: 0,
      maxTravel: 0,
      trackLeft: rect.left,
      trackWidth: rect.width,
    };
    latestXRef.current = e.clientX;
    schedulePaint();
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const s = sessionRef.current;
    if (!s || s.pointerId !== e.pointerId) return;

    s.lastX = e.clientX;
    s.lastY = e.clientY;
    const travel = Math.abs(e.clientX - s.startX);
    if (travel > s.maxTravel) s.maxTravel = travel;

    const stepDelta = Math.abs(e.clientX - s.lastStepX);
    if (stepDelta >= STEP_PX) {
      const steps = Math.floor(stepDelta / STEP_PX);
      s.ticks += steps;
      s.lastStepX = e.clientX;
      hapticTick();
    }

    latestXRef.current = e.clientX;
    schedulePaint();
  };

  const handlePointerCancel = (e: React.PointerEvent<HTMLDivElement>) => {
    const s = sessionRef.current;
    if (s && s.pointerId === e.pointerId) {
      sessionRef.current = null;
    }
    if (rafRef.current) {
      window.cancelAnimationFrame(rafRef.current);
      rafRef.current = 0;
    }
    restAll(true);
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    const s = sessionRef.current;
    if (!s || s.pointerId !== e.pointerId) return;
    sessionRef.current = null;

    if (rafRef.current) {
      window.cancelAnimationFrame(rafRef.current);
      rafRef.current = 0;
    }
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // Ignore if already released
    }

    const durationMs = Math.max(0, Math.round(performance.now() - s.startTime));
    const localX = Math.max(0, Math.min(s.trackWidth, e.clientX - s.trackLeft));
    const isIntentional = s.maxTravel >= MIN_DRAG_PX || durationMs < TAP_MAX_MS;

    restAll(true);
    if (!isIntentional) return;

    hapticReady();
    flashReleasePulse(localX);
    onRelease({
      interaction_mode: "riffle",
      duration_ms: durationMs,
      x: Number(e.clientX.toFixed(2)),
      y: Number(e.clientY.toFixed(2)),
      riffle_ticks: s.ticks,
      client_ts_ns: Math.floor((performance.now() % 1_000_000) * 1_000_000),
    });
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (disabled) return;
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      const rect = trackRef.current?.getBoundingClientRect();
      hapticReady();
      onRelease({
        interaction_mode: "riffle",
        duration_ms: 0,
        x: rect ? Number((rect.left + rect.width / 2).toFixed(2)) : 0,
        y: rect ? Number((rect.top + rect.height / 2).toFixed(2)) : 0,
        riffle_ticks: 0,
        client_ts_ns: Math.floor((performance.now() % 1_000_000) * 1_000_000),
      });
    }
  };

  return (
    <div className="mt-4">
      <div
        ref={trackRef}
        role="button"
        tabIndex={disabled ? -1 : 0}
        aria-label="لبهٔ برگه‌های دیوان؛ انگشت را بکشید و رها کنید"
        aria-disabled={disabled}
        data-no-swipe
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerCancel}
        onContextMenu={(e) => e.preventDefault()}
        onKeyDown={handleKeyDown}
        dir="ltr"
        style={{
          ...RIFFLE_SAFE_STYLE,
          backgroundColor: "var(--bg-canvas)",
          borderColor: "var(--border-gold)",
        }}
        className={`relative flex h-11 w-full cursor-pointer items-center justify-between overflow-hidden rounded-xl border px-3 ${
          disabled ? "pointer-events-none opacity-60" : ""
        }`}
      >
        {Array.from({ length: LEAF_COUNT }, (_, i) => (
          <span
            key={i}
            ref={(el) => {
              leafRefs.current[i] = el;
            }}
            aria-hidden="true"
            className="pointer-events-none h-[18px] w-[1.5px] shrink-0 rounded-full"
            style={{
              backgroundColor: "var(--text-muted)",
              opacity: BASE_OPACITIES[i],
              transformOrigin: "center",
            }}
          />
        ))}

        {/* Thin vertical brass ribbon caret following pointer */}
        <span
          ref={caretRef}
          aria-hidden="true"
          className="pointer-events-none absolute top-1/2 left-0 h-8 w-[1.5px] rounded-full"
          style={{
            backgroundColor: "var(--accent-gold)",
            opacity: 0,
            transform: "translate3d(0px, -50%, 0)",
          }}
        />

        {/* Soft 120ms gold settle pulse on release */}
        <span
          ref={pulseRef}
          aria-hidden="true"
          className="pointer-events-none absolute top-1/2 left-0 h-8 w-1 rounded-full"
          style={{
            backgroundColor: "var(--accent-gold)",
            opacity: 0,
            transform: "translate3d(0px, -50%, 0)",
          }}
        />
      </div>

      <p className="mt-2 text-xs" style={{ color: "var(--text-muted)" }}>
        یا انگشت را روی لبهٔ برگه‌ها بکشید و رها کنید
      </p>
    </div>
  );
};
