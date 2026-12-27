"use client";

import React, { useRef, useEffect, MutableRefObject } from "react";
import { useFrame } from "@react-three/fiber";
import { useTexture } from "@react-three/drei";
import * as THREE from "three";
import { journeyManager, JourneyPhase } from "./JourneyManager";
import { PhaseInfo, WorldPhase } from "./WorldPhase";

export const TITLE_REFLECTION_PATH = "/images/optimized/title-reflection-v1.webp";

const TITLE_COLOR = new THREE.Color(1.0, 1.0, 1.0);

export function ReflectionTextSystem({
  phaseInfoRef,
  sailingProgressRef,
  anisotropy = 4,
}: {
  phaseInfoRef: MutableRefObject<PhaseInfo>;
  sailingProgressRef?: MutableRefObject<number>;
  anisotropy?: number;
}) {
  const groupRef = useRef<THREE.Group>(null);
  const meshRef = useRef<THREE.Mesh>(null);
  const materialRef = useRef<THREE.MeshBasicMaterial>(null);
  const opacityRef = useRef(0);
  const scaleRef = useRef(1.24);
  const texture = useTexture(TITLE_REFLECTION_PATH);

  useEffect(() => {
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.minFilter = THREE.LinearMipmapLinearFilter;
    texture.magFilter = THREE.LinearFilter;
    texture.anisotropy = anisotropy;
    texture.needsUpdate = true;
    journeyManager.setTitleReady(true);
  }, [texture, anisotropy]);

  useFrame((_, delta) => {
    if (!groupRef.current || !meshRef.current || !materialRef.current) return;
    const dt = Math.min(delta, 0.1);

    const { phase } = phaseInfoRef.current;
    const journeyPhase = journeyManager.phase;

    let targetOpacity = 0;
    let targetScale = 1.24;

    if (
      journeyPhase === JourneyPhase.ASSEMBLY ||
      journeyPhase === JourneyPhase.MAIN_MENU ||
      journeyPhase === JourneyPhase.DEPARTURE ||
      journeyPhase === JourneyPhase.EXPLORING ||
      journeyPhase === JourneyPhase.FREE_ROAM ||
      phase === WorldPhase.FREE_ROAM
    ) {
      targetOpacity = 1.0;
      targetScale = 1.0;

      const sailing = sailingProgressRef ? sailingProgressRef.current : 0;
      const cycle = ((sailing % 1.0) + 1.0) % 1.0;
      const distFromHero = Math.min(cycle, 1.0 - cycle);
      // Fade out naturally during Set Sail departure as Sunny leaves the harbor
      const departureFade =
        journeyPhase === JourneyPhase.DEPARTURE
          ? Math.max(0, 1 - distFromHero * 34.0)
          : Math.max(0, 1 - distFromHero * 6.5);
      targetOpacity *= THREE.MathUtils.smoothstep(departureFade, 0, 1);
    }

    opacityRef.current = THREE.MathUtils.damp(opacityRef.current, targetOpacity, 3.2, dt);
    const isVis = opacityRef.current > 0.01;
    // Keep mesh hidden from main camera so wide/portrait FOV never shows sky plane directly;
    // OceanSystem toggles visibility strictly inside Water's mirror reflection pass.
    meshRef.current.userData.shouldReflect = isVis;
    meshRef.current.visible = false;

    if (!isVis) return;

    materialRef.current.opacity = opacityRef.current;
    scaleRef.current = THREE.MathUtils.damp(scaleRef.current, targetScale, 2.2, dt);
    groupRef.current.scale.set(scaleRef.current, -scaleRef.current, scaleRef.current);
  });

  const HEIGHT = 90;
  const img = texture.image as HTMLImageElement | undefined;
  const aspect = img && img.width ? img.width / img.height : 1.777;
  const WIDTH = HEIGHT * aspect;

  return (
    <group
      ref={groupRef}
      position={[9.28, 79.06, -286.67]}
      rotation={[0.95, 0, 0.06]}
      scale={[1.15, -1.15, 1.15]}
    >
      <mesh ref={meshRef} name="ReflectionTitleMesh" visible={false}>
        <planeGeometry args={[WIDTH, HEIGHT]} />
        <meshBasicMaterial
          ref={materialRef}
          map={texture}
          transparent
          opacity={0}
          depthWrite={false}
          side={THREE.DoubleSide}
          toneMapped={false}
          color={TITLE_COLOR}
        />
      </mesh>
    </group>
  );
}
