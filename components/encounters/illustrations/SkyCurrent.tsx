"use client";

import React from "react";
import styles from "../Encounter.module.css";

export function SkyCurrent({ reducedMotion }: { reducedMotion: boolean }) {
  return (
    <svg
      viewBox="0 0 240 200"
      className={styles.propSvg}
      fill="none"
      aria-hidden="true"
    >
      {/* Sea level horizon line */}
      <path d="M26 152 Q76 144 120 152 T214 152" stroke="#66BBD3" strokeWidth="2" />
      {/* Upward current plume outline */}
      <path
        d="M94 152 C92 110, 74 78, 60 46 M146 152 C148 110, 166 78, 180 46"
        stroke="#F6ECD5"
        strokeOpacity="0.7"
        strokeWidth="2"
        strokeDasharray="5 4"
      />
      {/* Cloud strata at top */}
      <path
        d="M44 46 Q68 28 96 42 Q122 24 150 40 Q176 28 198 46"
        stroke="#F6ECD5"
        strokeWidth="2.5"
        strokeLinecap="round"
      />
      {/* Ironic downward current arrow */}
      <g className={reducedMotion ? "" : styles.gentleBob}>
        <line x1="120" y1="54" x2="120" y2="130" stroke="#D6AB58" strokeWidth="3" strokeLinecap="round" />
        <path d="M106 116 L120 134 L134 116" stroke="#D6AB58" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
      </g>
    </svg>
  );
}
