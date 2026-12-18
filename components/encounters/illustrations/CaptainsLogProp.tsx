"use client";

import React from "react";
import styles from "../Encounter.module.css";

export function CaptainsLogProp({ reducedMotion }: { reducedMotion: boolean }) {
  return (
    <svg
      viewBox="0 0 240 200"
      className={styles.propSvg}
      fill="none"
      aria-hidden="true"
    >
      {/* Open leather-bound captain's logbook */}
      <rect x="34" y="40" width="172" height="122" rx="4" fill="#765139" stroke="#D6AB58" strokeWidth="2" />
      {/* Left & right parchment pages */}
      <path d="M44 48 H118 V152 H44 Z" fill="#F6ECD5" />
      <path d="M122 48 H196 V152 H122 Z" fill="#ECE0C4" />
      <line x1="120" y1="46" x2="120" y2="154" stroke="#765139" strokeWidth="2" />
      {/* Handwritten lines */}
      <path
        d="M56 70 H106 M56 84 H98 M56 98 H104 M56 112 H88 M132 70 H182 M132 84 H168"
        stroke="#10263B"
        strokeOpacity="0.55"
        strokeWidth="2"
        strokeLinecap="round"
      />
      {/* Resting feather quill */}
      <g transform="translate(154, 114) rotate(22)">
        <g className={reducedMotion ? "" : styles.gentleFloat}>
          <path
            d="M0 -42 C12 -28, 12 4, 0 18 C-8 4, -8 -28, 0 -42 Z"
            fill="#FFF1CE"
            stroke="#765139"
            strokeWidth="1.4"
          />
          <line x1="0" y1="-40" x2="0" y2="28" stroke="#D6AB58" strokeWidth="1.8" />
        </g>
      </g>
    </svg>
  );
}
