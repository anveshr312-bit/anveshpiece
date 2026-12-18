"use client";

import React from "react";
import styles from "../Encounter.module.css";

export function ShipyardBlueprint({ reducedMotion }: { reducedMotion: boolean }) {
  return (
    <svg
      viewBox="0 0 240 200"
      className={styles.propSvg}
      fill="none"
      aria-hidden="true"
    >
      {/* Partially unrolled naval blueprint */}
      <rect
        x="26"
        y="34"
        width="178"
        height="118"
        rx="2"
        fill="#10263B"
        stroke="#66BBD3"
        strokeOpacity="0.7"
        strokeWidth="1.8"
      />
      {/* Rolled curl on right edge */}
      <path
        d="M204 34 C216 34, 218 152, 204 152 C196 152, 196 34, 204 34 Z"
        fill="#173858"
        stroke="#66BBD3"
        strokeWidth="1.6"
      />
      {/* Blueprint grid */}
      <path
        d="M44 54 H186 M44 84 H186 M44 114 H186 M74 44 V142 M114 44 V142 M154 44 V142"
        stroke="#66BBD3"
        strokeOpacity="0.18"
        strokeWidth="1"
      />
      {/* Hull cross-section linework */}
      <path
        d="M52 104 Q112 138 176 96 L166 76 H68 Z"
        stroke="#F6ECD5"
        strokeWidth="1.8"
        strokeDasharray="4 3"
      />
      <line x1="114" y1="50" x2="114" y2="114" stroke="#D6AB58" strokeWidth="1.8" />
      {/* Detached wooden repair sign */}
      <g transform="translate(36, 134) rotate(-6)">
        <rect x="0" y="0" width="96" height="30" rx="2" fill="#765139" stroke="#D6AB58" strokeWidth="1.5" />
        <text x="48" y="19" textAnchor="middle" fill="#F6ECD5" fontSize="9.5" letterSpacing="1.6" fontFamily="sans-serif">
          DOCK CLOSED
        </text>
      </g>
      {/* Rolling loose bolt */}
      <g className={reducedMotion ? "" : styles.boltRoll}>
        <g transform="translate(172, 168)">
          <rect x="-8" y="-3" width="16" height="6" rx="1" fill="#D6AB58" />
          <rect x="-11" y="-6" width="5" height="12" rx="1" fill="#F6ECD5" />
        </g>
      </g>
    </svg>
  );
}
