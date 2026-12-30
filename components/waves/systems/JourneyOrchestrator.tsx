"use client";

import { useEffect, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import { useGLTF, useTexture } from "@react-three/drei";
import {
  journeyManager,
  JourneyPhase,
  useJourneyReadiness,
  useOrientationPaused,
} from "./JourneyManager";
import { graphicsQuality } from "./GraphicsQuality";
import { SUNNY_GLB_PATH } from "./SunnySystem";
import { FOOSHA_GLB_PATH, FOOSHA_LITE_GLB_PATH, preloadPortGltf, resolvePortUrl } from "./IslandSystem";
import { TITLE_REFLECTION_PATH } from "./ReflectionTextSystem";
import { audioManager } from "@/lib/audio/AudioManager";

const DEPARTURE_PROGRESS = 0.016;
const MIST_END_PROGRESS = 0.032;

export function JourneyOrchestrator({
  progressRef,
  sailingProgressRef,
  reducedMotion = false,
  onEnableTier2,
  onMistExitComplete,
}: {
  progressRef: React.MutableRefObject<number>;
  sailingProgressRef: React.MutableRefObject<number>;
  reducedMotion?: boolean;
  onEnableTier2: () => void;
  onMistExitComplete?: (progress: number) => void;
}) {
  const { gl, scene, camera } = useThree();
  const readiness = useJourneyReadiness();
  const orientationPaused = useOrientationPaused();

  const timeInPhase = useRef(0);
  const lastTrackedPhase = useRef<JourneyPhase>(journeyManager.phase);
  const mistBaseProgress = useRef(DEPARTURE_PROGRESS);
  const tier2Triggered = useRef(false);
  const shaderWarmupStarted = useRef(false);
  const holdingTimeoutStartedAt = useRef<number | null>(null);
  const isTabVisible = useRef(true);
  const departureSfxPlayed = useRef(false);
  const mistSfxPlayed = useRef(false);

  useEffect(() => {
    const onVisChange = () => {
      isTabVisible.current = !document.hidden;
    };
    document.addEventListener("visibilitychange", onVisChange);
    return () => document.removeEventListener("visibilitychange", onVisChange);
  }, []);

  // Tier 2 progressive loading behind the loading screen:
  // Load Sunny, home (Foosha) AND the first port (Water 7) using the locked assetTier.
  useEffect(() => {
    if (!readiness.earthReady || tier2Triggered.current) return;
    tier2Triggered.current = true;
    onEnableTier2();

    const useLite = graphicsQuality.assetTier === "lite";
    graphicsQuality.beginBusy("load:hero-bundle");
    try {
      useGLTF.preload(SUNNY_GLB_PATH, "/draco/");
    } catch {
      // Suspense handles load
    }
    try {
      preloadPortGltf(useLite ? FOOSHA_LITE_GLB_PATH : FOOSHA_GLB_PATH);
    } catch {
      // Handled by fallback timeout
    }
    try {
      // First port (Water 7) loaded behind the loading screen via single shared cache
      preloadPortGltf(resolvePortUrl("water7_cinematic", graphicsQuality.assetTier));
    } catch {
      // Handled by fallback timeout
    }
    try {
      if (!useLite) {
        useTexture.preload(TITLE_REFLECTION_PATH);
      } else {
        journeyManager.setTitleReady(true);
      }
    } catch {
      // Suspense handles load
    }
  }, [readiness.earthReady, onEnableTier2]);

  // Safety timeout: never trap visitor if an optional Tier-2 asset stalls (pauses while portrait-gated)
  useEffect(() => {
    if (!readiness.earthReady || orientationPaused) return;
    const timer = setTimeout(() => {
      if (!journeyManager.sunnyReady) journeyManager.setSunnyReady(true, true);
      if (!journeyManager.fooshaReady) journeyManager.setFooshaReady(true, true);
      if (!journeyManager.water7Ready) journeyManager.setWater7Ready(true);
      if (!journeyManager.oceanReady) journeyManager.setOceanReady(true);
      if (!journeyManager.titleReady) journeyManager.setTitleReady(true);
      if (!journeyManager.shadersReady) journeyManager.setShadersReady(true);
      graphicsQuality.endBusy("load:hero-bundle");
    }, 15000);
    return () => clearTimeout(timer);
  }, [readiness.earthReady, orientationPaused]);

  // Async shader warmup once Tier-2 hero objects mount
  useEffect(() => {
    if (
      !readiness.earthReady ||
      !readiness.sunnyReady ||
      !readiness.fooshaReady ||
      !readiness.water7Ready ||
      !readiness.oceanReady ||
      !readiness.titleReady ||
      shaderWarmupStarted.current
    ) {
      return;
    }
    shaderWarmupStarted.current = true;
    graphicsQuality.beginBusy("compile:hero");

    let cancelled = false;
    const finish = () => {
      if (!cancelled) {
        journeyManager.setShadersReady(true);
        graphicsQuality.endBusy("compile:hero");
        graphicsQuality.endBusy("load:hero-bundle");
      }
    };
    const safetyTimer = setTimeout(finish, 2600);

    const anyGl = gl as unknown as {
      compileAsync?: (s: typeof scene, c: typeof camera) => Promise<void>;
    };

    if (typeof anyGl.compileAsync === "function") {
      anyGl
        .compileAsync(scene, camera)
        .then(finish)
        .catch(finish)
        .finally(() => clearTimeout(safetyTimer));
    } else {
      gl.compile(scene, camera);
      clearTimeout(safetyTimer);
      finish();
    }

    return () => {
      cancelled = true;
      clearTimeout(safetyTimer);
    };
  }, [
    readiness.earthReady,
    readiness.sunnyReady,
    readiness.fooshaReady,
    readiness.water7Ready,
    readiness.oceanReady,
    readiness.titleReady,
    gl,
    scene,
    camera,
  ]);

  // Handle Skip Intro once hero assets ready
  useEffect(() => {
    if (!readiness.heroAssetsReady) return;
    if (
      journeyManager.introSkipped &&
      (journeyManager.phase === JourneyPhase.LOADING_DESCENT ||
        journeyManager.phase === JourneyPhase.HOLDING_PATTERN ||
        journeyManager.phase === JourneyPhase.BREAKTHROUGH ||
        journeyManager.phase === JourneyPhase.ASSEMBLY)
    ) {
      progressRef.current = 1.0;
      journeyManager.setPhase(JourneyPhase.MAIN_MENU);
    }
  }, [readiness.heroAssetsReady, progressRef]);

  useFrame((_, rawDelta) => {
    if (!isTabVisible.current || journeyManager.orientationPaused) return;
    const delta = Math.min(rawDelta, 0.08);
    const phase = journeyManager.phase;

    // Reset phase timer cleanly on any external transition
    if (phase !== lastTrackedPhase.current) {
      lastTrackedPhase.current = phase;
      timeInPhase.current = 0;

      if (phase === JourneyPhase.DEPARTURE) {
        departureSfxPlayed.current = false;
        audioManager.setSceneMode("departure");
      } else if (phase === JourneyPhase.ENTERING_MIST) {
        mistSfxPlayed.current = false;
        mistBaseProgress.current = sailingProgressRef.current;
        audioManager.setSceneMode("mist", 0);
      } else if (phase === JourneyPhase.PROLOGUE) {
        journeyManager.setMistIntensity(1);
        audioManager.setSceneMode("prologue");
      } else if (phase === JourneyPhase.LEAVING_MIST) {
        audioManager.setSceneMode("exploring");
      } else if (phase === JourneyPhase.MAIN_MENU) {
        audioManager.setSceneMode("main-menu");
      } else if (phase === JourneyPhase.EXPLORING) {
        audioManager.setSceneMode("exploring");
      } else if (phase === JourneyPhase.DESTINATION_ENCOUNTER) {
        audioManager.setSceneMode("encounter");
      }
    }

    const isSteadyState =
      phase === JourneyPhase.MAIN_MENU || phase === JourneyPhase.EXPLORING;
    graphicsQuality.recordSteadyFrame(rawDelta * 1000, isSteadyState);

    switch (phase) {
      case JourneyPhase.LOADING_DESCENT: {
        if (!journeyManager.earthReady) {
          progressRef.current = 0;
          timeInPhase.current = 0;
          break;
        }

        const returningFast =
          (journeyManager.hasSeenIntroThisSession() ||
            reducedMotion ||
            graphicsQuality.resolvedTier === "lite") &&
          journeyManager.heroAssetsReady;
        if (returningFast) {
          progressRef.current = 1.0;
          journeyManager.setPhase(JourneyPhase.MAIN_MENU);
          break;
        }

        timeInPhase.current += delta;

        const HOLD_DURATION = 0.28;
        if (timeInPhase.current < HOLD_DURATION) {
          progressRef.current = 0;
          break;
        }

        const duration = 2.9;
        const t = Math.min((timeInPhase.current - HOLD_DURATION) / duration, 1.0);
        const eased = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
        progressRef.current = eased * 0.35;

        if (t >= 1.0) {
          if (journeyManager.heroAssetsReady) {
            journeyManager.setPhase(JourneyPhase.BREAKTHROUGH);
          } else {
            holdingTimeoutStartedAt.current = performance.now();
            journeyManager.setPhase(JourneyPhase.HOLDING_PATTERN);
          }
        }
        break;
      }

      case JourneyPhase.HOLDING_PATTERN: {
        timeInPhase.current += delta;
        const elapsedWait = holdingTimeoutStartedAt.current
          ? performance.now() - holdingTimeoutStartedAt.current
          : 0;
        if (journeyManager.heroAssetsReady || elapsedWait > 6000) {
          journeyManager.setPhase(JourneyPhase.BREAKTHROUGH);
        }
        break;
      }

      case JourneyPhase.BREAKTHROUGH: {
        timeInPhase.current += delta;
        const duration = 1.65;
        const t = Math.min(timeInPhase.current / duration, 1.0);
        const eased = 1 - Math.pow(1 - t, 2);
        progressRef.current = 0.35 + eased * 0.65;

        if (t >= 1.0) {
          journeyManager.setPhase(JourneyPhase.ASSEMBLY);
        }
        break;
      }

      case JourneyPhase.ASSEMBLY: {
        timeInPhase.current += delta;
        progressRef.current = 1.0;
        if (timeInPhase.current > 1.2) {
          journeyManager.setPhase(JourneyPhase.MAIN_MENU);
        }
        break;
      }

      case JourneyPhase.MAIN_MENU: {
        progressRef.current = 1.0;
        sailingProgressRef.current = 0;
        journeyManager.setMistIntensity(0);
        break;
      }

      // Stage A-C: Menu dissolves (0-0.65s), Sunny accelerates visibly forward (0.35-2.0s)
      case JourneyPhase.DEPARTURE: {
        progressRef.current = 1.0;
        timeInPhase.current += delta;

        const duration = reducedMotion ? 0.45 : 2.0;
        const t = Math.min(timeInPhase.current / duration, 1.0);

        // Start hull/sail sound as ship pulls forward
        const moveStart = reducedMotion ? 0.1 : 0.18;
        if (t >= moveStart && !departureSfxPlayed.current) {
          departureSfxPlayed.current = true;
          audioManager.playSfx("departure");
          audioManager.playSfx("sail");
        }

        const moveT = Math.max(0, (t - moveStart) / (1 - moveStart));
        // Ease-in quadratic/cubic blend so Sunny accelerates naturally from harbor rest
        const eased = moveT * moveT * (1.8 - 0.8 * moveT);
        sailingProgressRef.current = eased * DEPARTURE_PROGRESS;

        if (t >= 1.0) {
          sailingProgressRef.current = DEPARTURE_PROGRESS;
          journeyManager.setPhase(JourneyPhase.ENTERING_MIST);
        }
        break;
      }

      // Stage D: Atmospheric mist envelopes Sunny while continuing forward glide (1.6s)
      case JourneyPhase.ENTERING_MIST: {
        progressRef.current = 1.0;
        timeInPhase.current += delta;

        const duration = reducedMotion ? 0.55 : 1.6;
        const t = Math.min(timeInPhase.current / duration, 1.0);

        if (!mistSfxPlayed.current && t > 0.12) {
          mistSfxPlayed.current = true;
          audioManager.playSfx("mist");
        }

        const targetEnd =
          mistBaseProgress.current < MIST_END_PROGRESS
            ? MIST_END_PROGRESS
            : mistBaseProgress.current + 0.008;
        const easedMove = 1 - Math.pow(1 - t, 1.6);
        sailingProgressRef.current =
          mistBaseProgress.current +
          (targetEnd - mistBaseProgress.current) * easedMove;

        const mistCurve = t * t * (3 - 2 * t);
        journeyManager.setMistIntensity(mistCurve);
        audioManager.setSceneMode("mist", mistCurve);

        if (t >= 1.0) {
          sailingProgressRef.current = targetEnd;
          journeyManager.setMistIntensity(1);
          journeyManager.setPhase(JourneyPhase.PROLOGUE);
        }
        break;
      }

      case JourneyPhase.PROLOGUE: {
        progressRef.current = 1.0;
        journeyManager.setMistIntensity(1);
        break;
      }

      // Cinematic exit from Prologue: mist clears, ship revealed at exact departure position
      case JourneyPhase.LEAVING_MIST: {
        progressRef.current = 1.0;
        timeInPhase.current += delta;

        const duration = reducedMotion ? 0.45 : 1.4;
        const t = Math.min(timeInPhase.current / duration, 1.0);
        const easedClear = 1 - t * t * (3 - 2 * t);

        journeyManager.setMistIntensity(easedClear);

        if (t >= 1.0) {
          const finalPos = sailingProgressRef.current;
          journeyManager.completeMistExit(finalPos);
          onMistExitComplete?.(finalPos);
        }
        break;
      }

      case JourneyPhase.EXPLORING:
      case JourneyPhase.DESTINATION_ENCOUNTER:
      case JourneyPhase.PAUSED:
      case JourneyPhase.FREE_ROAM: {
        progressRef.current = 1.0;
        break;
      }
    }
  });

  return null;
}
