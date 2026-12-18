"use client";

import React, { useEffect, useState } from "react";
import { useMobileViewport } from "@/hooks/useMobileViewport";
import { mobileViewportController } from "@/lib/viewport/orientationController";
import { useGraphicsQuality } from "@/hooks/useGraphicsSettings";
import styles from "./OrientationGate.module.css";

/**
 * Lightweight, zero-WebGL maritime portrait orientation gate.
 * Renders immediately on touch-mobile portrait before Three.js or GLBs load,
 * fades smoothly once rotated to landscape, or yields via "Continue in portrait".
 */
export function OrientationGate() {
  const { isPortraitBlocked } = useMobileViewport();
  const { effectiveReducedMotion } = useGraphicsQuality();
  const [rendered, setRendered] = useState(isPortraitBlocked);

  useEffect(() => {
    if (isPortraitBlocked) {
      setRendered(true);
      return;
    }
    const timer = window.setTimeout(
      () => setRendered(false),
      effectiveReducedMotion ? 20 : 340
    );
    return () => window.clearTimeout(timer);
  }, [isPortraitBlocked, effectiveReducedMotion]);

  if (!rendered && !isPortraitBlocked) {
    return null;
  }

  return (
    <div
      id="orientation-gate"
      role="region"
      aria-label="Screen orientation guidance"
      aria-live="polite"
      className={styles.gateRoot}
      style={{
        opacity: isPortraitBlocked ? 1 : 0,
        pointerEvents: isPortraitBlocked ? "auto" : "none",
      }}
    >
      {/* Subtle layered ocean swells — lightweight inline SVG */}
      <div aria-hidden="true" className={styles.oceanHorizon}>
        <svg
          className={styles.waveBandSlow}
          viewBox="0 0 1200 180"
          preserveAspectRatio="none"
          fill="none"
        >
          <path
            d="M0 70 Q150 38 300 70 T600 70 T900 70 T1200 70 V180 H0 Z"
            fill="#1763A2"
            fillOpacity="0.32"
          />
        </svg>
        <svg
          className={styles.waveBandMid}
          viewBox="0 0 1200 160"
          preserveAspectRatio="none"
          fill="none"
        >
          <path
            d="M0 76 Q150 102 300 76 T600 76 T900 76 T1200 76 V160 H0 Z"
            fill="#248BC2"
            fillOpacity="0.22"
          />
        </svg>
      </div>

      {/* Spacer for optical vertical centering */}
      <div aria-hidden="true" className="h-6" />

      <div className={styles.centerStage}>
        <svg
          viewBox="0 0 140 140"
          className={styles.phoneIllustration}
          fill="none"
          aria-hidden="true"
        >
          {/* Curved directional counter-clockwise rotation arc */}
          <g className={effectiveReducedMotion ? "" : styles.arrowPulse}>
            <path
              d="M36 42 C24 62, 24 88, 38 104"
              stroke="#D6AB58"
              strokeOpacity="0.82"
              strokeWidth="1.8"
              strokeLinecap="round"
            />
            <path
              d="M29 99 L38 105 L40 94"
              stroke="#D6AB58"
              strokeOpacity="0.88"
              strokeWidth="1.8"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </g>

          {/* Minimal antique-gold mobile device silhouette */}
          <g className={effectiveReducedMotion ? "" : styles.phoneRotating}>
            <rect
              x="51"
              y="34"
              width="38"
              height="72"
              rx="6"
              fill="#0B2238"
              fillOpacity="0.72"
              stroke="#D6AB58"
              strokeWidth="2"
            />
            <rect
              x="56"
              y="43"
              width="28"
              height="52"
              rx="2"
              stroke="#FFF1CE"
              strokeOpacity="0.35"
              strokeWidth="1"
            />
            <line
              x1="64"
              y1="38.5"
              x2="76"
              y2="38.5"
              stroke="#D6AB58"
              strokeOpacity="0.65"
              strokeWidth="1.5"
              strokeLinecap="round"
            />
            <line
              x1="64"
              y1="100"
              x2="76"
              y2="100"
              stroke="#FFF1CE"
              strokeOpacity="0.6"
              strokeWidth="1.6"
              strokeLinecap="round"
            />
          </g>
        </svg>

        <h1 className={styles.headline}>Turn your device sideways</h1>
        <p className={styles.subcopy}>
          Every great voyage needs a wider horizon.
        </p>
      </div>

      <button
        id="continue-portrait-btn"
        type="button"
        onClick={() => mobileViewportController.setPortraitOverride(true)}
        className={styles.fallbackButton}
      >
        Continue in portrait
      </button>
    </div>
  );
}
