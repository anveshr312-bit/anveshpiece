"use client";

import React, { useRef, MutableRefObject, useCallback } from "react";
import { useFrame } from "@react-three/fiber";
import { CameraSystem } from "./systems/CameraSystem";
import { SkySystem } from "./systems/SkySystem";
import { GlobeSystem } from "./systems/GlobeSystem";
import { CloudSystem } from "./systems/CloudSystem";
import { OceanSystem } from "./systems/OceanSystem";
import { SunnySystem } from "./systems/SunnySystem";
import { EnvironmentController } from "./systems/EnvironmentController";
import { PostProcessingController } from "./systems/PostProcessingController";
import { ReflectionTextSystem } from "./systems/ReflectionTextSystem";
import { JourneyOrchestrator } from "./systems/JourneyOrchestrator";
import {
  WorldPhase,
  PhaseInfo,
  computeWorldPhase,
} from "./systems/WorldPhase";

export function WorldController({
  progressRef,
  isFreeRoam,
  onPhaseChange,
}: {
  progressRef: MutableRefObject<number>;
  isFreeRoam: boolean;
  onPhaseChange?: (phase: WorldPhase, progress: number) => void;
}) {
  const descentDistanceRef = useRef(120);
  const velocityRef = useRef(0);
  const phaseInfoRef = useRef<PhaseInfo>({
    phase: WorldPhase.SPACE,
    phaseProgress: 0,
    phaseStartDist: 120,
    phaseEndDist: 20,
  });

  // Compute phase each frame and notify parent
  useFrame(() => {
    const info = computeWorldPhase(progressRef.current, isFreeRoam);
    const prevPhase = phaseInfoRef.current.phase;
    phaseInfoRef.current = info;

    // Notify page.tsx on phase change
    if (info.phase !== prevPhase && onPhaseChange) {
      onPhaseChange(info.phase, info.phaseProgress);
    }
  });

  return (
    <>
      <JourneyOrchestrator progressRef={progressRef} />
      <CameraSystem
        progressRef={progressRef}
        isFreeRoam={isFreeRoam}
        descentDistanceRef={descentDistanceRef}
        velocityRef={velocityRef}
        phaseInfoRef={phaseInfoRef}
      />

      {/* Phase-gated lighting rigs — replaces static ambientLight + directionalLight */}
      <EnvironmentController
        phaseInfoRef={phaseInfoRef}
        descentDistanceRef={descentDistanceRef}
      />

      {/* All visual systems — they read phaseInfoRef to control their own visibility */}
      <GlobeSystem phaseInfoRef={phaseInfoRef} />
      <SkySystem phaseInfoRef={phaseInfoRef} />
      <CloudSystem
        phaseInfoRef={phaseInfoRef}
        velocityRef={velocityRef}
        descentDistanceRef={descentDistanceRef}
      />
      <OceanSystem
        isFreeRoam={isFreeRoam}
        phaseInfoRef={phaseInfoRef}
        velocityRef={velocityRef}
        descentDistanceRef={descentDistanceRef}
      />
      <React.Suspense fallback={null}>
        <SunnySystem phaseInfoRef={phaseInfoRef} />
        <ReflectionTextSystem phaseInfoRef={phaseInfoRef} />
      </React.Suspense>

      {/* Post-processing — bloom, exposure, CA, vignette */}
      <PostProcessingController
        phaseInfoRef={phaseInfoRef}
        velocityRef={velocityRef}
      />
    </>
  );
}
