"use client";

import React, { useRef, useMemo, useEffect, MutableRefObject } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { PhaseInfo, WorldPhase, isPhaseAtLeast } from "./WorldPhase";

import { journeyManager } from "./JourneyManager";
import { ports } from "./WorldTrajectory";
import { daylight } from "./EnvironmentController";

const SKY_VERT = `
  varying vec3 vDirection;
  varying vec2 vUv;
  void main() {
    vDirection = position;
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

// Calibrated for ACESFilmicToneMapping + sRGB output:
// rich daytime maritime sky that gives water Fresnel clean azure/cobalt tones.
const SKY_FRAG = `
  varying vec2 vUv;
  varying vec3 vDirection;
  uniform vec3 uSun, uHorizon;
  uniform float uSunset, uShafts;
  uniform float uOpacity;
  void main() {
    vec3 horizon = uHorizon;
    vec3 mid     = vec3(0.09, 0.45, 0.85);
    vec3 zenith  = vec3(0.02, 0.21, 0.58);

    float h = abs(vUv.y - 0.5) * 2.0;

    mid = mix(mid,vec3(.51,.27,.34),uSunset);
    zenith = mix(zenith,vec3(.095,.09,.26),uSunset);
    vec3 col = mix(horizon, mid, smoothstep(0.0, 0.068, h));
    col = mix(col, zenith, smoothstep(0.068, 0.52, h));

    vec3 view = normalize(vDirection);
    float d = length(view-uSun);
    float sun = 1.-smoothstep(.021,.024,d);
    col += uSunset * vec3(1.,.6,.22)*(3.*sun + .68*exp(-12.*d));

    // A soft shaft fans out below each break in the cloud cover.
    if (uShafts > .001 && d < .52) {
      float x = dot(view, normalize(cross(uSun,vec3(0.,1.,0.))));
      float y = view.y-uSun.y;
      float shafts = exp(-550.*pow(abs(x+.14-.54*y),2.))
        + .65*exp(-850.*pow(abs(x+.055-.32*y),2.))
        + .8*exp(-490.*pow(abs(x-.12+.55*y),2.));
      col += vec3(.26,.18,.08)*shafts*uShafts*(1.-smoothstep(.04,.32,d));
    }

    gl_FragColor = vec4(col, uOpacity);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

function DaySky({ phaseInfoRef, rays }: { phaseInfoRef: MutableRefObject<PhaseInfo>; rays:boolean }) {
  const meshRef = useRef<THREE.Mesh>(null);
  const matRef = useRef<THREE.ShaderMaterial>(null);
  const uniforms = useMemo(() => ({ uOpacity: { value: 0 }, uSun: daylight.direction, uHorizon: daylight.horizon, uSunset: daylight.sunset, uShafts: { value: 0 } }), []);
  const { camera } = useThree();

  useEffect(() => {
    const mesh = meshRef.current;
    return () => {
      mesh?.geometry?.dispose();
      matRef.current?.dispose();
    };
  }, []);

  useFrame((_, delta) => {
    if (!matRef.current || !meshRef.current) return;
    const dt = Math.min(delta, 0.1);
    const { phase, phaseProgress } = phaseInfoRef.current;

    const progress = THREE.MathUtils.euclideanModulo(journeyManager.sailingProgress,1);
    const nearPort = rays && ports.some(p => Math.abs(p.mid-progress)<.056);
    uniforms.uShafts.value = rays ? THREE.MathUtils.damp(uniforms.uShafts.value,
      nearPort ? THREE.MathUtils.smoothstep(daylight.sunset.value,.82,1) : 0,4,dt) : 0;
    let targetOpacity = 0;
    if (phase === WorldPhase.WHITEOUT) {
      if (phaseProgress > 0.5) {
        targetOpacity = (phaseProgress - 0.5) * 2;
      }
    } else if (isPhaseAtLeast(phase, WorldPhase.BREAKTHROUGH)) {
      targetOpacity = 1;
    }

    uniforms.uOpacity.value = THREE.MathUtils.damp(uniforms.uOpacity.value, targetOpacity, 5.0, dt);
    const isVis = uniforms.uOpacity.value > 0.01;
    meshRef.current.visible = isVis;

    if (isVis) {
      meshRef.current.position.copy(camera.position);
      meshRef.current.scale.setScalar((camera as THREE.PerspectiveCamera).far * .85);
    }
  });

  return (
    <mesh ref={meshRef} scale={5000} renderOrder={-1} frustumCulled={false}>
      <sphereGeometry args={[1, 24, 24]} />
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

function StarField({
  phaseInfoRef,
  count = 2800,
}: {
  phaseInfoRef: MutableRefObject<PhaseInfo>;
  count?: number;
}) {
  const pointsRef = useRef<THREE.Points>(null);
  const matRef = useRef<THREE.PointsMaterial>(null);

  const geo = useMemo(() => {
    const g = new THREE.BufferGeometry();
    const pos = new Float32Array(count * 3);
    for (let i = 0; i < count * 3; i += 3) {
      const phi = Math.random() * 2 * Math.PI;
      const theta = Math.acos(2 * Math.random() - 1);
      const r = 200 + Math.random() * 100;
      pos[i] = r * Math.sin(theta) * Math.cos(phi);
      pos[i + 1] = r * Math.sin(theta) * Math.sin(phi);
      pos[i + 2] = r * Math.cos(theta);
    }
    g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    return g;
  }, [count]);

  useEffect(() => {
    return () => {
      geo.dispose();
      matRef.current?.dispose();
    };
  }, [geo]);

  useFrame((_, delta) => {
    if (!matRef.current || !pointsRef.current) return;
    pointsRef.current.rotation.y += delta * .004;
    const dt = Math.min(delta, 0.1);
    const { phase, phaseProgress } = phaseInfoRef.current;

    if (phase === WorldPhase.SPACE) {
      pointsRef.current.visible = true;
      matRef.current.opacity = THREE.MathUtils.damp(matRef.current.opacity, 1, 3.0, dt);
    } else if (phase === WorldPhase.HIGH_ATMOSPHERE) {
      pointsRef.current.visible = true;
      const target = 1 - phaseProgress;
      matRef.current.opacity = THREE.MathUtils.damp(matRef.current.opacity, target, 3.0, dt);
    } else {
      pointsRef.current.visible = false;
      matRef.current.opacity = 0;
    }
  });

  return (
    <points ref={pointsRef} geometry={geo}>
      <pointsMaterial
        ref={matRef}
        size={0.65}
        color="white"
        sizeAttenuation
        transparent
        opacity={1}
      />
    </points>
  );
}

export function SkySystem({
  phaseInfoRef,
  rays, starsCount = 2800,
}: {
  phaseInfoRef: MutableRefObject<PhaseInfo>;
  rays:boolean;
  starsCount?: number;
}) {
  return (
    <>
      <StarField phaseInfoRef={phaseInfoRef} count={starsCount} />
      <DaySky rays={rays} phaseInfoRef={phaseInfoRef} />
    </>
  );
}
