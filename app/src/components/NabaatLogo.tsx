import React from "react";

export const NABAAT_STAR_PATH =
  "M 499.76 83.74 Q 504.3 139.99 560.55 144.53 Q 504.3 149.07 499.76 205.32 Q 495.21 149.07 438.96 144.53 Q 495.21 139.99 499.76 83.74 Z";

export const NABAAT_KITE_PATH =
  "M 499.76 225.59 L 611.57 359.38 L 499.76 714.36 L 387.94 359.38 Z";

export const NABAAT_BOOK_PATH =
  "M 211.91 566.41 L 271.48 566.41 L 213.87 664.31 Q 382.08 703.32 499.76 853.52 Q 617.43 703.32 785.64 664.31 L 728.03 566.41 L 787.6 566.41 L 892.09 738.04 L 499.76 905.76 L 107.42 738.04 Z";

interface NabaatLogoProps {
  size?: number;
  className?: string;
}

export const NabaatLogo: React.FC<NabaatLogoProps> = ({
  size = 24,
  className = "",
}) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 1000 1000"
    fill="currentColor"
    aria-hidden="true"
    className={className}
  >
    <path d={NABAAT_STAR_PATH} />
    <path d={NABAAT_KITE_PATH} />
    <path d={NABAAT_BOOK_PATH} />
  </svg>
);
