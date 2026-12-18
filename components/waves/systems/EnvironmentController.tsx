"use client";

import React, { useRef, MutableRefObject } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { PhaseInfo, WorldPhase } from "./WorldPhase";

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
  ambientIntensity: 0.08,
  ambientColor: new THREE.Color("#0e1538"),
  dirIntensity: 2.1,
  dirColor: new THREE.Color("#ffffff"),
  dirPosition: new THREE.Vector3(20, 15, 10),
  hemiIntensity: 0,
  hemiSkyColor: new THREE.Color("#000000"),
  hemiGroundColor: new THREE.Color("#000000"),
};

const CLOUD_RIG: LightingPreset = {
  ambientIntensity: 0.55,
  ambientColor: new THREE.Color("#e8e4dc"),
  dirIntensity: 0.9,
  dirColor: new THREE.Color("#fff4e0"),
  dirPosition: new THREE.Vector3(15, 25, 10),
  hemiIntensity: 0.35,
  hemiSkyColor: new THREE.Color("#c8daf0"),
  hemiGroundColor: new THREE.Color("#7088a0"),
};

// Motivated afternoon sunlight + sky/deep-sea bounce for clear ship form & clean white sails
const OCEAN_RIG: LightingPreset = {
  ambientIntensity: 0.38,
  ambientColor: new THREE.Color("#cfe6ff"),
  dirIntensity: 2.25,
  dirColor: new THREE.Color("#fff4df"),
  dirPosition: new THREE.Vector3(48, 76, 40),
  hemiIntensity: 0.95,
  hemiSkyColor: new THREE.Color("#9ed4ff"),
  hemiGroundColor: new THREE.Color("#144a7c"),
};

function createMutablePreset(src: LightingPreset): LightingPreset {
  return {
    ambientIntensity: src.ambientIntensity,
    ambientColor: src.ambientColor.clone(),
    dirIntensity: src.dirIntensity,
    dirColor: src.dirColor.clone(),
    dirPosition: src.dirPosition.clone(),
    hemiIntensity: src.hemiIntensity,
    hemiSkyColor: src.hemiSkyColor.clone(),
    hemiGroundColor: src.hemiGroundColor.clone(),
  };
}

// Reusable scratch target — zero per-frame allocations
const _scratchTarget: LightingPreset = createMutablePreset(SPACE_RIG);

export function EnvironmentController({
  phaseInfoRef,
}: {
  phaseInfoRef: MutableRefObject<PhaseInfo>;
  descentDistanceRef?: MutableRefObject<number>;
}) {
  const ambientRef = useRef<THREE.AmbientLight>(null);
  const dirRef = useRef<THREE.DirectionalLight>(null);
  const hemiRef = useRef<THREE.HemisphereLight>(null);

  const currentPreset = useRef<LightingPreset>(createMutablePreset(SPACE_RIG));

  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.1);
    const { phase, phaseProgress } = phaseInfoRef.current;

    let target: LightingPreset;
    if (phase === WorldPhase.SPACE || phase === WorldPhase.HIGH_ATMOSPHERE) {
      target = SPACE_RIG;
    } else if (phase === WorldPhase.WHITEOUT) {
      target = CLOUD_RIG;
    } else if (phase === WorldPhase.BREAKTHROUGH) {
      const t = phaseProgress;
      _scratchTarget.ambientIntensity = THREE.MathUtils.lerp(
        CLOUD_RIG.ambientIntensity,
        OCEAN_RIG.ambientIntensity,
        t
      );
      _scratchTarget.ambientColor.copy(CLOUD_RIG.ambientColor).lerp(OCEAN_RIG.ambientColor, t);
      _scratchTarget.dirIntensity = THREE.MathUtils.lerp(
        CLOUD_RIG.dirIntensity,
        OCEAN_RIG.dirIntensity,
        t
      );
      _scratchTarget.dirColor.copy(CLOUD_RIG.dirColor).lerp(OCEAN_RIG.dirColor, t);
      _scratchTarget.dirPosition.copy(CLOUD_RIG.dirPosition).lerp(OCEAN_RIG.dirPosition, t);
      _scratchTarget.hemiIntensity = THREE.MathUtils.lerp(
        CLOUD_RIG.hemiIntensity,
        OCEAN_RIG.hemiIntensity,
        t
      );
      _scratchTarget.hemiSkyColor.copy(CLOUD_RIG.hemiSkyColor).lerp(OCEAN_RIG.hemiSkyColor, t);
      _scratchTarget.hemiGroundColor
        .copy(CLOUD_RIG.hemiGroundColor)
        .lerp(OCEAN_RIG.hemiGroundColor, t);
      target = _scratchTarget;
    } else {
      target = OCEAN_RIG;
    }

    const c = currentPreset.current;
    const lambda = 4.0;
    const alpha = 1 - Math.exp(-lambda * dt);

    c.ambientIntensity = THREE.MathUtils.lerp(c.ambientIntensity, target.ambientIntensity, alpha);
    c.ambientColor.lerp(target.ambientColor, alpha);
    c.dirIntensity = THREE.MathUtils.lerp(c.dirIntensity, target.dirIntensity, alpha);
    c.dirColor.lerp(target.dirColor, alpha);
    c.dirPosition.lerp(target.dirPosition, alpha);
    c.hemiIntensity = THREE.MathUtils.lerp(c.hemiIntensity, target.hemiIntensity, alpha);
    c.hemiSkyColor.lerp(target.hemiSkyColor, alpha);
    c.hemiGroundColor.lerp(target.hemiGroundColor, alpha);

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
      <ambientLight ref={ambientRef} intensity={0.08} color="#0e1538" />
      <directionalLight ref={dirRef} intensity={2.1} color="#ffffff" position={[20, 15, 10]} />
      <hemisphereLight ref={hemiRef} intensity={0} color="#000000" groundColor="#000000" />
    </>
  );
}
