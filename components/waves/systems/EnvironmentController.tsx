"use client";

import React, { useRef, MutableRefObject } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { PhaseInfo, WorldPhase, isPhaseAtLeast } from "./WorldPhase";

// ─── LIGHTING PRESETS ────────────────────────────────────────────────────────
// Each rig defines a complete lighting setup for its world phase.
// Transitions happen inside the WHITEOUT (invisible to the user).

interface LightingPreset {
  ambientIntensity: number;
  ambientColor: THREE.Color;
  dirIntensity: number;
  dirColor: THREE.Color;
  dirPosition: THREE.Vector3;
  hemiIntensity: number;
  hemiSkyColor: THREE.Color;
  hemiGroundColor: THREE.Color;
}

const SPACE_RIG: LightingPreset = {
  ambientIntensity: 0.05,
  ambientColor: new THREE.Color("#0a0a2a"),
  dirIntensity: 2.2,
  dirColor: new THREE.Color("#ffffff"),
  dirPosition: new THREE.Vector3(20, 15, 10),
  hemiIntensity: 0,
  hemiSkyColor: new THREE.Color("#000000"),
  hemiGroundColor: new THREE.Color("#000000"),
};

const CLOUD_RIG: LightingPreset = {
  ambientIntensity: 0.6,
  ambientColor: new THREE.Color("#e8e0d0"),
  dirIntensity: 0.8,
  dirColor: new THREE.Color("#fff4e0"),
  dirPosition: new THREE.Vector3(10, 20, 5),
  hemiIntensity: 0.3,
  hemiSkyColor: new THREE.Color("#c8daf0"),
  hemiGroundColor: new THREE.Color("#8090a0"),
};

const OCEAN_RIG: LightingPreset = {
  ambientIntensity: 1.15,
  ambientColor: new THREE.Color("#d6ecff"),
  dirIntensity: 2.4,
  dirColor: new THREE.Color("#fffbf0"),
  dirPosition: new THREE.Vector3(20, 60, 10),
  hemiIntensity: 1.1,
  hemiSkyColor: new THREE.Color("#b8e2ff"),
  hemiGroundColor: new THREE.Color("#265e8a"),
};

// ─── ENVIRONMENT CONTROLLER ─────────────────────────────────────────────────
export function EnvironmentController({
  phaseInfoRef,
  descentDistanceRef,
}: {
  phaseInfoRef: MutableRefObject<PhaseInfo>;
  descentDistanceRef: MutableRefObject<number>;
}) {
  const ambientRef = useRef<THREE.AmbientLight>(null);
  const dirRef = useRef<THREE.DirectionalLight>(null);
  const hemiRef = useRef<THREE.HemisphereLight>(null);

  // Smooth interpolation state
  const currentPreset = useRef<LightingPreset>({ ...SPACE_RIG });

  useFrame(() => {
    const { phase, phaseProgress } = phaseInfoRef.current;
    const dist = descentDistanceRef.current;

    // Determine target preset based on phase
    let target: LightingPreset;
    if (phase === WorldPhase.SPACE || phase === WorldPhase.HIGH_ATMOSPHERE) {
      target = SPACE_RIG;
    } else if (phase === WorldPhase.WHITEOUT) {
      // Crossfade from Space → Cloud during whiteout (invisible transition)
      target = CLOUD_RIG;
    } else if (phase === WorldPhase.BREAKTHROUGH) {
      // Crossfade from Cloud → Ocean during breakthrough (visible but reads as
      // "light changing as clouds thin" — physically correct)
      const t = phaseProgress;
      target = {
        ambientIntensity: THREE.MathUtils.lerp(CLOUD_RIG.ambientIntensity, OCEAN_RIG.ambientIntensity, t),
        ambientColor: CLOUD_RIG.ambientColor.clone().lerp(OCEAN_RIG.ambientColor, t),
        dirIntensity: THREE.MathUtils.lerp(CLOUD_RIG.dirIntensity, OCEAN_RIG.dirIntensity, t),
        dirColor: CLOUD_RIG.dirColor.clone().lerp(OCEAN_RIG.dirColor, t),
        dirPosition: CLOUD_RIG.dirPosition.clone().lerp(OCEAN_RIG.dirPosition, t),
        hemiIntensity: THREE.MathUtils.lerp(CLOUD_RIG.hemiIntensity, OCEAN_RIG.hemiIntensity, t),
        hemiSkyColor: CLOUD_RIG.hemiSkyColor.clone().lerp(OCEAN_RIG.hemiSkyColor, t),
        hemiGroundColor: CLOUD_RIG.hemiGroundColor.clone().lerp(OCEAN_RIG.hemiGroundColor, t),
      };
    } else {
      // OCEAN or FREE_ROAM
      target = OCEAN_RIG;
    }

    // Smooth lerp toward target (frame-rate independent)
    const lerpSpeed = 0.05;
    const c = currentPreset.current;
    c.ambientIntensity = THREE.MathUtils.lerp(c.ambientIntensity, target.ambientIntensity, lerpSpeed);
    c.ambientColor.lerp(target.ambientColor, lerpSpeed);
    c.dirIntensity = THREE.MathUtils.lerp(c.dirIntensity, target.dirIntensity, lerpSpeed);
    c.dirColor.lerp(target.dirColor, lerpSpeed);
    c.dirPosition.lerp(target.dirPosition, lerpSpeed);
    c.hemiIntensity = THREE.MathUtils.lerp(c.hemiIntensity, target.hemiIntensity, lerpSpeed);
    c.hemiSkyColor.lerp(target.hemiSkyColor, lerpSpeed);
    c.hemiGroundColor.lerp(target.hemiGroundColor, lerpSpeed);

    // Apply to lights
    if (ambientRef.current) {
      ambientRef.current.intensity = c.ambientIntensity;
      ambientRef.current.color.copy(c.ambientColor);
    }
    if (dirRef.current) {
      dirRef.current.intensity = c.dirIntensity;
      dirRef.current.color.copy(c.dirColor);
      dirRef.current.position.copy(c.dirPosition);
    }
    if (hemiRef.current) {
      hemiRef.current.intensity = c.hemiIntensity;
      hemiRef.current.color.copy(c.hemiSkyColor);
      hemiRef.current.groundColor.copy(c.hemiGroundColor);
    }
  });

  return (
    <>
      <ambientLight ref={ambientRef} intensity={0.05} color="#0a0a2a" />
      <directionalLight ref={dirRef} intensity={2.2} color="#ffffff" position={[20, 15, 10]} />
      <hemisphereLight
        ref={hemiRef}
        intensity={0}
        color="#000000"
        groundColor="#000000"
      />
    </>
  );
}
