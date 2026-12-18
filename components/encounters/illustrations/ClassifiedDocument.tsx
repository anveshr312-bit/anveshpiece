"use client";

import React from "react";
import styles from "../Encounter.module.css";

export function ClassifiedDocument({ reducedMotion }: { reducedMotion: boolean }) {
  return (
    <svg
      viewBox="0 0 240 200"
      className={styles.propSvg}
      fill="none"
      aria-hidden="true"
    >
      {/* Back sheet */}
      <rect
        x="48"
        y="22"
        width="144"
        height="156"
        rx="2"
        transform="rotate(-4 120 100)"
        fill="#E4D6B8"
        stroke="#765139"
        strokeWidth="1.4"
      />
      {/* Front naval dossier with folded top-right corner */}
      <path
        d="M52 24 H164 L196 56 V176 H52 Z"
        fill="#F6ECD5"
        stroke="#765139"
        strokeWidth="1.8"
      />
      <path d="M164 24 V56 H196 Z" fill="#D9C8A3" stroke="#765139" strokeWidth="1.5" />
      {/* Redacted ink bars */}
      <line x1="72" y1="56" x2="144" y2="56" stroke="#10263B" strokeWidth="2.4" strokeOpacity="0.6" />
      <rect x="72" y="72" width="98" height="8" fill="#10263B" fillOpacity="0.82" />
      <rect x="72" y="88" width="76" height="8" fill="#10263B" fillOpacity="0.82" />
      <line x1="72" y1="112" x2="162" y2="112" stroke="#10263B" strokeWidth="1.5" strokeOpacity="0.35" />
      <rect x="72" y="124" width="88" height="8" fill="#10263B" fillOpacity="0.72" />
      {/* Bold muted red ink stamp */}
      <g
        transform="translate(124, 108) rotate(-14)"
        className={reducedMotion ? "" : styles.stampSettle}
      >
        <rect
          x="-54"
          y="-17"
          width="108"
          height="34"
          rx="2"
          fill="#F6ECD5"
          fillOpacity="0.4"
          stroke="#A13D32"
          strokeWidth="3"
        />
        <text
          x="0"
          y="5"
          textAnchor="middle"
          fill="#A13D32"
          fontSize="14"
          fontWeight="700"
          letterSpacing="2.4"
          fontFamily="sans-serif"
        >
          CLASSIFIED
        </text>
      </g>
    </svg>
  );
}
