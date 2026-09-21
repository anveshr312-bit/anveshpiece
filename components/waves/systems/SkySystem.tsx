"use client";

import React, { useRef, useMemo, MutableRefObject } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { PhaseInfo, WorldPhase, isPhaseAtLeast } from "./WorldPhase";

// ─── DAY SKY DOME ────────────────────────────────────────────────────────────
const SKY_VERT = `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const SKY_FRAG = `
  varying vec2 vUv;
  uniform float uOpacity;
  void main() {
    vec3 horizon = vec3(0.29, 0.78, 0.98);
    vec3 mid     = vec3(0.10, 0.55, 0.95);
    vec3 zenith  = vec3(0.01, 0.28, 0.75);
    
    // Convert 0-1 UV into a 0-1 range from equator (0) to pole (1)
    // This perfectly mirrors the sky gradient to the bottom half of the sphere!
    float h = abs(vUv.y - 0.5) * 2.0; 
    
    vec3 col = mix(horizon, mid, smoothstep(0.0, 0.4, h));
    col = mix(col, zenith, smoothstep(0.4, 1.0, h));
    
    gl_FragColor = vec4(col, uOpacity);
  }
`;

function DaySky({ phaseInfoRef }: { phaseInfoRef: MutableRefObject<PhaseInfo> }) {
  const meshRef = useRef<THREE.Mesh>(null);
  const matRef = useRef<THREE.ShaderMaterial>(null);
  const uniforms = useMemo(() => ({ uOpacity: { value: 0 } }), []);
  const { camera } = useThree();

  useFrame(() => {
    if (!matRef.current || !meshRef.current) return;

    const { phase, phaseProgress } = phaseInfoRef.current;

    let targetOpacity = 0;
    if (phase === WorldPhase.WHITEOUT) {
      // Only start fading in after 50% of the whiteout phase, when clouds are dense
      // enough to hide the transition behind the globe.
      if (phaseProgress > 0.5) {
        targetOpacity = (phaseProgress - 0.5) * 2; // Scales 0 to 1 over the second half
      }
    } else if (isPhaseAtLeast(phase, WorldPhase.BREAKTHROUGH)) {
      targetOpacity = 1;
    }

    uniforms.uOpacity.value = THREE.MathUtils.lerp(uniforms.uOpacity.value, targetOpacity, 0.08);
    meshRef.current.visible = uniforms.uOpacity.value > 0.01;

    // Always keep sky dome centered on camera
    meshRef.current.position.copy(camera.position);
  });

  return (
    <mesh ref={meshRef} scale={5000} renderOrder={-1} frustumCulled={false}>
      <sphereGeometry args={[1, 32, 32]} />
      <shaderMaterial
        ref={matRef}
        vertexShader={SKY_VERT}
        fragmentShader={SKY_FRAG}
        uniforms={uniforms}
        side={THREE.BackSide}
        transparent
        depthWrite={false}
      />
    </mesh>
  );
}

// ─── STAR FIELD ──────────────────────────────────────────────────────────────
function StarField({ phaseInfoRef }: { phaseInfoRef: MutableRefObject<PhaseInfo> }) {
  const pointsRef = useRef<THREE.Points>(null);
  const matRef = useRef<THREE.PointsMaterial>(null);

  const geo = useMemo(() => {
    const g = new THREE.BufferGeometry();
    const pos = new Float32Array(5000 * 3);
    for (let i = 0; i < 5000 * 3; i += 3) {
      const phi = Math.random() * 2 * Math.PI;
      const theta = Math.acos(2 * Math.random() - 1);
      const r = 200 + Math.random() * 100;
      pos[i] = r * Math.sin(theta) * Math.cos(phi);
      pos[i + 1] = r * Math.sin(theta) * Math.sin(phi);
      pos[i + 2] = r * Math.cos(theta);
    }
    g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    return g;
  }, []);

  useFrame(() => {
    if (!matRef.current || !pointsRef.current) return;

    const { phase, phaseProgress } = phaseInfoRef.current;

    // Stars visible during SPACE and HIGH_ATMOSPHERE, fading during HIGH_ATMOSPHERE.
    // Binary invisible at WHITEOUT.
    if (phase === WorldPhase.SPACE) {
      pointsRef.current.visible = true;
      matRef.current.opacity = THREE.MathUtils.lerp(matRef.current.opacity, 1, 0.04);
    } else if (phase === WorldPhase.HIGH_ATMOSPHERE) {
      pointsRef.current.visible = true;
      const target = 1 - phaseProgress;
      matRef.current.opacity = THREE.MathUtils.lerp(matRef.current.opacity, target, 0.04);
    } else {
      pointsRef.current.visible = false;
      matRef.current.opacity = 0;
    }
  });

  return (
    <points ref={pointsRef} geometry={geo}>
      <pointsMaterial
        ref={matRef}
        size={0.6} color="white" sizeAttenuation transparent opacity={1}
      />
    </points>
  );
}

// ─── SKY SYSTEM ──────────────────────────────────────────────────────────────
export function SkySystem({ phaseInfoRef }: { phaseInfoRef: MutableRefObject<PhaseInfo> }) {
  return (
    <>
      <StarField phaseInfoRef={phaseInfoRef} />
      <DaySky phaseInfoRef={phaseInfoRef} />
    </>
  );
}
