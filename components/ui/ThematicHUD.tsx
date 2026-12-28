"use client";

import React, { useEffect, useState } from "react";
import {
  useJourneyPhase,
  useJourneyReadiness,
  useOrientationPaused,
  JourneyPhase,
  journeyManager,
} from "../waves/systems/JourneyManager";
import { useMobileViewport } from "@/hooks/useMobileViewport";
import { audioEngine } from "@/lib/audioEngine";

const DESCENT_LINES = [
  "Descending from the Blue Star...",
  "Entering the Grand Line sky...",
  "Approaching the White Sea...",
];

/**
 * Lightweight descent HUD shown only between Earth readiness and Main Menu entry.
 * Unmounts completely once MAIN_MENU is reached.
 */
export function ThematicHUD() {
  const phase = useJourneyPhase();
  const readiness = useJourneyReadiness();
  const orientationPaused = useOrientationPaused();
  const { isPortraitBlocked } = useMobileViewport();
  const [lineIndex, setLineIndex] = useState(0);
  const [skipPending, setSkipPending] = useState(false);
  const [hudVisible, setHudVisible] = useState(false);

  const isPaused = orientationPaused || isPortraitBlocked;

  const isCinematicActive =
    phase === JourneyPhase.LOADING_DESCENT ||
    phase === JourneyPhase.HOLDING_PATTERN ||
    phase === JourneyPhase.BREAKTHROUGH ||
    phase === JourneyPhase.ASSEMBLY;

  useEffect(() => {
    if (!readiness.earthReady || !isCinematicActive || isPaused) {
      setHudVisible(false);
      return;
    }
    const showTimer = setTimeout(() => setHudVisible(true), 450);
    return () => clearTimeout(showTimer);
  }, [readiness.earthReady, isCinematicActive, isPaused]);

  useEffect(() => {
    if (!isCinematicActive || isPaused) return;
    const interval = setInterval(() => {
      setLineIndex((i) => (i + 1) % DESCENT_LINES.length);
    }, 2100);
    return () => clearInterval(interval);
  }, [isCinematicActive, isPaused]);

  if (!isCinematicActive || !readiness.earthReady || readiness.webglError || isPaused) {
    return null;
  }

  const showBottomHud =
    hudVisible &&
    (phase === JourneyPhase.LOADING_DESCENT || phase === JourneyPhase.HOLDING_PATTERN);

  const canSkip = readiness.earthReady;

  const handleSkip = () => {
    audioEngine.unlock();
    audioEngine.playReturnTick();
    setSkipPending(true);
    journeyManager.requestSkipIntro();
  };

  return (
    <>
      {showBottomHud && (
        <div
          className="fixed left-1/2 -translate-x-1/2 flex flex-col items-center gap-2 z-40 pointer-events-none select-none transition-opacity duration-700"
          style={{ bottom: "max(18px, calc(env(safe-area-inset-bottom, 0px) + 12px))" }}
        >
          <img
            src="/images/optimized/helm-v1.webp"
            alt=""
            width={32}
            height={32}
            className="w-7 h-7 md:w-8 md:h-8 object-contain animate-spin opacity-80"
            style={{ animationDuration: "4.5s" }}
          />
          <p className="font-serif text-[#F4E8D0]/75 text-xs md:text-sm tracking-[0.06em] text-center whitespace-nowrap">
            {DESCENT_LINES[lineIndex]}
          </p>
        </div>
      )}

      {canSkip && (
        <button
          type="button"
          onClick={handleSkip}
          disabled={skipPending && !readiness.heroAssetsReady}
          aria-label="Skip opening descent"
          className="voyage-control fixed z-40 px-3.5 py-2 min-h-[44px] flex items-center gap-2 font-ui text-xs tracking-[0.16em] uppercase text-[#DCE1DD]/75 hover:text-[#FFF1CE] transition-colors cursor-pointer pointer-events-auto focus-visible:outline focus-visible:outline-1 focus-visible:outline-[#D6AB58]"
          style={{
            bottom: "max(14px, env(safe-area-inset-bottom, 0px))",
            right: "max(18px, env(safe-area-inset-right, 0px))",
          }}
        >
          <span>{skipPending && !readiness.heroAssetsReady ? "Preparing Sea..." : "Skip Intro"}</span>
          <span aria-hidden="true" className="text-[#D6AB58]">›</span>
        </button>
      )}
    </>
  );
}
