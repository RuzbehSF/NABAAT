import React from "react";

interface CornerOrnamentProps {
  position: "top-right" | "top-left" | "bottom-right" | "bottom-left";
  size?: number;
  animate?: boolean;
}

const TRANSFORMS: Record<CornerOrnamentProps["position"], string> = {
  "top-right": "rotate(90 16 16)",
  "top-left": "rotate(0 16 16)",
  "bottom-right": "rotate(180 16 16)",
  "bottom-left": "rotate(270 16 16)",
};

const POS_CLASS: Record<CornerOrnamentProps["position"], string> = {
  "top-right": "top-2 right-2",
  "top-left": "top-2 left-2",
  "bottom-right": "bottom-2 right-2",
  "bottom-left": "bottom-2 left-2",
};

export const CornerOrnament: React.FC<CornerOrnamentProps> = ({
  position,
  size = 22,
  animate = false,
}) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 32 32"
    fill="none"
    aria-hidden="true"
    className={`pointer-events-none absolute ${POS_CLASS[position]}`}
    style={{ color: "var(--accent-gold)", opacity: 0.72 }}
  >
    <g transform={TRANSFORMS[position]}>
      <path
        d="M3 29V3H29"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="square"
        className={animate ? "animate-ornament-draw" : undefined}
        style={animate ? { strokeDasharray: 54 } : undefined}
      />
      <path
        d="M9 21V9H21"
        stroke="currentColor"
        strokeWidth="1.1"
        strokeLinecap="square"
        opacity="0.7"
        className={animate ? "animate-ornament-draw" : undefined}
        style={
          animate ? { strokeDasharray: 28, animationDelay: "70ms" } : undefined
        }
      />
      <rect
        x="2.2"
        y="2.2"
        width="3.6"
        height="3.6"
        transform="rotate(45 4 4)"
        fill="currentColor"
        className={animate ? "animate-scale-in" : undefined}
        style={animate ? { animationDelay: "90ms" } : undefined}
      />
    </g>
  </svg>
);
