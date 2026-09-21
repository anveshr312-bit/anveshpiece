"use client";

import React, { useRef, MutableRefObject, useEffect } from "react";
import { useFrame } from "@react-three/fiber";
import { useGLTF } from "@react-three/drei";
import * as THREE from "three";
import { PhaseInfo, WorldPhase } from "./WorldPhase";
import { journeyManager, JourneyPhase } from "./JourneyManager";

const SHIP_FINAL_POS = new THREE.Vector3(43, -1, -191.2);
const SHIP_START_POS = new THREE.Vector3(100, -1, -250);
const SHIP_ROTATION = 5.7;
const SHIP_SCALE = 0.004;

export function SunnySystem({
  phaseInfoRef,
}: {
  phaseInfoRef: MutableRefObject<PhaseInfo>;
}) {
  const { scene } = useGLTF("/models/thousand_sunny.glb");
  const shipRef = useRef<THREE.Group>(null);
  const currentPos = useRef(new THREE.Vector3().copy(SHIP_START_POS));
  const lastShipPos = useRef(new THREE.Vector3().copy(SHIP_START_POS));

  // Optimize GLTF materials so the Thousand Sunny looks bright, crisp, and sun-kissed
  useEffect(() => {
    scene.traverse((child) => {
      if ((child as THREE.Mesh).isMesh) {
        const mesh = child as THREE.Mesh;
        mesh.castShadow = false;
        mesh.receiveShadow = false;
        if (mesh.material) {
          const mat = mesh.material as THREE.MeshStandardMaterial;
          mat.roughness = 0.35;
          mat.metalness = 0.0;
          // Radiant warm emissive floor prevents dark muddy shadows in the bright anime atmosphere
          mat.emissive = new THREE.Color("#4a3e2c");
          mat.emissiveIntensity = 0.35;
          mat.envMapIntensity = 1.8;
          if (mat.map) {
            mat.map.colorSpace = THREE.SRGBColorSpace;
          }
          mat.needsUpdate = true;
        }
      }
    });
  }, [scene]);

  useFrame((state, delta) => {
    if (!shipRef.current) return;

    const { phase } = phaseInfoRef.current;
    const journeyPhase = journeyManager.phase;
    const t = state.clock.getElapsedTime();

    const shouldBeVisible =
      phase === WorldPhase.OCEAN ||
      phase === WorldPhase.FREE_ROAM ||
      journeyPhase === JourneyPhase.ASSEMBLY ||
      journeyPhase === JourneyPhase.HERO_UI;
    shipRef.current.visible = shouldBeVisible;

    if (!shouldBeVisible) {
      currentPos.current.copy(SHIP_START_POS);
      return;
    }

    // Animate entry
    if (
      journeyPhase === JourneyPhase.ASSEMBLY ||
      journeyPhase === JourneyPhase.HERO_UI ||
      journeyPhase === JourneyPhase.FREE_ROAM ||
      phase === WorldPhase.FREE_ROAM
    ) {
      currentPos.current.lerp(SHIP_FINAL_POS, 0.03);
    }

    shipRef.current.position.copy(currentPos.current);
    shipRef.current.scale.setScalar(SHIP_SCALE);
    shipRef.current.rotation.y = SHIP_ROTATION;

    // Idle bobbing
    shipRef.current.position.y += Math.sin(t * 1.5) * 0.1;
    shipRef.current.rotation.z = Math.sin(t * 1.0) * 0.02;
    shipRef.current.rotation.x = Math.sin(t * 1.2) * 0.015;

    // Write ship position & direction to shared state so OceanSystem can create wake
    const dx = currentPos.current.x - lastShipPos.current.x;
    const dz = currentPos.current.z - lastShipPos.current.z;
    const speed = Math.sqrt(dx * dx + dz * dz) / Math.max(delta, 0.001);

    journeyManager.shipPosition.copy(currentPos.current);
    journeyManager.shipMoving = speed > 2;

    // Update direction only when actually moving to avoid jitter
    if (speed > 2) {
      const dirLen = Math.sqrt(dx * dx + dz * dz);
      if (dirLen > 0.001) {
        journeyManager.shipDirection.set(dx / dirLen, dz / dirLen);
      }
    }

    lastShipPos.current.copy(currentPos.current);
  });

  return (
    <group renderOrder={1000}>
      <group ref={shipRef}>
        <primitive object={scene} scale={1} />

        {/* --- DEDICATED SUNNY ANIME LIGHTING RIG --- */}
        {/* Overhead Key Sunlight: bathes deck, sails, and masts with vibrant golden daylight */}
        <pointLight
          position={[0, 4500, 3000]}
          intensity={3.8}
          color="#fffaf0"
          decay={0}
        />

        {/* Front Figurehead & Bow Light: illuminates the lion mane and front hull */}
        <pointLight
          position={[0, 1500, 4200]}
          intensity={3.2}
          color="#ffffff"
          decay={0}
        />

        {/* Stern / Aft Fill: ensures rear railings, rudder, and cabin are crisp */}
        <pointLight
          position={[0, 3000, -3500]}
          intensity={2.6}
          color="#fff6e8"
          decay={0}
        />

        {/* Port & Starboard Cross-Fills: eliminates murky dark shadows on either flank */}
        <pointLight
          position={[-3200, 2000, 500]}
          intensity={2.2}
          color="#ffffff"
          decay={0}
        />
        <pointLight
          position={[3200, 2000, 500]}
          intensity={2.2}
          color="#ffffff"
          decay={0}
        />

        {/* Tropical Ocean Upward Bounce: vibrant sky-blue bounce from the sea onto the hull */}
        <pointLight
          position={[0, -1200, 500]}
          intensity={2.4}
          color="#85d4ff"
          decay={0}
        />
      </group>
    </group>
  );
}

useGLTF.preload("/models/thousand_sunny.glb");
