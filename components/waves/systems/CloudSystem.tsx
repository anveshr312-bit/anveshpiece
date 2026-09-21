"use client";

import React, { useRef, MutableRefObject } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import {
  CloudWall,
  CLOUD_PHASE_1,
  CLOUD_PHASE_2,
  CLOUD_PHASE_3,
  CLOUD_PHASE_4,
  OCEAN_CLOUDS,
  VERTICAL_DROP_CLOUDS,
} from "../CloudWall";
import { PhaseInfo, WorldPhase, isPhaseAtLeast, isPhaseBefore } from "./WorldPhase";
import { FINAL_CAMERA_Z, FINAL_CAMERA_HEIGHT, FINAL_LOOK_AT_HEIGHT } from "./CameraSystem";

// Dynamically offset the clouds so they frame the camera's gaze instead of staying at Z=0
const deltaY = Math.abs(FINAL_CAMERA_HEIGHT - FINAL_LOOK_AT_HEIGHT);
const requiredDrop = FINAL_CAMERA_HEIGHT - (-1); 
const rayMultiplier = requiredDrop / deltaY;
const centerWaterZ = FINAL_CAMERA_Z + (-60 * rayMultiplier); 

// We want the background clouds to be slightly behind the focal point,
// and the foreground clouds to be in front of it.
const cloudOffsetZ = centerWaterZ; 
const dynamicOceanPuffs = OCEAN_CLOUDS.puffs.map(puff => ({
  ...puff,
  position: [puff.position[0], puff.position[1], puff.position[2] + cloudOffsetZ] as [number, number, number]
}));

// ─── FOG CONSTANTS ───────────────────────────────────────────────────────────
const FOG_COLOR_WHITE = new THREE.Color("#ffffff");
const FOG_COLOR_WARM = new THREE.Color("#fff8e0");
const FOG_NEAR_DENSE = 0.5;
const FOG_FAR_DENSE = 4;
const FOG_NEAR_DISABLED = 1000;
const FOG_FAR_DISABLED = 1001;

export function CloudSystem({
  phaseInfoRef,
  velocityRef,
  descentDistanceRef,
}: {
  phaseInfoRef: MutableRefObject<PhaseInfo>;
  velocityRef: MutableRefObject<number>;
  descentDistanceRef: MutableRefObject<number>;
}) {
  const { scene } = useThree();
  const fogRef = useRef<THREE.Fog | null>(null);
  const currentFogNear = useRef(FOG_NEAR_DISABLED);
  const currentFogFar = useRef(FOG_FAR_DISABLED);
  const currentFogColor = useRef(new THREE.Color("#ffffff"));

  // Distance metric for CloudWall — camera distance from origin
  const getDistance = (camPos: THREE.Vector3) => camPos.length();
  
  // Distance metric for the massive Ocean Drop clouds (altitude-based)
  const getDistanceOcean = (camPos: THREE.Vector3) => {
    const phase = phaseInfoRef.current.phase;
    // Only show these clouds when we are actually dropping over the ocean!
    if (
      phase === WorldPhase.BREAKTHROUGH ||
      phase === WorldPhase.OCEAN ||
      phase === WorldPhase.FREE_ROAM
    ) {
      return camPos.y;
    }
    // Return a massive distance so they stay completely invisible in space
    return 100000;
  };

  useFrame(() => {
    const { phase, phaseProgress } = phaseInfoRef.current;

    // ── Fog Management (integrated, no separate FogSystem) ──────────────
    const inCloudZone =
      phase === WorldPhase.WHITEOUT || phase === WorldPhase.BREAKTHROUGH;

    let targetNear = FOG_NEAR_DISABLED;
    let targetFar = FOG_FAR_DISABLED;
    let targetColor = FOG_COLOR_WHITE;

    if (phase === WorldPhase.WHITEOUT) {
      // Dense white fog during whiteout — fills any gaps between cloud puffs
      const density = Math.min(phaseProgress * 2, 1); // ramps to full by 50% into whiteout
      targetNear = THREE.MathUtils.lerp(FOG_NEAR_DISABLED, FOG_NEAR_DENSE, density);
      targetFar = THREE.MathUtils.lerp(FOG_FAR_DISABLED, FOG_FAR_DENSE, density);
      targetColor = FOG_COLOR_WHITE;
    } else if (phase === WorldPhase.BREAKTHROUGH) {
      // Warm golden fog that thins out as clouds break
      const thinning = phaseProgress; // 0→1 as clouds thin
      targetNear = THREE.MathUtils.lerp(FOG_NEAR_DENSE, FOG_NEAR_DISABLED, thinning);
      targetFar = THREE.MathUtils.lerp(FOG_FAR_DENSE, FOG_FAR_DISABLED, thinning);
      targetColor = FOG_COLOR_WARM;
    }

    // Smooth fog transitions
    currentFogNear.current = THREE.MathUtils.lerp(currentFogNear.current, targetNear, 0.06);
    currentFogFar.current = THREE.MathUtils.lerp(currentFogFar.current, targetFar, 0.06);
    currentFogColor.current.lerp(targetColor, 0.06);

    // Apply fog to scene
    if (!fogRef.current) {
      fogRef.current = new THREE.Fog(currentFogColor.current, currentFogNear.current, currentFogFar.current);
      scene.fog = fogRef.current;
    }
    fogRef.current.near = currentFogNear.current;
    fogRef.current.far = currentFogFar.current;
    fogRef.current.color.copy(currentFogColor.current);
  });

  return (
    <>
      {/* ── SPACE DESCENT CLOUDS (Distance-based) ── */}
      <CloudWall
        puffs={CLOUD_PHASE_1.puffs}
        getDistance={getDistance}
        centerDistance={CLOUD_PHASE_1.center}
        halfThickness={CLOUD_PHASE_1.halfThickness}
        rotationSpeed={0.004}
        velocityRef={velocityRef}
      />
      <CloudWall
        puffs={CLOUD_PHASE_2.puffs}
        getDistance={getDistance}
        centerDistance={CLOUD_PHASE_2.center}
        halfThickness={CLOUD_PHASE_2.halfThickness}
        rotationSpeed={0.006}
        velocityRef={velocityRef}
      />
      <CloudWall
        puffs={CLOUD_PHASE_3.puffs}
        getDistance={getDistance}
        centerDistance={CLOUD_PHASE_3.center}
        halfThickness={CLOUD_PHASE_3.halfThickness}
        rotationSpeed={0.008}
        velocityRef={velocityRef}
      />
      <CloudWall
        puffs={CLOUD_PHASE_4.puffs}
        getDistance={getDistance}
        centerDistance={CLOUD_PHASE_4.center}
        halfThickness={CLOUD_PHASE_4.halfThickness}
        rotationSpeed={0.010}
        velocityRef={velocityRef}
      />
      
      {/* ── VERTICAL DROP CLOUDS (Altitude-based) ── */}
      <CloudWall
        puffs={VERTICAL_DROP_CLOUDS.puffs}
        getDistance={getDistanceOcean}
        centerDistance={VERTICAL_DROP_CLOUDS.center}
        halfThickness={VERTICAL_DROP_CLOUDS.halfThickness}
        rotationSpeed={0.003}
        velocityRef={velocityRef}
      />
      
      {/* ── OCEAN DROP CLOUDS (Altitude-based) ── */}
      <CloudWall
        puffs={dynamicOceanPuffs}
        getDistance={getDistanceOcean}
        centerDistance={OCEAN_CLOUDS.center}
        halfThickness={OCEAN_CLOUDS.halfThickness}
        rotationSpeed={0.005}
        velocityRef={velocityRef}
      />
    </>
  );
}
