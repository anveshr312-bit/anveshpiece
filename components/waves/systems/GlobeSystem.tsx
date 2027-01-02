"use client";
import { assetPath } from "@/lib/assetPath";

import React, { useRef, useMemo, useEffect, MutableRefObject } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { PhaseInfo, WorldPhase } from "./WorldPhase";
import { journeyManager } from "./JourneyManager";

export const GLOBE_RADIUS = 8;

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
  uniform float uOrbit;
  float hash(vec2 p) { return fract(sin(dot(p,vec2(41.3,289.1)))*43758.54); }
  float mist(vec2 p) {
    vec2 i=floor(p), f=fract(p);
    f=f*f*(3.-2.*f);
    return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),
               mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);
  }
  uniform float uOpacity;
  varying vec2 vUv;
  varying vec3 vNormal;

  void main() {
    vec3 n = normalize(vNormal);
    vec3 sun = normalize(vec3(-0.82, 0.42, 0.36 + .09*sin(uOrbit)));
    float light = smoothstep(-0.18, 0.68, dot(n, sun));
    float rim = pow(1.0 - clamp(n.z, 0.0, 1.0), 3.1);
    vec3 col = texture2D(uMap, vUv, smoothstep(.0008,.003,length(fwidth(vUv))) * .95).rgb * mix(0.24, 1.58, light);
    col += vec3(0.095, 0.34, 0.73) * rim * (0.3 + light);
    vec2 p = vec2(n.x+uOrbit*.023,n.y)*vec2(9.,17.);
    float cloud = mist(p+mist(p*.8))*.68 + mist(p*3.5)*.32;
    col = mix(col,vec3(.97,.96,1.),smoothstep(.54,.86,cloud)*.105*light*(1.-smoothstep(.16,.54,max(col.r,col.g))));
    float mu = max(dot(n,sun),0.);
    col += rim*(vec3(.12,.36,.85)*(1.+mu*mu)+vec3(1.,.67,.33)*pow(mu,8.));
    gl_FragColor = vec4(col, uOpacity);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

export function GlobeSystem({
  phaseInfoRef,
  reducedMotion,
  segments = [64, 32],
  anisotropy = 4,
}: {
  phaseInfoRef: MutableRefObject<PhaseInfo>;
  reducedMotion: boolean;
  segments?: [number, number];
  anisotropy?: number;
}) {
  const groupRef = useRef<THREE.Group>(null);
  const matRef = useRef<THREE.ShaderMaterial>(null);
  const worldMapRef = useRef<THREE.Texture | null>(null);

  const fallbackTex = useMemo(() => {
    const tex = new THREE.DataTexture(new Uint8Array([8, 28, 72, 255]), 1, 1, THREE.RGBAFormat);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    return tex;
  }, []);

  const uniforms = useMemo(
    () => ({
      uOrbit: { value: 0 },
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
      assetPath("/images/optimized/world-map-v1.webp"),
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

    if (!reducedMotion) uniforms.uOrbit.value += dt;
    if (matRef.current) {
      matRef.current.uniforms.uOpacity.value = THREE.MathUtils.damp(
        matRef.current.uniforms.uOpacity.value,
        1.0,
        5.0,
        dt
      );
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
    </group>
  );
}
