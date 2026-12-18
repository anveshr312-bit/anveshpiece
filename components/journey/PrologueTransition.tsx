"use client";

import React from "react";
import {
  useJourneyPhase,
  useMistIntensity,
  JourneyPhase,
} from "@/components/waves/systems/JourneyManager";
import FogAnimation from "@/components/ui/FogAnimation";

/**
 * Lightweight atmospheric mist layer bridging ENTERING_MIST -> PROLOGUE -> LEAVING_MIST.
 * Keeps the 3D scene continuous behind the mist without full-screen blur filters or black fades.
 */
export function PrologueTransition() {
  const phase = useJourneyPhase();
  const mist = useMistIntensity();

  const shouldRender =
    phase === JourneyPhase.ENTERING_MIST ||
    phase === JourneyPhase.PROLOGUE ||
    phase === JourneyPhase.LEAVING_MIST ||
    mist > 0.01;

  if (!shouldRender) {
    return null;
  }

  const mistAlpha = Math.min(Math.max(mist, 0), 1);

  return (
    <div
      aria-hidden="true"
      className="fixed inset-0 z-[25] pointer-events-none select-none overflow-hidden"
      style={{
        opacity: mistAlpha,
        background:
          "radial-gradient(ellipse 110% 95% at 50% 45%, rgba(20, 46, 74, 0.72) 0%, rgba(10, 26, 46, 0.90) 68%, rgba(6, 16, 30, 0.96) 100%)",
        transition: "opacity 160ms linear",
      }}
    >
      <div className="absolute inset-0 opacity-70">
        <FogAnimation />
      </div>
    </div>
  );
}
