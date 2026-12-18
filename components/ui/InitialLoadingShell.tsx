"use client";

import React, { useEffect, useState } from "react";
import {
  useJourneyPhase,
  useJourneyReadiness,
  useOrientationPaused,
  JourneyPhase,
} from "../waves/systems/JourneyManager";
import { useMobileViewport } from "@/hooks/useMobileViewport";

const MESSAGES = [
  "Charting your course...",
  "Setting sail...",
  "Finding the Grand Line...",
  "Preparing the Sunny...",
];

/**
 * Tier-0 SSR-friendly loading shell.
 * Zero Three.js or Framer Motion imports so the browser paints immediately.
 * Unmounts cleanly once the main menu or exploration begins.
 */
export function InitialLoadingShell() {
  const phase = useJourneyPhase();
  const readiness = useJourneyReadiness();
  const orientationPaused = useOrientationPaused();
  const { isPortraitBlocked } = useMobileViewport();
  const [msgIndex, setMsgIndex] = useState(0);
  const [coverDismissed, setCoverDismissed] = useState(false);

  const blocked = orientationPaused || isPortraitBlocked;

  const isMenuOrBeyond =
    phase !== JourneyPhase.LOADING_DESCENT &&
    phase !== JourneyPhase.HOLDING_PATTERN &&
    phase !== JourneyPhase.BREAKTHROUGH &&
    phase !== JourneyPhase.ASSEMBLY;

  const isCoverVisible = !readiness.earthReady && !readiness.webglError;

  // Fade out and unmount initial cover cleanly once Earth is ready
  useEffect(() => {
    if (!isCoverVisible && !coverDismissed) {
      const timer = setTimeout(() => setCoverDismissed(true), 500);
      return () => clearTimeout(timer);
    }
  }, [isCoverVisible, coverDismissed]);

  // Stop rotating phrases once menu is reached or while orientation gate is active
  useEffect(() => {
    if (isMenuOrBeyond || blocked) return;
    const interval = setInterval(() => {
      setMsgIndex((i) => (i + 1) % MESSAGES.length);
    }, 1800);
    return () => clearInterval(interval);
  }, [isMenuOrBeyond, blocked]);

  if (isMenuOrBeyond || coverDismissed || blocked) {
    return null;
  }

  return (
    <div
      id="initial-loading-shell"
      aria-live="polite"
      className={`fixed inset-0 z-50 flex flex-col items-center justify-center bg-[#02050c] select-none pointer-events-none transition-opacity duration-500 ease-out ${
        isCoverVisible ? "opacity-100" : "opacity-0"
      }`}
    >
      {/* Subtle deep-space starfield matching SkySystem */}
      <div
        className="absolute inset-0 pointer-events-none opacity-75"
        style={{
          backgroundImage: `
            radial-gradient(1px 1px at 25px 35px, rgba(255,255,255,0.9), transparent),
            radial-gradient(1.5px 1.5px at 150px 75px, rgba(255,255,255,0.85), transparent),
            radial-gradient(1px 1px at 90px 180px, rgba(255,255,255,0.65), transparent),
            radial-gradient(1.5px 1.5px at 280px 120px, rgba(255,255,255,0.9), transparent),
            radial-gradient(1px 1px at 320px 240px, rgba(255,255,255,0.55), transparent),
            radial-gradient(2px 2px at 450px 80px, rgba(255,255,255,0.9), transparent),
            radial-gradient(1px 1px at 520px 300px, rgba(255,255,255,0.7), transparent),
            radial-gradient(1.5px 1.5px at 600px 150px, rgba(255,255,255,0.85), transparent)
          `,
          backgroundSize: "620px 360px",
        }}
      />

      {/* Atmospheric celestial rim glow */}
      <div
        className="absolute w-[280px] h-[280px] rounded-full blur-3xl opacity-30 pointer-events-none"
        style={{
          background:
            "radial-gradient(circle, rgba(46, 140, 255, 0.35) 0%, rgba(13, 46, 153, 0.12) 55%, transparent 75%)",
        }}
      />

      <div className="relative z-10 flex flex-col items-center gap-4 text-center px-6">
        <img
          src="/images/optimized/helm-v1.webp"
          alt="Straw Hat Helm"
          width={72}
          height={72}
          className="w-16 h-16 md:w-[72px] md:h-[72px] object-contain animate-spin"
          style={{ animationDuration: "4.5s" }}
        />
        <span className="font-ui text-[11px] font-medium tracking-[0.28em] text-sky-200/60 uppercase">
          Grand Line Expedition
        </span>
        <p className="font-serif text-[#F4E8D0]/85 text-base tracking-[0.08em] h-6">
          {MESSAGES[msgIndex]}
        </p>
      </div>
    </div>
  );
}
