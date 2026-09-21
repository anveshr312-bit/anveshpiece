"use client";

import React, { useRef, useMemo, MutableRefObject } from "react";
import { useFrame } from "@react-three/fiber";
import { useTexture } from "@react-three/drei";
import * as THREE from "three";
import { PhaseInfo, WorldPhase } from "./WorldPhase";
import { journeyManager } from "./JourneyManager";

export const GLOBE_RADIUS = 8;

// ─── SHADERS ─────────────────────────────────────────────────────────────────
const GLOBE_VERT = `
  varying vec2 vUv; varying vec3 vNormal; varying vec3 vWorldNormal;
  void main(){
    vUv=uv; vNormal=normalize(normalMatrix*normal);
    vWorldNormal=normalize((modelMatrix*vec4(normal,0.0)).xyz);
    gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);
  }
`;

const GLOBE_FRAG = `
  uniform sampler2D uMap;
  uniform float uTime;
  uniform float uOpacity;
  varying vec2 vUv;
  varying vec3 vNormal;
  varying vec3 vWorldNormal;

  void main(){
    vec3 col = texture2D(uMap, vUv).rgb;
    float rim = pow(1.0 - max(0.0, dot(vNormal, vec3(0,0,1))), 2.5);
    col = mix(col, vec3(0.22, 0.58, 1.0), rim * 0.55);
    float spec = pow(max(0.0, dot(vNormal, normalize(vec3(0.6, 0.5, 0.8)))), 30.0);
    col += spec * 0.3;
    gl_FragColor = vec4(col, uOpacity);
  }
`;

// ─── GLOBE SYSTEM ────────────────────────────────────────────────────────────
export function GlobeSystem({
  phaseInfoRef,
}: {
  phaseInfoRef: MutableRefObject<PhaseInfo>;
}) {
  const groupRef = useRef<THREE.Group>(null);
  const matRef = useRef<THREE.ShaderMaterial>(null);
  const atmRef = useRef<THREE.Mesh>(null);
  const haloRef = useRef<THREE.Mesh>(null);

  const worldMapRef = useRef<THREE.Texture | null>(null);
  const [worldMap, setWorldMap] = React.useState<THREE.Texture | null>(null);

  const uniforms = useMemo(() => ({
    uTime: { value: 0 },
    uMap: { value: null as THREE.Texture | null },
    uOpacity: { value: 1.0 },
  }), []);

  React.useEffect(() => {
    // Generate an internal fallback DataTexture for shader safety
    const fallback = new THREE.DataTexture(new Uint8Array([5, 20, 60, 255]), 1, 1, THREE.RGBAFormat);
    fallback.needsUpdate = true;
    uniforms.uMap.value = fallback;
    if (matRef.current) matRef.current.needsUpdate = true;

    new THREE.TextureLoader().load(
      "/images/one-piece-world-map.webp",
      (tex) => {
        tex.colorSpace = THREE.SRGBColorSpace;
        tex.minFilter = THREE.LinearMipmapLinearFilter;
        tex.magFilter = THREE.LinearFilter;
        tex.anisotropy = 4;
        tex.needsUpdate = true;
        worldMapRef.current = tex;
        uniforms.uMap.value = tex;
        if (matRef.current) {
          matRef.current.uniformsNeedUpdate = true;
          matRef.current.needsUpdate = true;
        }
        setWorldMap(tex);
        journeyManager.setEarthReady(true);
      },
      undefined,
      (err) => {
        console.error("[GlobeSystem] Failed to load earth texture:", err);
        worldMapRef.current = fallback;
        journeyManager.setEarthReady(true);
      }
    );

    return () => {
      journeyManager.setEarthReady(false);
    };
  }, [uniforms]);

  React.useEffect(() => {
    if (worldMap) {
      uniforms.uMap.value = worldMap;
      if (matRef.current) {
        matRef.current.uniformsNeedUpdate = true;
        matRef.current.needsUpdate = true;
      }
    }
  }, [worldMap, uniforms]);

  useFrame((_, delta) => {
    uniforms.uTime.value += delta;
    const { phase, phaseProgress } = phaseInfoRef.current;

    if (!groupRef.current) return;

    // Globe is only visible once the real texture is loaded and ready,
    // and stays visible through SPACE, HIGH_ATMOSPHERE and WHITEOUT.
    const isPhaseVisible = phase === WorldPhase.SPACE || phase === WorldPhase.HIGH_ATMOSPHERE || phase === WorldPhase.WHITEOUT;
    const isVisible = isPhaseVisible && Boolean(worldMapRef.current);
    groupRef.current.visible = isVisible;

    if (!isVisible) return;

    // Maintain full opacity. The globe doesn't need to fade out because 
    // the CloudWall will physically envelop the camera, creating a natural whiteout!
    const targetOpacity = 1.0;

    if (matRef.current) {
      matRef.current.uniforms.uOpacity.value = THREE.MathUtils.lerp(
        matRef.current.uniforms.uOpacity.value,
        targetOpacity,
        0.08,
      );
    }

    if (atmRef.current) {
      const mat = atmRef.current.material as THREE.MeshBasicMaterial;
      mat.opacity = THREE.MathUtils.lerp(mat.opacity, targetOpacity * 0.4, 0.08);
    }

    if (haloRef.current) {
      const mat = haloRef.current.material as THREE.MeshBasicMaterial;
      mat.opacity = THREE.MathUtils.lerp(mat.opacity, targetOpacity * 0.08, 0.08);
    }
  });

  return (
    <group ref={groupRef} visible={false}>
      <mesh>
        <sphereGeometry args={[GLOBE_RADIUS, 128, 64]} />
        <shaderMaterial
          ref={matRef}
          vertexShader={GLOBE_VERT}
          fragmentShader={GLOBE_FRAG}
          uniforms={uniforms}
          transparent
        />
      </mesh>
      {/* Atmosphere ring */}
      <mesh ref={atmRef} scale={1.07}>
        <sphereGeometry args={[GLOBE_RADIUS, 48, 48]} />
        <meshBasicMaterial
          color={new THREE.Color(0.18, 0.55, 1.0)}
          transparent opacity={0.4}
          side={THREE.BackSide} depthWrite={false}
          blending={THREE.AdditiveBlending}
        />
      </mesh>
      {/* Outer halo */}
      <mesh ref={haloRef} scale={1.15}>
        <sphereGeometry args={[GLOBE_RADIUS, 32, 32]} />
        <meshBasicMaterial
          color={new THREE.Color(0.05, 0.18, 0.60)}
          transparent opacity={0.08}
          side={THREE.BackSide} depthWrite={false}
          blending={THREE.AdditiveBlending}
        />
      </mesh>
    </group>
  );
}

// Removed useTexture.preload
