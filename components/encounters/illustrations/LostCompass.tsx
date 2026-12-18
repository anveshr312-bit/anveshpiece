"use client";

import React from "react";
import styles from "../Encounter.module.css";

export function LostCompass({ reducedMotion }: { reducedMotion: boolean }) {
  return (
    <svg
      viewBox="0 0 240 200"
      className={styles.propSvg}
      fill="none"
      aria-hidden="true"
    >
      {/* Torn looping nautical chart */}
      <path
        d="M24 38 L108 26 L136 34 L208 22 L218 68 L206 108 L216 158 L148 168 L112 158 L32 172 L18 118 L28 76 Z"
        fill="#F6ECD5"
        fillOpacity="0.93"
        stroke="#765139"
        strokeWidth="2"
      />
      <path
        d="M24 38 L36 52 M208 22 L195 38 M216 158 L200 144"
        stroke="#765139"
        strokeOpacity="0.45"
        strokeWidth="1.2"
      />
      {/* Absurd looping route */}
      <path
        d="M44 132 C70 72, 120 74, 108 112 C96 146, 56 122, 82 88 C108 54, 152 62, 146 98 C140 132, 106 120, 128 84 C146 56, 178 68, 186 50"
        stroke="#A13D32"
        strokeWidth="2.2"
        strokeDasharray="5 4"
        strokeLinecap="round"
      />
      <path d="M180 46 L190 46 L186 56" stroke="#A13D32" strokeWidth="2" strokeLinecap="round" />

      {/* Compass ring sitting on the corner of the chart */}
      <g transform="translate(158, 126)">
        <circle cx="0" cy="0" r="34" fill="#10263B" stroke="#D6AB58" strokeWidth="3" />
        <circle cx="0" cy="0" r="27" stroke="#F6ECD5" strokeOpacity="0.35" strokeWidth="1" />
        <text x="0" y="-17" textAnchor="middle" fill="#F6ECD5" fontSize="8" fontFamily="serif">S?</text>
        <text x="0" y="23" textAnchor="middle" fill="#F6ECD5" fontSize="8" fontFamily="serif">N</text>
        {/* Confused oscillating compass needle */}
        <g className={reducedMotion ? "" : styles.compassWander}>
          <path d="M0 -21 L5 0 L0 3 L-5 0 Z" fill="#A13D32" />
          <path d="M0 21 L5 0 L0 -3 L-5 0 Z" fill="#F6ECD5" />
          <circle cx="0" cy="0" r="3" fill="#D6AB58" />
        </g>
      </g>
    </svg>
  );
}
