import React from "react";
import { Check } from "lucide-react";

interface ToastProps {
  message: string | null;
  withBottomNav?: boolean;
}

export const Toast: React.FC<ToastProps> = ({
  message,
  withBottomNav = true,
}) => {
  if (!message) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="animate-toast-in pointer-events-none fixed left-1/2 z-50 flex max-w-[90vw] items-center gap-2 rounded-full border px-4 py-2.5 text-xs font-medium shadow-lg"
      style={{
        bottom: withBottomNav
          ? "calc(env(safe-area-inset-bottom, 0px) + 78px)"
          : "calc(env(safe-area-inset-bottom, 0px) + 84px)",
        backgroundColor: "var(--bg-elevated)",
        borderColor: "var(--border-gold)",
        color: "var(--text-primary)",
      }}
    >
      <Check
        className="h-3.5 w-3.5 shrink-0"
        style={{ color: "var(--accent-gold)" }}
      />
      <span className="truncate">{message}</span>
    </div>
  );
};
