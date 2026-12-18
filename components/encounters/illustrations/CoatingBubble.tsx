"use client";

import React from "react";
import styles from "../Encounter.module.css";

export function CoatingBubble({ reducedMotion }: { reducedMotion: boolean }) {
  return (
    <svg
      viewBox="0 0 240 200"
      className={styles.propSvg}
      fill="none"
      aria-hidden="true"
    >
      {/* Translucent resin bubble */}
      <circle
        cx="118"
        cy="104"
        r="64"
        fill="#66BBD3"
        fillOpacity="0.12"
        stroke="#D8EEF0"
        strokeOpacity="0.72"
        strokeWidth="2"
      />
      <path
        d="M80 68 A48 48 0 0 1 118 52"
        stroke="#FFF1CE"
        strokeOpacity="0.75"
        strokeWidth="2.4"
        strokeLinecap="round"
      />
      {/* Tiny ship silhouette floating inside */}
      <g transform="translate(118, 108)">
        <g className={reducedMotion ? "" : styles.gentleBob}>
          <path d="M-28 8 H28 L20 22 H-20 Z" fill="#765139" stroke="#D6AB58" strokeWidth="1.5" />
          <line x1="0" y1="8" x2="0" y2="-26" stroke="#F6ECD5" strokeWidth="2" />
          <path d="M2 -24 Q20 -12 2 2 Z" fill="#F6ECD5" />
        </g>
      </g>
      {/* Small drifting secondary bubble */}
      <g className={reducedMotion ? "" : styles.bubbleDrift}>
        <circle cx="186" cy="54" r="9" stroke="#D8EEF0" strokeOpacity="0.7" strokeWidth="1.5" />
        <circle cx="198" cy="36" r="4" stroke="#D8EEF0" strokeOpacity="0.6" strokeWidth="1.2" />
      </g>
    </svg>
  );
}
