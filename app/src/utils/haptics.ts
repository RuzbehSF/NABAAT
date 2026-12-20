const TICK_THROTTLE_MS = 28;
let lastTickAt = 0;

function canVibrate(): boolean {
  if (typeof window === "undefined" || typeof navigator === "undefined") {
    return false;
  }
  if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) {
    return false;
  }
  return typeof navigator.vibrate === "function";
}

function pulse(ms: number) {
  if (!canVibrate()) return;
  try {
    navigator.vibrate(ms);
  } catch {
    // Silently ignore unsupported or blocked vibration calls
  }
}

/** Subtle notch tick while riffling book-edge leaves (throttled >= 28ms). */
export function hapticTick() {
  const now = performance.now();
  if (now - lastTickAt < TICK_THROTTLE_MS) return;
  lastTickAt = now;
  pulse(4);
}

/** Gentle confirmation pulse when Hold-to-Intend completes or riffle releases. */
export function hapticReady() {
  pulse(12);
}

/** Tactile confirmation when choosing the right or left spread page. */
export function hapticSelect() {
  pulse(10);
}
