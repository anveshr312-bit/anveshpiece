"use client";

import React from "react";
import { Canvas } from "@react-three/fiber";
import { WorldController } from "./WorldController";
import { WorldPhase } from "./systems/WorldPhase";

interface UnifiedWorldProps {
  progressRef: React.MutableRefObject<number>;
  isFreeRoam: boolean;
  onPhaseChange?: (phase: WorldPhase, progress: number) => void;
}

export default function UnifiedWorld({ progressRef, isFreeRoam, onPhaseChange }: UnifiedWorldProps) {
  return (
    <div className="fixed inset-0 bg-black" style={{ zIndex: 15 }}>
      <Canvas
        camera={{ position: [0, 12, 120], fov: 25, far: 20000 }}
        gl={{ antialias: true, powerPreference: "high-performance", alpha: false }}
        dpr={[0.75, 1.5]}
      >
        <WorldController
          progressRef={progressRef}
          isFreeRoam={isFreeRoam}
          onPhaseChange={onPhaseChange}
        />
      </Canvas>
    </div>
  );
}