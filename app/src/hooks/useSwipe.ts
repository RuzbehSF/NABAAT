import { useRef } from "react";
import type React from "react";

interface UseSwipeOptions {
  /** Called when finger/pointer drags left → right (Δx > 0). In RTL, pulls the next left page in. */
  onSwipeRight?: () => void;
  /** Called when finger/pointer drags right → left (Δx < 0). In RTL, pulls the previous right page in. */
  onSwipeLeft?: () => void;
  /** Minimum horizontal travel in pixels */
  threshold?: number;
  /** Ignore starts near screen edges so Android system Gesture Back works cleanly */
  edgeGuard?: number;
}

interface SwipeStart {
  x: number;
  y: number;
  t: number;
  pointerId: number;
}

/**
 * Lightweight, zero-dependency horizontal swipe detector tuned for RTL mobile apps.
 * Pair with `touch-pan-y` on the host element so native vertical scrolling stays 120fps.
 */
export function useSwipe({
  onSwipeLeft,
  onSwipeRight,
  threshold = 56,
  edgeGuard = 28,
}: UseSwipeOptions) {
  const startRef = useRef<SwipeStart | null>(null);
  const swipedAtRef = useRef(0);

  const onPointerDown = (e: React.PointerEvent<HTMLElement>) => {
    if (!e.isPrimary) return;
    if (e.pointerType === "mouse" && e.button !== 0) return;

    const target = e.target as HTMLElement | null;
    if (target?.closest("input, textarea, select, [data-no-swipe]")) {
      return;
    }

    const w = window.innerWidth || 0;
    if (w > 0 && (e.clientX < edgeGuard || e.clientX > w - edgeGuard)) {
      return;
    }

    startRef.current = {
      x: e.clientX,
      y: e.clientY,
      t: Date.now(),
      pointerId: e.pointerId,
    };
  };

  const onPointerCancel = () => {
    startRef.current = null;
  };

  const onPointerUp = (e: React.PointerEvent<HTMLElement>) => {
    const start = startRef.current;
    startRef.current = null;
    if (!start || start.pointerId !== e.pointerId) return;

    const dx = e.clientX - start.x;
    const dy = e.clientY - start.y;
    const dt = Date.now() - start.t;

    if (dt > 700) return;
    if (Math.abs(dx) < threshold) return;
    if (Math.abs(dx) <= Math.abs(dy) * 1.4) return;

    if (dx > 0 && onSwipeRight) {
      swipedAtRef.current = Date.now();
      onSwipeRight();
    } else if (dx < 0 && onSwipeLeft) {
      swipedAtRef.current = Date.now();
      onSwipeLeft();
    }
  };

  // Prevent mouse-drag swipes from accidentally clicking cards underneath
  const onClickCapture = (e: React.MouseEvent<HTMLElement>) => {
    if (Date.now() - swipedAtRef.current < 260) {
      e.preventDefault();
      e.stopPropagation();
    }
  };

  return {
    onPointerDown,
    onPointerUp,
    onPointerCancel,
    onClickCapture,
  };
}
