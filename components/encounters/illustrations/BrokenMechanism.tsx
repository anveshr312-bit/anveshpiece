"use client";

import React from "react";
import styles from "../Encounter.module.css";

export function BrokenMechanism({ reducedMotion }: { reducedMotion: boolean }) {
  return (
    <svg
      viewBox="0 0 240 200"
      className={styles.propSvg}
      fill="none"
      aria-hidden="true"
    >
      {/* Secondary misaligned gear */}
      <g transform="translate(166, 68)">
        <g className={reducedMotion ? "" : styles.gearSlow}>
          <circle cx="0" cy="0" r="24" stroke="#66BBD3" strokeWidth="6" strokeDasharray="8 6" />
          <circle cx="0" cy="0" r="14" fill="#10263B" stroke="#66BBD3" strokeWidth="1.8" />
        </g>
      </g>
      {/* Main brass mechanical compass housing */}
      <g transform="translate(108, 108)">
        <circle cx="0" cy="0" r="56" fill="#10263B" stroke="#D6AB58" strokeWidth="3.2" />
        <circle cx="0" cy="0" r="46" stroke="#66BBD3" strokeOpacity="0.45" strokeWidth="1.5" strokeDasharray="3 5" />
        {/* Inner gear teeth */}
        <circle cx="0" cy="0" r="28" stroke="#D6AB58" strokeOpacity="0.35" strokeWidth="5" strokeDasharray="6 6" />
        {/* Confused rotating needle */}
        <g className={reducedMotion ? "" : styles.compassWander}>
          <path d="M0 -36 L6 0 L0 6 L-6 0 Z" fill="#D6AB58" />
          <path d="M0 36 L6 0 L0 -6 L-6 0 Z" fill="#F6ECD5" fillOpacity="0.85" />
          <circle cx="0" cy="0" r="5" fill="#10263B" stroke="#D6AB58" strokeWidth="2" />
        </g>
      </g>
    </svg>
  );
}
