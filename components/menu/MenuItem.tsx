"use client";

import React from "react";
import styles from "./MainMenu.module.css";

interface MenuItemProps {
  label: string;
  index: number;
  selected: boolean;
  visible: boolean;
  fadingOut: boolean;
  reducedMotion: boolean;
  entranceDelayMs: number;
  exitDelayMs: number;
  buttonRef: (el: HTMLButtonElement | null) => void;
  onPointerMove: (e: React.PointerEvent) => void;
  onFocus: () => void;
  onClick: (e: React.MouseEvent<HTMLButtonElement>) => void;
}

export function MenuItem({
  label,
  selected,
  visible,
  fadingOut,
  reducedMotion,
  entranceDelayMs,
  exitDelayMs,
  buttonRef,
  onPointerMove,
  onFocus,
  onClick,
}: MenuItemProps) {
  const isShown = visible && !fadingOut;
  const delay = reducedMotion ? 0 : fadingOut ? exitDelayMs : entranceDelayMs;

  return (
    <li className={styles.menuRow}>
      <button
        ref={buttonRef}
        type="button"
        aria-current={selected ? "true" : undefined}
        onPointerMove={onPointerMove}
        onFocus={onFocus}
        onClick={onClick}
        className={`${styles.menuButton} ${selected ? styles.menuButtonSelected : ""}`}
        style={{
          opacity: isShown ? 1 : 0,
          transform: !isShown
            ? fadingOut
              ? undefined
              : "translate3d(-10px, 0, 0) scale(1)"
            : selected
              ? undefined
              : "translate3d(0, 0, 0) scale(1)",
          transitionDelay: `${delay}ms`,
        }}
      >
        {selected && (
          <span
            aria-hidden="true"
            className={`${styles.brushstrokeWrap} ${
              isShown ? styles.brushstrokeActive : ""
            }`}
          >
            <svg
              width="100%"
              height="100%"
              viewBox="0 0 240 36"
              preserveAspectRatio="none"
              fill="none"
            >
              <defs>
                <linearGradient
                  id="brushWashGrad"
                  x1="0"
                  y1="18"
                  x2="240"
                  y2="18"
                  gradientUnits="userSpaceOnUse"
                >
                  <stop offset="0%" stopColor="#D6AB58" stopOpacity="0.36" />
                  <stop offset="55%" stopColor="#A47735" stopOpacity="0.18" />
                  <stop offset="100%" stopColor="#A47735" stopOpacity="0" />
                </linearGradient>
              </defs>
              <path
                d="M4 17C28 9 76 11 124 10C168 9 204 11 236 16C226 23 184 26 132 25C82 24 38 28 7 22C3 21 1 19 4 17Z"
                fill="url(#brushWashGrad)"
              />
            </svg>
          </span>
        )}

        <span>{label}</span>
      </button>
    </li>
  );
}
