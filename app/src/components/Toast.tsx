import React from "react";
import { AlertCircle, Check } from "lucide-react";

export type ToastVariant = "success" | "error";

interface ToastProps {
  message: string | null;
  variant?: ToastVariant;
  withBottomNav?: boolean;
}

export const Toast: React.FC<ToastProps> = ({
  message,
  variant = "success",
  withBottomNav = true,
}) => {
  if (!message) return null;

  const isError = variant === "error";

  return (
    <div
      role={isError ? "alert" : "status"}
      aria-live={isError ? "assertive" : "polite"}
      className="animate-toast-in pointer-events-none fixed left-1/2 z-50 flex max-w-[90vw] items-center gap-2 rounded-xl border px-4 py-2.5 text-xs font-medium shadow-sm"
      style={{
        bottom: withBottomNav
          ? "calc(env(safe-area-inset-bottom, 0px) + 88px)"
          : "calc(env(safe-area-inset-bottom, 0px) + 76px)",
        backgroundColor: "var(--bg-elevated)",
        borderColor: isError ? "var(--danger)" : "var(--border-gold)",
        color: "var(--text-primary)",
      }}
    >
      {isError ? (
        <AlertCircle
          className="h-4 w-4 shrink-0"
          strokeWidth={1.5}
          style={{ color: "var(--danger)" }}
        />
      ) : (
        <Check
          className="h-4 w-4 shrink-0"
          strokeWidth={1.5}
          style={{ color: "var(--accent-gold)" }}
        />
      )}
      <span className="truncate">{message}</span>
    </div>
  );
};
