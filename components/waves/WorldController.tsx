"use client";

import React, { useRef, useState, useCallback, MutableRefObject } from "react";
import { useFrame } from "@react-three/fiber";
import { CameraSystem } from "./systems/CameraSystem";
import { IslandSystem } from "./systems/IslandSystem";
import { SkySystem } from "./systems/SkySystem";
import { GlobeSystem } from "./systems/GlobeSystem";
import { CloudSystem } from "./systems/CloudSystem";
import { OceanSystem } from "./systems/OceanSystem";
import { SunnySystem } from "./systems/SunnySystem";
import { EnvironmentController } from "./systems/EnvironmentController";
import { ReflectionTextSystem } from "./systems/ReflectionTextSystem";
import { JourneyOrchestrator } from "./systems/JourneyOrchestrator";
import { QualityBudget } from "./systems/GraphicsQuality";
import { WorldPhase, PhaseInfo, computeWorldPhase } from "./systems/WorldPhase";
import { journeyManager } from "./systems/JourneyManager";

class Tier2ErrorBoundary extends React.Component<
  { children: React.ReactNode; onError?: () => void },
  { hasError: boolean }
> {
  constructor(props: { children: React.ReactNode; onError?: () => void }) {
    super(props);
    this.state = { hasError: false };
  }
  static getDerivedStateFromError() {
    return { hasError: true };
  }
  componentDidCatch() {
    this.props.onError?.();
  }
  render() {
    if (this.state.hasError) return null;
    return this.props.children;
  }
}

export function WorldController({
  progressRef,
  sailingProgressRef,
  isFreeRoam,
  qualityBudget,
  reducedMotion,
  onPhaseChange,
  onMistExitComplete,
}: {
  progressRef: MutableRefObject<number>;
  sailingProgressRef: MutableRefObject<number>;
  isFreeRoam: boolean;
  qualityBudget: QualityBudget;
  reducedMotion: boolean;
  onPhaseChange?: (phase: WorldPhase, progress: number) => void;
  onMistExitComplete?: (progress: number) => void;
}) {
  const [tier2Enabled, setTier2Enabled] = useState(false);
  const descentDistanceRef = useRef(120);
  const velocityRef = useRef(0);
  const phaseInfoRef = useRef<PhaseInfo>({
    phase: WorldPhase.SPACE,
    phaseProgress: 0,
    phaseStartProgress: 0,
    phaseEndProgress: 0.15,
  });

  const handleEnableTier2 = useCallback(() => {
    setTier2Enabled(true);
  }, []);

  useFrame(() => {
    const info = computeWorldPhase(progressRef.current, isFreeRoam);
    const prevPhase = phaseInfoRef.current.phase;
    phaseInfoRef.current = info;

    if (info.phase !== prevPhase && onPhaseChange) {
      onPhaseChange(info.phase, info.phaseProgress);
    }
  });

  return (
    <>
      <JourneyOrchestrator
        progressRef={progressRef}
        sailingProgressRef={sailingProgressRef}
        reducedMotion={reducedMotion}
        onEnableTier2={handleEnableTier2}
        onMistExitComplete={onMistExitComplete}
      />

      <CameraSystem
        progressRef={progressRef}
        sailingProgressRef={sailingProgressRef}
        isFreeRoam={isFreeRoam}
        descentDistanceRef={descentDistanceRef}
        velocityRef={velocityRef}
        phaseInfoRef={phaseInfoRef}
        reducedMotion={reducedMotion}
      />

      <EnvironmentController
        phaseInfoRef={phaseInfoRef}
        castShadows={qualityBudget.tier !== "low"}
        shadowMapSize={qualityBudget.tier === "high" ? 2048 : 1024}
      />

      {/* Tier 1: Space Globe, Stars, DaySky & Descent Clouds */}
      <GlobeSystem reducedMotion={reducedMotion}
        phaseInfoRef={phaseInfoRef}
        segments={qualityBudget.globeSegments}
        anisotropy={qualityBudget.anisotropy}
      />
      <SkySystem still={reducedMotion} rays={qualityBudget.tier==="high" && !reducedMotion} phaseInfoRef={phaseInfoRef} starsCount={qualityBudget.starsCount} />
      <CloudSystem reducedMotion={reducedMotion}
        phaseInfoRef={phaseInfoRef}
        sailingProgressRef={sailingProgressRef}
        velocityRef={velocityRef}
        maxSegments={qualityBudget.cloudSegments}
        oceanCloudDensity={qualityBudget.oceanCloudDensity}
      />

      {/* Tier 2: Progressive Hero Ocean, Sunny & Reflected Title */}
      {tier2Enabled && (
        <Tier2ErrorBoundary
          onError={() => {
            journeyManager.setSunnyReady(true, true);
            journeyManager.setFooshaReady(true, true);
            journeyManager.setTitleReady(true);
            journeyManager.setOceanReady(true);
          }}
        >
          <IslandSystem phase={phaseInfoRef} quality={qualityBudget} still={reducedMotion} />
          <OceanSystem
            isFreeRoam={isFreeRoam}
            phaseInfoRef={phaseInfoRef}
            velocityRef={velocityRef}
            waterResolution={qualityBudget.waterResolution}
            anisotropy={qualityBudget.anisotropy}
            reducedMotion={reducedMotion}
          />
          <React.Suspense fallback={null}>
            <SunnySystem
              phaseInfoRef={phaseInfoRef}
              sailingProgressRef={sailingProgressRef}
              reducedMotion={reducedMotion}
              anisotropy={qualityBudget.anisotropy}
            />
            <ReflectionTextSystem
              phaseInfoRef={phaseInfoRef}
              sailingProgressRef={sailingProgressRef}
              anisotropy={qualityBudget.anisotropy}
            />
          </React.Suspense>
        </Tier2ErrorBoundary>
      )}
    </>
  );
}
