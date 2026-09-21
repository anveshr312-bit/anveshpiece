"use client";

import React, { useState, useEffect, useRef, useCallback } from "react";
import dynamic from "next/dynamic";
import { ShipStateProvider } from "@/components/3d/ShipStateManager";
import { WorldPhase } from "@/components/waves/systems/WorldPhase";
import { ThematicHUD } from "@/components/ui/ThematicHUD";
const UnifiedWorld = dynamic(() => import("@/components/waves/UnifiedWorld"), { ssr: false });
const INTRO_HEIGHT_VH = 1000;

export default function Home() {
  const [isFreeRoam, setIsFreeRoam] = useState(false);
  const progressRef = useRef(0);
  const worldPhaseRef = useRef<WorldPhase>(WorldPhase.SPACE);
  const worldPhaseProgressRef = useRef(0);

  // ── Phase change callback from WorldController ──────────────────────────
  const handlePhaseChange = useCallback((phase: WorldPhase, progress: number) => {
    worldPhaseRef.current = phase;
    worldPhaseProgressRef.current = progress;
  }, []);

  return (
    <main className="relative bg-black overflow-hidden" style={{ height: "100vh", width: "100vw" }}>
      <ShipStateProvider>
        {/* Thematic Loading Screen HUD */}
        <ThematicHUD />

        {/* Single unified canvas */}
        <UnifiedWorld
          progressRef={progressRef}
          isFreeRoam={isFreeRoam}
          onPhaseChange={handlePhaseChange}
        />
      </ShipStateProvider>
    </main>
  );
}
