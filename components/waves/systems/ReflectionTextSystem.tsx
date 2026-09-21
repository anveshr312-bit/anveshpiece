"use client";

import React, { useRef, MutableRefObject } from "react";
import { useFrame } from "@react-three/fiber";
import { useTexture } from "@react-three/drei";
import * as THREE from "three";
import { journeyManager, JourneyPhase } from "./JourneyManager";
import { PhaseInfo, WorldPhase } from "./WorldPhase";

export function ReflectionTextSystem({
  phaseInfoRef,
}: {
  phaseInfoRef: MutableRefObject<PhaseInfo>;
}) {
  const groupRef = useRef<THREE.Group>(null);
  const materialRef = useRef<THREE.MeshBasicMaterial>(null);
  const texture = useTexture("/images/title_reflection.png");
  
  useFrame((_, delta) => {
    if (!groupRef.current || !materialRef.current) return;
    
    // --- OPACITY & SCALE VISIBILITY ---
    const { phase } = phaseInfoRef.current;
    const journeyPhase = journeyManager.phase;
    
    // Fade in during ASSEMBLY, HERO_UI, or FREE_ROAM
    let targetOpacity = 0;
    let targetScale = 1.3;

    if (journeyPhase === JourneyPhase.ASSEMBLY || journeyPhase === JourneyPhase.HERO_UI || journeyPhase === JourneyPhase.FREE_ROAM || phase === WorldPhase.FREE_ROAM) {
      targetOpacity = 1;
      targetScale = 1.15;
    }
    
    const currentOpacity = groupRef.current.userData.opacity || 0;
    const newOpacity = THREE.MathUtils.lerp(currentOpacity, targetOpacity, 0.05);
    groupRef.current.userData.opacity = newOpacity;
    
    groupRef.current.visible = newOpacity > 0.01;
    materialRef.current.opacity = newOpacity;

    // Scale animation (starts slightly larger and settles)
    const currentScale = groupRef.current.scale.x;
    const newScale = THREE.MathUtils.lerp(currentScale, targetScale, 0.03);
    groupRef.current.scale.set(newScale, -newScale, newScale);
  });

  const HEIGHT = 90; 
  const aspect = texture.image ? texture.image.width / texture.image.height : 1;
  const WIDTH = HEIGHT * aspect;

  return (
    <group 
      ref={groupRef}
      // Final locked-in position for perfect overlap and wake distortion
      position={[9.28, 79.06, -286.67]}
      rotation={[0.95, -0.00, 0.06]}
      scale={[1.15, -1.15, 1.15]} 
    >
      <mesh>
        <planeGeometry args={[WIDTH, HEIGHT]} />
        <meshBasicMaterial 
          ref={materialRef}
          map={texture}
          transparent
          opacity={0}
          depthWrite={false}
          side={THREE.DoubleSide}
          toneMapped={false}
          color={[1.2, 1.2, 1.2]}
        />
      </mesh>
    </group>
  );
}
