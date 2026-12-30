"use client";

import React, { useMemo, useCallback, useEffect, useRef } from "react";
import { Canvas, RootState, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { WorldController } from "./WorldController";
import { WorldPhase } from "./systems/WorldPhase";
import { SCALE_MODE } from "./systems/WorldTrajectory";
import { useGraphicsQuality, graphicsQuality } from "./systems/GraphicsQuality";
import { journeyManager, useOrientationPaused } from "./systems/JourneyManager";
import { recordContextLost } from "@/components/debug/PerfOverlay";

interface UnifiedWorldProps {
  progressRef: React.MutableRefObject<number>;
  sailingProgressRef: React.MutableRefObject<number>;
  isFreeRoam: boolean;
  pausedByPanel?: boolean;
  onPhaseChange?: (phase: WorldPhase, progress: number) => void;
  onMistExitComplete?: (progress: number) => void;
}

class CanvasErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { hasError: boolean }
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false };
  }
  static getDerivedStateFromError() {
    return { hasError: true };
  }
  componentDidCatch(err: Error) {
    journeyManager.setWebglError(err.message || "WebGL initialization failed");
  }
  render() {
    if (this.state.hasError) return null;
    return this.props.children;
  }
}

function CanvasOrientationSync({ paused }: { paused: boolean }) {
  const { invalidate, size } = useThree();
  const prevPausedRef = useRef(paused);

  useEffect(() => {
    if (prevPausedRef.current && !paused) {
      invalidate();
    }
    prevPausedRef.current = paused;
  }, [paused, invalidate]);

  useEffect(() => {
    if (!paused) {
      invalidate();
    }
  }, [size.width, size.height, paused, invalidate]);

  return null;
}

function FrameCapDriver({ fpsCap, active }: { fpsCap: number; active: boolean }) {
  const { invalidate } = useThree();
  useEffect(() => {
    if (!active || fpsCap <= 0) return;
    const ms = Math.max(16, Math.round(1000 / fpsCap));
    let timer: number | null = null;
    const tick = () => {
      invalidate();
      timer = window.setTimeout(tick, ms);
    };
    tick();
    return () => {
      if (timer !== null) window.clearTimeout(timer);
    };
  }, [fpsCap, active, invalidate]);
  return null;
}

export default React.memo(function UnifiedWorld({
  progressRef,
  sailingProgressRef,
  isFreeRoam,
  pausedByPanel = false,
  onPhaseChange,
  onMistExitComplete,
}: UnifiedWorldProps) {
  const { budget, assetBudget, effectiveReducedMotion } = useGraphicsQuality();
  const orientationPaused = useOrientationPaused();
  const [tabHidden, setTabHidden] = React.useState(false);

  useEffect(() => {
    const onVis = () => setTabHidden(document.hidden);
    onVis();
    document.addEventListener("visibilitychange", onVis);
    return () => document.removeEventListener("visibilitychange", onVis);
  }, []);

  const renderPaused = orientationPaused || tabHidden || pausedByPanel;
  // Lock renderer antialias & lite frame-cap architecture to initial assetTier (never recreate WebGL context)
  const isLiteAssets = assetBudget.tier === "lite";

  const cameraConfig = useMemo(
    () => ({
      position: [0, 15, 120] as [number, number, number],
      fov: 25,
      far: SCALE_MODE === "LORE" ? 100000 : 45000,
    }),
    []
  );

  const glConfig = useMemo(
    () => ({
      antialias: assetBudget.antialias,
      powerPreference: "high-performance" as const,
      alpha: false,
      toneMapping: THREE.ACESFilmicToneMapping,
      toneMappingExposure: 0.88,
    }),
    [assetBudget.antialias]
  );

  const handleCreated = useCallback((state: RootState) => {
    state.gl.outputColorSpace = THREE.SRGBColorSpace;
    state.gl.shadowMap.enabled = assetBudget.shadows;
    state.gl.shadowMap.type = THREE.PCFSoftShadowMap;
    graphicsQuality.setRendererCaps(state.gl.getContext());
    const canvas = state.gl.domElement;
    canvas.addEventListener(
      "webglcontextlost",
      (e) => {
        e.preventDefault();
        recordContextLost();
        journeyManager.setWebglError("WebGL graphics context was lost.");
      },
      false
    );
    canvas.addEventListener(
      "webglcontextrestored",
      () => {
        journeyManager.setWebglError(null);
      },
      false
    );
  }, [assetBudget.shadows]);

  return (
    <div
      className="fixed inset-0 bg-black touch-none"
      style={{ zIndex: 15, width: "100%", height: "100dvh" }}
    >
      <CanvasErrorBoundary>
        <Canvas
          camera={cameraConfig}
          gl={glConfig}
          shadows={assetBudget.shadows}
          dpr={budget.dpr}
          frameloop={renderPaused ? "never" : isLiteAssets ? "demand" : "always"}
          resize={{ debounce: 90 }}
          onCreated={handleCreated}
        >
          <CanvasOrientationSync paused={renderPaused} />
          <FrameCapDriver fpsCap={assetBudget.fpsCap} active={!renderPaused && isLiteAssets} />
          <WorldController
            progressRef={progressRef}
            sailingProgressRef={sailingProgressRef}
            isFreeRoam={isFreeRoam}
            qualityBudget={budget}
            reducedMotion={effectiveReducedMotion}
            onPhaseChange={onPhaseChange}
            onMistExitComplete={onMistExitComplete}
          />
        </Canvas>
      </CanvasErrorBoundary>
      {/* Subtle zero-cost photographic edge vignette (keeps center hero & UI crisp) */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            "radial-gradient(ellipse 82% 76% at 50% 48%, rgba(0,0,0,0) 54%, rgba(4,10,18,0.34) 100%)",
        }}
      />
    </div>
  );
});
