"use client";

import React, { useRef, useMemo, useEffect, MutableRefObject } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { PhaseInfo, WorldPhase } from "./WorldPhase";
import { journeyManager } from "./JourneyManager";

export const GLOBE_RADIUS = 8;

const ATM_COLOR = new THREE.Color(0.18, 0.55, 1.0);
const HALO_COLOR = new THREE.Color(0.05, 0.18, 0.6);

const GLOBE_VERT = `
  varying vec2 vUv;
  varying vec3 vNormal;
  void main() {
    vUv = uv;
    vNormal = normalize(normalMatrix * normal);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const GLOBE_FRAG = `
  uniform sampler2D uMap;
  uniform float uOpacity;
  varying vec2 vUv;
  varying vec3 vNormal;

  void main() {
    vec3 col = texture2D(uMap, vUv).rgb * 1.18;
    float rim = pow(1.0 - max(0.0, dot(vNormal, vec3(0.0, 0.0, 1.0))), 2.4);
    col = mix(col, vec3(0.22, 0.58, 1.0), rim * 0.52);
    float spec = pow(max(0.0, dot(vNormal, normalize(vec3(0.6, 0.5, 0.8)))), 28.0);
    col += spec * 0.25;
    gl_FragColor = vec4(col, uOpacity);
  }
`;

export function GlobeSystem({
  phaseInfoRef,
  segments = [64, 32],
  anisotropy = 4,
}: {
  phaseInfoRef: MutableRefObject<PhaseInfo>;
  segments?: [number, number];
  anisotropy?: number;
}) {
  const groupRef = useRef<THREE.Group>(null);
  const matRef = useRef<THREE.ShaderMaterial>(null);
  const atmRef = useRef<THREE.Mesh>(null);
  const haloRef = useRef<THREE.Mesh>(null);
  const worldMapRef = useRef<THREE.Texture | null>(null);

  const fallbackTex = useMemo(() => {
    const tex = new THREE.DataTexture(new Uint8Array([8, 28, 72, 255]), 1, 1, THREE.RGBAFormat);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    return tex;
  }, []);

  const uniforms = useMemo(
    () => ({
      uMap: { value: fallbackTex as THREE.Texture },
      uOpacity: { value: 1.0 },
    }),
    [fallbackTex]
  );

  useEffect(() => {
    let cancelled = false;
    let loadedTex: THREE.Texture | null = null;
    const loader = new THREE.TextureLoader();

    loader.load(
      "/images/optimized/world-map-v1.webp",
      (tex) => {
        if (cancelled) {
          tex.dispose();
          return;
        }
        tex.colorSpace = THREE.SRGBColorSpace;
        tex.minFilter = THREE.LinearMipmapLinearFilter;
        tex.magFilter = THREE.LinearFilter;
        tex.anisotropy = anisotropy;
        tex.needsUpdate = true;
        loadedTex = tex;
        worldMapRef.current = tex;
        uniforms.uMap.value = tex;
        journeyManager.setEarthReady(true, false);
      },
      undefined,
      (err) => {
        if (cancelled) return;
        console.error("[GlobeSystem] Failed to load earth texture:", err);
        worldMapRef.current = fallbackTex;
        uniforms.uMap.value = fallbackTex;
        journeyManager.setEarthReady(true, true);
      }
    );

    return () => {
      cancelled = true;
      if (loadedTex) {
        loadedTex.dispose();
      }
      fallbackTex.dispose();
      journeyManager.setEarthReady(false, false);
    };
  }, [uniforms, fallbackTex, anisotropy]);

  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.1);
    const { phase } = phaseInfoRef.current;

    if (!groupRef.current) return;

    const isPhaseVisible =
      phase === WorldPhase.SPACE ||
      phase === WorldPhase.HIGH_ATMOSPHERE ||
      phase === WorldPhase.WHITEOUT;
    const isVisible = isPhaseVisible && Boolean(worldMapRef.current);
    groupRef.current.visible = isVisible;

    if (!isVisible) return;

    if (matRef.current) {
      matRef.current.uniforms.uOpacity.value = THREE.MathUtils.damp(
        matRef.current.uniforms.uOpacity.value,
        1.0,
        5.0,
        dt
      );
    }

    if (atmRef.current) {
      const mat = atmRef.current.material as THREE.MeshBasicMaterial;
      mat.opacity = THREE.MathUtils.damp(mat.opacity, 0.4, 5.0, dt);
    }

    if (haloRef.current) {
      const mat = haloRef.current.material as THREE.MeshBasicMaterial;
      mat.opacity = THREE.MathUtils.damp(mat.opacity, 0.08, 5.0, dt);
    }
  });

  return (
    <group ref={groupRef} visible={false}>
      <mesh>
        <sphereGeometry args={[GLOBE_RADIUS, segments[0], segments[1]]} />
        <shaderMaterial
          ref={matRef}
          vertexShader={GLOBE_VERT}
          fragmentShader={GLOBE_FRAG}
          uniforms={uniforms}
          transparent
        />
      </mesh>
      <mesh ref={atmRef} scale={1.07}>
        <sphereGeometry args={[GLOBE_RADIUS, 40, 32]} />
        <meshBasicMaterial
          color={ATM_COLOR}
          transparent
          opacity={0.4}
          side={THREE.BackSide}
          depthWrite={false}
          blending={THREE.AdditiveBlending}
        />
      </mesh>
      <mesh ref={haloRef} scale={1.15}>
        <sphereGeometry args={[GLOBE_RADIUS, 28, 24]} />
        <meshBasicMaterial
          color={HALO_COLOR}
          transparent
          opacity={0.08}
          side={THREE.BackSide}
          depthWrite={false}
          blending={THREE.AdditiveBlending}
        />
      </mesh>
    </group>
  );
}
