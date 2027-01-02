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
import { SkypieaStormSystem } from "./systems/SkypieaStormSystem";
import { EnvironmentController } from "./systems/EnvironmentController";
import { ReflectionTextSystem } from "./systems/ReflectionTextSystem";
import { JourneyOrchestrator } from "./systems/JourneyOrchestrator";
import { QualityBudget } from "./systems/GraphicsQuality";
import { WorldPhase, PhaseInfo, computeWorldPhase } from "./systems/WorldPhase";
import { journeyManager, JourneyPhase } from "./systems/JourneyManager";
import { recordPerfError } from "@/components/debug/PerfOverlay";
import { PerfSampler } from "@/components/debug/PerfSampler";

class SystemErrorBoundary extends React.Component<
  { name: string; children: React.ReactNode; onError?: () => void },
  { hasError: boolean }
> {
  constructor(props: { name: string; children: React.ReactNode; onError?: () => void }) {
    super(props);
    this.state = { hasError: false };
  }
  static getDerivedStateFromError() {
    return { hasError: true };
  }
  componentDidCatch(err: Error) {
    recordPerfError();
    console.warn(`[3D:${this.props.name}] isolated failure`, err?.message || err);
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
  const [sceneryEnabled, setSceneryEnabled] = useState(false);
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
    // Keep the full fly-through intact. On a skip the menu gets the
    // first paint before Foosha and its flock start sharing bandwidth.
    if (!sceneryEnabled && (journeyManager.phase !== JourneyPhase.MAIN_MENU || journeyManager.menuPresented) &&
        (journeyManager.phase !== JourneyPhase.LOADING_DESCENT ||
         (!journeyManager.introSkipped && progressRef.current > .08))) {
      setSceneryEnabled(true);
    }
    const info = computeWorldPhase(progressRef.current, isFreeRoam);
    const prevPhase = phaseInfoRef.current.phase;
    phaseInfoRef.current = info;

    if (info.phase !== prevPhase && onPhaseChange) {
      onPhaseChange(info.phase, info.phaseProgress);
    }
  });

  return (
    <>
      <PerfSampler />

      <SystemErrorBoundary name="orchestrator">
        <JourneyOrchestrator
          progressRef={progressRef}
          sailingProgressRef={sailingProgressRef}
          reducedMotion={reducedMotion}
          onEnableTier2={handleEnableTier2}
          onMistExitComplete={onMistExitComplete}
        />
      </SystemErrorBoundary>

      <SystemErrorBoundary name="camera">
        <CameraSystem
          progressRef={progressRef}
          sailingProgressRef={sailingProgressRef}
          isFreeRoam={isFreeRoam}
          descentDistanceRef={descentDistanceRef}
          velocityRef={velocityRef}
          phaseInfoRef={phaseInfoRef}
          reducedMotion={reducedMotion}
        />
      </SystemErrorBoundary>

      <SystemErrorBoundary name="environment">
        <EnvironmentController
          phaseInfoRef={phaseInfoRef}
          castShadows={qualityBudget.shadows}
          shadowMapSize={1024}
          enableEnvMap={qualityBudget.envMap}
        />
      </SystemErrorBoundary>

      {/* Tier 1: Space Globe, Stars, DaySky & Descent Clouds (each isolated in error boundary) */}
      <SystemErrorBoundary name="globe" onError={() => journeyManager.setEarthReady(true, true)}>
        <GlobeSystem
          reducedMotion={reducedMotion}
          phaseInfoRef={phaseInfoRef}
          segments={qualityBudget.globeSegments}
          anisotropy={qualityBudget.anisotropy}
        />
      </SystemErrorBoundary>
      <SystemErrorBoundary name="sky">
        <SkySystem
          still={reducedMotion}
          rays={qualityBudget.godRays && !reducedMotion}
          phaseInfoRef={phaseInfoRef}
          starsCount={qualityBudget.starsCount}
        />
      </SystemErrorBoundary>
      <SystemErrorBoundary name="clouds">
        <CloudSystem
          reducedMotion={reducedMotion}
          phaseInfoRef={phaseInfoRef}
          sailingProgressRef={sailingProgressRef}
          velocityRef={velocityRef}
          maxSegments={qualityBudget.cloudSegments}
          oceanCloudDensity={qualityBudget.oceanCloudDensity}
        />
      </SystemErrorBoundary>

      {/* Tier 2: Progressive Hero Ocean, Sunny & Reflected Title */}
      {tier2Enabled && (
        <>
          {sceneryEnabled && <SystemErrorBoundary name="islands" onError={() => journeyManager.setFooshaReady(true, true)}>
            <IslandSystem phase={phaseInfoRef} quality={qualityBudget} still={reducedMotion} />
          </SystemErrorBoundary>}
          <SystemErrorBoundary name="ocean" onError={() => journeyManager.setOceanReady(true)}>
            <OceanSystem
              isFreeRoam={isFreeRoam}
              phaseInfoRef={phaseInfoRef}
              velocityRef={velocityRef}
              waterResolution={qualityBudget.waterResolution}
              anisotropy={qualityBudget.anisotropy}
              reducedMotion={reducedMotion}
              tier={qualityBudget.tier}
              mirrorEveryNFrames={qualityBudget.mirrorEveryNFrames}
            />
          </SystemErrorBoundary>
          <SystemErrorBoundary name="sunny" onError={() => journeyManager.setSunnyReady(true, true)}>
            <React.Suspense fallback={null}>
              <SunnySystem
                phaseInfoRef={phaseInfoRef}
                sailingProgressRef={sailingProgressRef}
                reducedMotion={reducedMotion}
                anisotropy={qualityBudget.anisotropy}
                enableShadows={qualityBudget.shadows}
                enableParticles={qualityBudget.particles}
              />
            </React.Suspense>
          </SystemErrorBoundary>
          <SystemErrorBoundary name="skypiea-storm">
            <SkypieaStormSystem reducedMotion={reducedMotion} />
          </SystemErrorBoundary>
          <SystemErrorBoundary name="reflection-title" onError={() => journeyManager.setTitleReady(true)}>
            <React.Suspense fallback={null}>
              <ReflectionTextSystem
                phaseInfoRef={phaseInfoRef}
                sailingProgressRef={sailingProgressRef}
                anisotropy={qualityBudget.anisotropy}
                tier={qualityBudget.tier}
              />
            </React.Suspense>
          </SystemErrorBoundary>
        </>
      )}
    </>
  );
}
