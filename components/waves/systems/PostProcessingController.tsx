"use client";

import React, { useRef, MutableRefObject, useMemo } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { PhaseInfo, WorldPhase } from "./WorldPhase";

// ─── POST-PROCESSING CONTROLLER ─────────────────────────────────────────────
// Dynamically adjusts bloom, exposure, chromatic aberration, and vignette
// based on WorldPhase and camera velocity.
//
// Uses @react-three/postprocessing with the EffectComposer pipeline.
// Falls back to null on low-end devices (WebGL1 or low DPR).

// Lazy imports to avoid SSR issues and allow tree-shaking if not supported
let EffectComposer: any = null;
let Bloom: any = null;
let Vignette: any = null;
let ChromaticAberration: any = null;
let ToneMapping: any = null;

try {
  const pp = require("@react-three/postprocessing");
  EffectComposer = pp.EffectComposer;
  Bloom = pp.Bloom;
  Vignette = pp.Vignette;
  ChromaticAberration = pp.ChromaticAberration;
  ToneMapping = pp.ToneMapping;
} catch (e) {
  // postprocessing not available — component will return null
}

// Phase-keyed effect presets
interface EffectPreset {
  bloomIntensity: number;
  bloomThreshold: number;
  vignetteIntensity: number;
  chromaticAberrationBase: number; // multiplied by velocity
}

const PRESETS: Record<string, EffectPreset> = {
  [WorldPhase.SPACE]: {
    bloomIntensity: 0.3,
    bloomThreshold: 0.8,
    vignetteIntensity: 0.4,
    chromaticAberrationBase: 0,
  },
  [WorldPhase.HIGH_ATMOSPHERE]: {
    bloomIntensity: 0.5,
    bloomThreshold: 0.7,
    vignetteIntensity: 0.3,
    chromaticAberrationBase: 0.001,
  },
  [WorldPhase.WHITEOUT]: {
    bloomIntensity: 1.2,
    bloomThreshold: 0.4,
    vignetteIntensity: 0.1,
    chromaticAberrationBase: 0.003,
  },
  [WorldPhase.BREAKTHROUGH]: {
    bloomIntensity: 0.6,
    bloomThreshold: 0.6,
    vignetteIntensity: 0.2,
    chromaticAberrationBase: 0.001,
  },
  [WorldPhase.OCEAN]: {
    bloomIntensity: 0.2,
    bloomThreshold: 0.85,
    vignetteIntensity: 0.35,
    chromaticAberrationBase: 0,
  },
  [WorldPhase.FREE_ROAM]: {
    bloomIntensity: 0.2,
    bloomThreshold: 0.85,
    vignetteIntensity: 0.3,
    chromaticAberrationBase: 0,
  },
};

import type { ResolvedQualityTier } from "./GraphicsQuality";

export function PostProcessingController({
  phaseInfoRef,
  velocityRef,
  tier = "high",
}: {
  phaseInfoRef: MutableRefObject<PhaseInfo>;
  velocityRef: MutableRefObject<number>;
  tier?: ResolvedQualityTier;
}) {
  const gl = useThree((s) => s.gl);

  // Performance guard: disable Bloom, Vignette, and ChromaticAberration below medium tier
  const isCapable = useMemo(() => {
    if (!EffectComposer) return false;
    if (tier === "lite" || tier === "low") return false;
    const dpr = gl.getPixelRatio();
    return dpr >= 0.85;
  }, [gl, tier]);

  // Smooth interpolation state
  const currentBloom = useRef(0.3);
  const currentBloomThreshold = useRef(0.8);
  const currentVignette = useRef(0.4);
  const currentCA = useRef(0);

  // Refs for imperative effect updates (zero setState / remounts per frame)
  const bloomRef = useRef<any>(null);
  const vignetteRef = useRef<any>(null);
  const caRef = useRef<any>(null);
  const caOffset = useMemo(() => new THREE.Vector2(0, 0), []);

  useFrame(() => {
    if (!isCapable) return;
    const { phase } = phaseInfoRef.current;
    const speed = Math.abs(velocityRef.current);
    const preset = PRESETS[phase] || PRESETS[WorldPhase.SPACE];

    currentBloom.current = THREE.MathUtils.lerp(currentBloom.current, preset.bloomIntensity, 0.04);
    currentBloomThreshold.current = THREE.MathUtils.lerp(currentBloomThreshold.current, preset.bloomThreshold, 0.04);
    currentVignette.current = THREE.MathUtils.lerp(currentVignette.current, preset.vignetteIntensity, 0.04);

    const targetCA = preset.chromaticAberrationBase * Math.min(speed * 10, 5);
    currentCA.current = THREE.MathUtils.lerp(currentCA.current, targetCA, 0.06);
    caOffset.set(currentCA.current, currentCA.current);
    if (bloomRef.current) {
      bloomRef.current.intensity = currentBloom.current;
    }
    if (vignetteRef.current) {
      vignetteRef.current.darkness = currentVignette.current;
    }
  });

  if (!isCapable) return null;

  return (
    <EffectComposer multisampling={0}>
      <Bloom
        ref={bloomRef}
        intensity={0.25}
        luminanceThreshold={0.85}
        luminanceSmoothing={0.9}
        mipmapBlur
      />
      <Vignette
        ref={vignetteRef}
        offset={0.3}
        darkness={0.32}
      />
      <ChromaticAberration
        ref={caRef}
        offset={caOffset}
        radialModulation
        modulationOffset={0.5}
      />
    </EffectComposer>
  );
}
