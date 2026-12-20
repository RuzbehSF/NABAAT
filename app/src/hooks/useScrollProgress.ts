import { useEffect, useRef } from "react";

/**
 * Updates a 1px reading-progress hairline directly via GPU `transform: scaleX()`
 * inside requestAnimationFrame — zero React re-renders while scrolling.
 */
export function useScrollProgress<
  TScroll extends HTMLElement,
  TBar extends HTMLElement
>(resetKey?: string | number) {
  const scrollRef = useRef<TScroll | null>(null);
  const barRef = useRef<TBar | null>(null);

  useEffect(() => {
    const el = scrollRef.current;
    const bar = barRef.current;
    if (!el || !bar) return;

    let rafId = 0;

    const update = () => {
      rafId = 0;
      const max = el.scrollHeight - el.clientHeight;
      if (max <= 0) {
        bar.style.opacity = "0";
        bar.style.transform = "scaleX(0)";
        return;
      }
      bar.style.opacity = "1";
      const progress = Math.min(1, Math.max(0, el.scrollTop / max));
      bar.style.transform = `scaleX(${progress.toFixed(4)})`;
    };

    const onScroll = () => {
      if (!rafId) {
        rafId = window.requestAnimationFrame(update);
      }
    };

    update();
    el.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll, { passive: true });

    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      el.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
    };
  }, [resetKey]);

  return { scrollRef, barRef };
}
