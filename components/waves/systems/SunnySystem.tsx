"use client";

import React, { useRef, MutableRefObject, useEffect } from "react";
import { useFrame } from "@react-three/fiber";
import { useGLTF } from "@react-three/drei";
import * as THREE from "three";
import { PhaseInfo, WorldPhase } from "./WorldPhase";
import { journeyManager, JourneyPhase } from "./JourneyManager";
import { getShipWorldTransform } from "./WorldTrajectory";

// Local Draco decoder — zero external gstatic network fetch
useGLTF.setDecoderPath("/draco/");

export const SUNNY_GLB_PATH = "/models/thousand_sunny_v1.glb";

const SHIP_FINAL_POS = new THREE.Vector3(43, -1, -191.2);
const SHIP_START_POS = new THREE.Vector3(96, -1, -245);
const SHIP_ROTATION = 5.7;
const SHIP_SCALE = 0.004;

export function SunnySystem({
  phaseInfoRef,
  sailingProgressRef,
  reducedMotion = false,
  anisotropy = 4,
}: {
  phaseInfoRef: MutableRefObject<PhaseInfo>;
  sailingProgressRef?: MutableRefObject<number>;
  reducedMotion?: boolean;
  anisotropy?: number;
}) {
  const { scene } = useGLTF(SUNNY_GLB_PATH);
  const shipRef = useRef<THREE.Group>(null);
  const currentPos = useRef(new THREE.Vector3().copy(SHIP_START_POS));
  const lastShipPos = useRef(new THREE.Vector3().copy(SHIP_START_POS));
  const smoothedSailing = useRef(0);
  const entryProgress = useRef(0);
  const bobTimeRef = useRef(0);

  // Calibrate GLB materials for crisp sunlight/shadow separation & warm natural timber/sails
  useEffect(() => {
    scene.traverse((child) => {
      if ((child as THREE.Mesh).isMesh) {
        const mesh = child as THREE.Mesh;
        mesh.castShadow = false;
        mesh.receiveShadow = false;
        if (mesh.material) {
          const mat = mesh.material as THREE.MeshStandardMaterial;
          mat.roughness = 0.56;
          mat.metalness = 0.04;
          mat.emissive.setHex(0x000000);
          mat.emissiveIntensity = 0.0;
          mat.envMapIntensity = 0.7;
          if (mat.map) {
            mat.map.colorSpace = THREE.SRGBColorSpace;
            mat.map.anisotropy = anisotropy;
          }
          mat.needsUpdate = true;
        }
      }
    });
    journeyManager.setSunnyReady(true, false);
  }, [scene, anisotropy]);

  useFrame((_, delta) => {
    if (!shipRef.current) return;
    const dt = Math.min(delta, 0.1);

    const { phase } = phaseInfoRef.current;
    const journeyPhase = journeyManager.phase;

    const shouldBeVisible =
      phase === WorldPhase.OCEAN ||
      phase === WorldPhase.FREE_ROAM ||
      journeyPhase === JourneyPhase.ASSEMBLY ||
      journeyPhase === JourneyPhase.MAIN_MENU ||
      journeyPhase === JourneyPhase.DEPARTURE ||
      journeyPhase === JourneyPhase.ENTERING_MIST ||
      journeyPhase === JourneyPhase.PROLOGUE ||
      journeyPhase === JourneyPhase.LEAVING_MIST ||
      journeyPhase === JourneyPhase.EXPLORING ||
      journeyPhase === JourneyPhase.DESTINATION_ENCOUNTER;

    const fullyObscuredInPrologue =
      journeyPhase === JourneyPhase.PROLOGUE && journeyManager.mistIntensity >= 0.95;

    shipRef.current.visible = shouldBeVisible && !fullyObscuredInPrologue;

    if (!shouldBeVisible) {
      currentPos.current.copy(SHIP_START_POS);
      lastShipPos.current.copy(SHIP_START_POS);
      entryProgress.current = 0;
      smoothedSailing.current = 0;
      return;
    }

    if (fullyObscuredInPrologue) {
      return;
    }

    const motionMul = reducedMotion ? 0.25 : 1.0;
    bobTimeRef.current += dt * motionMul;
    const t = bobTimeRef.current;

    const targetSailing = sailingProgressRef
      ? sailingProgressRef.current
      : journeyManager.sailingProgress;

    // Snap immediately to target when returning to harbor or resuming Continue Voyage cleanly
    if (journeyPhase === JourneyPhase.MAIN_MENU && journeyManager.returnToOriginPending) {
      smoothedSailing.current = THREE.MathUtils.damp(smoothedSailing.current, 0, 7.5, dt);
      if (Math.abs(smoothedSailing.current) < 0.0005) {
        smoothedSailing.current = 0;
        journeyManager.returnToOriginPending = false;
      }
    } else if (journeyPhase === JourneyPhase.LEAVING_MIST) {
      smoothedSailing.current = targetSailing;
    } else {
      smoothedSailing.current = THREE.MathUtils.damp(
        smoothedSailing.current,
        targetSailing,
        journeyPhase === JourneyPhase.DESTINATION_ENCOUNTER ? 2.4 : 3.4,
        dt
      );
    }

    let headingY = SHIP_ROTATION;
    let bankRoll = 0;

    if (journeyPhase === JourneyPhase.ASSEMBLY) {
      entryProgress.current = THREE.MathUtils.damp(entryProgress.current, 1.0, 2.4, dt);
      currentPos.current.lerpVectors(SHIP_START_POS, SHIP_FINAL_POS, entryProgress.current);
    } else if (
      journeyPhase === JourneyPhase.MAIN_MENU ||
      journeyPhase === JourneyPhase.DEPARTURE ||
      journeyPhase === JourneyPhase.ENTERING_MIST ||
      journeyPhase === JourneyPhase.LEAVING_MIST ||
      journeyPhase === JourneyPhase.EXPLORING ||
      journeyPhase === JourneyPhase.DESTINATION_ENCOUNTER ||
      journeyPhase === JourneyPhase.FREE_ROAM ||
      phase === WorldPhase.FREE_ROAM
    ) {
      const transform = getShipWorldTransform(smoothedSailing.current);
      currentPos.current.copy(transform.position);
      headingY = transform.rotationY;
      bankRoll = transform.bankRoll;
    }

    shipRef.current.position.copy(currentPos.current);
    shipRef.current.scale.setScalar(SHIP_SCALE);
    shipRef.current.rotation.y = headingY;

    const dx = currentPos.current.x - lastShipPos.current.x;
    const dz = currentPos.current.z - lastShipPos.current.z;
    const speed = Math.sqrt(dx * dx + dz * dz) / Math.max(dt, 0.001);

    // Subtle, asynchronous wave buoyancy (heave + slight roll + pitch)
    const pitchScale = 1.0 + Math.min(speed * 0.025, 0.5);
    const heave =
      (Math.sin(t * 1.35) * 0.14 + Math.sin(t * 2.15 + 0.7) * 0.04) * motionMul;
    const roll =
      (Math.sin(t * 0.88 + 0.4) * 0.015 + Math.sin(t * 1.47) * 0.005) * motionMul;
    const pitch =
      (Math.sin(t * 1.12) * 0.011 + Math.cos(t * 1.73) * 0.004) * pitchScale * motionMul;

    shipRef.current.position.y += heave;
    shipRef.current.rotation.z = roll + bankRoll;
    shipRef.current.rotation.x = pitch;

    // Sync shared ship state for Ocean wake & listeners
    journeyManager.shipPosition.x = currentPos.current.x;
    journeyManager.shipPosition.y = currentPos.current.y;
    journeyManager.shipPosition.z = currentPos.current.z;
    journeyManager.shipMoving = speed > 0.5;
    journeyManager.setSailingProgress(smoothedSailing.current, speed);

    if (speed > 0.5) {
      const dirLen = Math.sqrt(dx * dx + dz * dz);
      if (dirLen > 0.001) {
        journeyManager.shipDirection.x = dx / dirLen;
        journeyManager.shipDirection.y = dz / dirLen;
      }
    }

    lastShipPos.current.copy(currentPos.current);
  });

  return (
    <group renderOrder={1000}>
      <group ref={shipRef}>
        <primitive object={scene} scale={1} />
      </group>
    </group>
  );
}
