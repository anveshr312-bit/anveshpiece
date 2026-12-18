"use client";

import React from "react";
import styles from "./MainMenu.module.css";

interface MenuCursorProps {
  offsetY: number;
  visible: boolean;
  confirming: boolean;
  reducedMotion: boolean;
}

/**
 * Single persistent 4-point nautical compass star marker.
 * Moves smoothly along Y via GPU-composited translate3d without mounting duplicates.
 */
export function MenuCursor({
  offsetY,
  visible,
  confirming,
  reducedMotion,
}: MenuCursorProps) {
  return (
    <div
      aria-hidden="true"
      className={styles.cursorTrack}
      style={{
        opacity: visible ? 1 : 0,
        transform: `translate3d(0, ${offsetY}px, 0) translateY(-50%)`,
      }}
    >
      <div
        className={`${!reducedMotion && !confirming ? styles.cursorIdle : ""} ${
          confirming ? styles.cursorConfirm : ""
        }`}
      >
        <svg
          width="28"
          height="32"
          viewBox="0 0 28 32"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
        >
          <defs>
            <linearGradient id="compassGoldTop" x1="14" y1="1" x2="14" y2="31" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#FFF1CE" />
              <stop offset="48%" stopColor="#D6AB58" />
              <stop offset="100%" stopColor="#A47735" />
            </linearGradient>
          </defs>
          {/* Sunlit upper-left & lower-right bevel facets */}
          <path
            d="M14 1.5L17.2 12.2L26.5 16L17.2 19.8L14 30.5L10.8 19.8L1.5 16L10.8 12.2L14 1.5Z"
            fill="url(#compassGoldTop)"
          />
          {/* Subtle darker shaded facet halves for sculptural hand-engraved depth */}
          <path
            d="M14 1.5L17.2 12.2L26.5 16H14V1.5Z"
            fill="#A47735"
            fillOpacity="0.34"
          />
          <path
            d="M14 30.5L10.8 19.8L1.5 16H14V30.5Z"
            fill="#A47735"
            fillOpacity="0.42"
          />
          {/* Crisp internal negative-space diamond aperture */}
          <path
            d="M14 11.4L16.3 16L14 20.6L11.7 16L14 11.4Z"
            fill="#0B2238"
            fillOpacity="0.88"
            stroke="#FFF1CE"
            strokeOpacity="0.65"
            strokeWidth="0.65"
          />
        </svg>
      </div>
    </div>
  );
}
