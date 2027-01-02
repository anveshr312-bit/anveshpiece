"use client";
import { assetPath } from "@/lib/assetPath";

import React, { useRef, useEffect, MutableRefObject } from "react";
import { useFrame } from "@react-three/fiber";
import { useTexture } from "@react-three/drei";
import * as THREE from "three";
import { journeyManager, JourneyPhase } from "./JourneyManager";
import { PhaseInfo, WorldPhase } from "./WorldPhase";

export const TITLE_REFLECTION_PATH = assetPath("/images/optimized/title-reflection-v1.webp");

const TITLE_COLOR = new THREE.Color(1.0, 1.0, 1.0);

import type { ResolvedQualityTier } from "./GraphicsQuality";

export function ReflectionTextSystem({
  phaseInfoRef,
  sailingProgressRef,
  anisotropy = 4,
  tier = "high",
}: {
  phaseInfoRef: MutableRefObject<PhaseInfo>;
  sailingProgressRef?: MutableRefObject<number>;
  anisotropy?: number;
  tier?: ResolvedQualityTier;
}) {
  const groupRef = useRef<THREE.Group>(null);
  const meshRef = useRef<THREE.Mesh>(null);
  const materialRef = useRef<THREE.MeshBasicMaterial>(null);
  const opacityRef = useRef(0);
  const scaleRef = useRef(.77);
  const texture = useTexture(TITLE_REFLECTION_PATH);

  useEffect(() => {
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.minFilter = THREE.LinearMipmapLinearFilter;
    texture.magFilter = THREE.LinearFilter;
    texture.anisotropy = anisotropy;
    texture.needsUpdate = true;
    journeyManager.setTitleReady(true);
  }, [texture, anisotropy]);

  useFrame(({size,camera}, delta) => {
    if (!groupRef.current || !meshRef.current || !materialRef.current) return;
    const dt = Math.min(delta, 0.1);

    const { phase } = phaseInfoRef.current;
    const journeyPhase = journeyManager.phase;

    let targetOpacity = 0;
    const portrait = size.height > size.width;
    // Build a camera-facing virtual sign in the water mirror. Its anchor
    // is in viewport coordinates, independent of the harbour's world size.
    const distance=370;
    const halfHeight=distance*Math.tan(THREE.MathUtils.degToRad((camera as THREE.PerspectiveCamera).fov*.5));
    const halfWidth=halfHeight*size.width/size.height;
    const targetScale=halfWidth*(portrait?1.39:.81)/WIDTH;
    if (tier === "lite") {
      meshRef.current.userData.shouldReflect = false;
      meshRef.current.visible = false;
      opacityRef.current = 0;
      return;
    }

    const sailing = sailingProgressRef ? sailingProgressRef.current : 0;
    const cycle = ((sailing % 1.0) + 1.0) % 1.0;
    const distFromHero = Math.min(cycle, 1.0 - cycle);

    // Strictly prevent ghost "ANVESH" title reflection while sailing across open sea
    if (
      journeyPhase === JourneyPhase.ASSEMBLY ||
      journeyPhase === JourneyPhase.MAIN_MENU
    ) {
      targetOpacity = 1.0;
    } else if (journeyPhase === JourneyPhase.DEPARTURE) {
      targetOpacity = THREE.MathUtils.smoothstep(Math.max(0, 1 - distFromHero * 52.0), 0, 1);
    } else if (
      (journeyPhase === JourneyPhase.EXPLORING || journeyPhase === JourneyPhase.FREE_ROAM) &&
      distFromHero < 0.012
    ) {
      targetOpacity = THREE.MathUtils.smoothstep(1 - distFromHero / 0.012, 0, 1) * 0.85;
    }

    opacityRef.current =
      journeyPhase === JourneyPhase.EXPLORING && distFromHero >= 0.012
        ? 0
        : THREE.MathUtils.damp(opacityRef.current, targetOpacity, 4.5, dt);
    const isVis = opacityRef.current > 0.01;
    // Keep mesh hidden from main camera so wide/portrait FOV never shows sky plane directly;
    // OceanSystem toggles visibility strictly inside Water's mirror reflection pass.
    meshRef.current.userData.shouldReflect = isVis;
    meshRef.current.visible = false;

    if (!isVis) return;

    const group=groupRef.current;
    group.position.set(halfWidth*(portrait?-.225:-.105),-halfHeight*(portrait?.275:.48),-distance)
      .applyQuaternion(camera.quaternion).add(camera.position);
    group.position.y=-6-group.position.y;
    const q=camera.quaternion;
    group.quaternion.set(-q.x,q.y,-q.z,q.w);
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
      position={[-3, 79.06, -301]}
      rotation={[0.95, 0, 0.06]}
      scale={[1, -1, 1]}
    >
      <mesh ref={meshRef} name="ReflectionTitleMesh" visible={false} renderOrder={1000}>
        <planeGeometry args={[WIDTH, HEIGHT]} />
        <meshBasicMaterial
          ref={materialRef}
          map={texture}
          transparent
          opacity={0}
          depthTest={false}
          depthWrite={false}
          side={THREE.DoubleSide}
          toneMapped={false}
          color={TITLE_COLOR}
          onBeforeCompile={shader => {
            shader.fragmentShader = shader.fragmentShader.replace("#include <map_fragment>", `
              #include <map_fragment>
              float rim = texture2D(map, vMapUv + vec2(.002,-.008)).a;
              diffuseColor.rgb *= mix(vec3(.67,.8,.92),vec3(1.23),rim);
            `);
          }}
        />
      </mesh>
    </group>
  );
}
