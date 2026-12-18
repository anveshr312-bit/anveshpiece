"use client";

import React from "react";
import styles from "../Encounter.module.css";

export function SilentReceiver({ reducedMotion }: { reducedMotion: boolean }) {
  return (
    <svg
      viewBox="0 0 240 200"
      className={styles.propSvg}
      fill="none"
      aria-hidden="true"
    >
      {/* Brass cradle & nautical receiver */}
      <rect x="64" y="136" width="112" height="24" rx="4" fill="#765139" stroke="#D6AB58" strokeWidth="2" />
      <path d="M84 136 V116 M156 136 V116" stroke="#D6AB58" strokeWidth="4" strokeLinecap="round" />
      {/* Acoustic receiver handset resting tilted in cradle */}
      <g transform="translate(120, 108) rotate(-4)">
        <path
          d="M-54 4 C-32 -14, 32 -14, 54 4"
          stroke="#F6ECD5"
          strokeWidth="12"
          strokeLinecap="round"
        />
        <circle cx="-54" cy="6" r="13" fill="#D6AB58" stroke="#10263B" strokeWidth="2" />
        <circle cx="54" cy="6" r="13" fill="#D6AB58" stroke="#10263B" strokeWidth="2" />
      </g>
      {/* Coiled brass cord */}
      <path
        d="M68 122 C54 136, 46 154, 62 164 C74 172, 92 168, 96 160"
        stroke="#D6AB58"
        strokeWidth="2"
        strokeDasharray="3 2"
        fill="none"
      />
      {/* Unanswered signal indicators */}
      <g className={reducedMotion ? "" : styles.gentleFloat}>
        <text x="156" y="64" fill="#F6ECD5" fillOpacity="0.82" fontSize="14" fontFamily="serif" letterSpacing="2">
          z
        </text>
        <text x="172" y="50" fill="#D6AB58" fillOpacity="0.82" fontSize="17" fontFamily="serif" letterSpacing="2">
          z
        </text>
      </g>
    </svg>
  );
}
