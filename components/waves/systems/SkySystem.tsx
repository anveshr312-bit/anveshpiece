"use client";

import React, { useRef, useMemo, useEffect, MutableRefObject } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { PhaseInfo, WorldPhase, isPhaseAtLeast } from "./WorldPhase";

import { journeyManager } from "./JourneyManager";
import { ports } from "./WorldTrajectory";
import { daylight } from "./EnvironmentController";

// Bake a seamless periodic FBM cumulus + cirrus panorama ONCE on mount (zero per-pixel FBM at runtime!)
// R = cumulus density, G = directional sunlit self-light bias, B = high-altitude cirrus mask
function cloudBank() {
  const W = 512;
  const H = 192;
  const data = new Uint8Array(W * H * 4);

  const hash = (ix: number, iy: number, px: number) => {
    const wx = ((ix % px) + px) % px;
    let n = (Math.imul(wx, 374761393) + Math.imul(iy, 668265263)) | 0;
    n = Math.imul(n ^ (n >>> 13), 1274126177);
    return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
  };
  const noiseP = (x: number, y: number, px: number) => {
    const ix = Math.floor(x), iy = Math.floor(y);
    const fx = x - ix, fy = y - iy;
    const ux = fx * fx * (3 - 2 * fx), uy = fy * fy * (3 - 2 * fy);
    const a = hash(ix, iy, px), b = hash(ix + 1, iy, px);
    const c = hash(ix, iy + 1, px), d = hash(ix + 1, iy + 1, px);
    return (a + (b - a) * ux) + ((c - a) + (a - b - c + d) * ux) * uy;
  };
  const fbmP = (u: number, v: number, baseX: number, baseY: number, seedY: number) => {
    let sum = 0, amp = 0.5, freq = 1;
    for (let o = 0; o < 4; o++) {
      sum += amp * noiseP(u * baseX * freq, v * baseY * freq + seedY * freq, baseX * freq);
      freq *= 2;
      amp *= 0.5;
    }
    return sum;
  };

  for (let y = 0; y < H; y++) {
    const v = (y + 0.5) / H;
    for (let x = 0; x < W; x++) {
      const u = (x + 0.5) / W;
      const base = fbmP(u, v, 9, 4, 3.1);
      const detail = fbmP(u, v, 18, 9, 17.7);
      // Center and expand contrast around 0.5 so billowing maritime cumulus banks read clearly
      const raw = base * 0.70 + detail * 0.30;
      const density = Math.max(0, Math.min(1, (raw - 0.30) / 0.42));
      const litS = fbmP((u + 0.014) % 1, Math.max(0, v - 0.032), 9, 4, 3.1);
      const relief = Math.max(0, Math.min(1, 0.5 + (base - litS) * 4.5));
      const cirrusRaw = fbmP(u, v, 6, 10, 41.3);
      const cirrus = Math.max(0, Math.min(1, (cirrusRaw - 0.36) / 0.38));
      const idx = (y * W + x) * 4;
      data[idx] = Math.round(density * 255);
      data[idx + 1] = Math.round(relief * 255);
      data[idx + 2] = Math.round(cirrus * 255);
      data[idx + 3] = 255;
    }
  }
  const bank = new THREE.DataTexture(data, W, H, THREE.RGBAFormat);
  bank.wrapS = THREE.RepeatWrapping;
  bank.wrapT = THREE.ClampToEdgeWrapping;
  bank.generateMipmaps = false;
  bank.minFilter = THREE.LinearFilter;
  bank.magFilter = THREE.LinearFilter;
  bank.needsUpdate = true;
  return bank;
}

const SKY_VERT = `
  varying vec3 vDirection;
  varying vec2 vUv;
  void main() {
    vDirection = position;
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

// Fast baked-panorama sky: 2 texture reads total instead of 16 octaves of per-pixel FBM noise.
// Preserves billowing maritime cumulus banks, sunlit rims, cirrus wisps & sunset grading.
const SKY_FRAG = `
  varying vec2 vUv;
  varying vec3 vDirection;
  uniform vec3 uSun, uHorizon;
  uniform float uSunset, uStorm, uLightning, uShafts, uDrift;
  uniform sampler2D uBank;
  uniform float uOpacity;

  void main() {
    vec3 horizon = uHorizon;
    vec3 mid     = vec3(0.042, 0.195, 0.44);
    vec3 zenith  = vec3(0.011, 0.078, 0.26);

    float h = abs(vUv.y - 0.5) * 2.0;

    mid = mix(mid, vec3(0.28, 0.14, 0.22), uSunset);
    zenith = mix(zenith, vec3(0.048, 0.048, 0.15), uSunset);
    // Localized storm brooding thunderheads in the Skypiea zone only
    mid = mix(mid, vec3(0.042, 0.062, 0.095), uStorm);
    zenith = mix(zenith, vec3(0.014, 0.022, 0.040), uStorm);
    vec3 col = mix(horizon, mid, smoothstep(0.0, 0.11, h));
    col = mix(col, zenith, smoothstep(0.11, 0.58, h));

    vec3 view = normalize(vDirection);
    float d = length(view - uSun);
    float sunDot = max(dot(view, uSun), 0.0);

    // Restrained atmospheric Mie scattering glow toward sun side (muted under storm cover)
    col += mix(vec3(0.32, 0.42, 0.54), vec3(0.75, 0.36, 0.14), uSunset)
      * (0.11 * pow(sunDot, 5.0) + 0.26 * pow(sunDot, 32.0)) * (1.0 - uStorm * 0.85);

    // Seamless periodic azimuth UV + elevation mapping (zero mipmap seam, 2 tex reads!)
    if (view.y > 0.004 && view.y < 0.46 + uStorm * 0.22) {
      float az = atan(view.z, view.x) * 0.15915494 + 0.5;
      float bandV = clamp(view.y * 2.35, 0.0, 1.0);
      vec3 cSample = texture2D(uBank, vec2(az + uDrift * (1.4 + uStorm * 2.5), bandV)).rgb;

      float density = cSample.r;
      float bankMask = smoothstep(mix(0.42, 0.18, uStorm), mix(0.68, 0.54, uStorm), density);
      float altFade = smoothstep(0.01, 0.065, view.y) * (1.0 - smoothstep(0.20 + uStorm * 0.22, 0.40 + uStorm * 0.26, view.y));
      float cover = bankMask * altFade;

      float selfLight = clamp(0.24 + cSample.g * 0.58 + smoothstep(0.02, 0.24, view.y) * 0.58, 0.0, 1.0);
      float silverRim = pow(sunDot, 7.0) * (1.0 - bankMask * 0.38) * 0.46 * (1.0 - uStorm * 0.85);

      vec3 cShade = mix(vec3(0.14, 0.24, 0.39), vec3(0.17, 0.10, 0.17), uSunset);
      vec3 cLit   = mix(vec3(0.84, 0.83, 0.79), vec3(1.06, 0.62, 0.36), uSunset);
      cShade = mix(cShade, vec3(0.028, 0.036, 0.056), uStorm);
      cLit   = mix(cLit, vec3(0.13, 0.16, 0.22) + vec3(0.42, 0.52, 0.68) * uLightning, uStorm);
      vec3 cloudCol = mix(cShade, cLit, selfLight) + cLit * silverRim;

      cloudCol = mix(horizon, cloudCol, smoothstep(0.008, 0.075, view.y));
      col = mix(col, cloudCol, cover * mix(0.90, 0.96, uStorm));

      // Delicate high-altitude cirrus wisps from baked B channel
      float cirrusSample = texture2D(uBank, vec2(az * 1.5 + uDrift * 2.1 + 0.37, clamp((view.y - 0.05) * 2.3, 0.0, 1.0))).b;
      float cirrus = smoothstep(0.44, 0.78, cirrusSample) * smoothstep(0.09, 0.20, view.y) * (1.0 - smoothstep(0.28, 0.44, view.y));
      col = mix(col, mix(vec3(0.68, 0.74, 0.80), vec3(0.88, 0.62, 0.42), uSunset), cirrus * 0.22 * (1.0 - uStorm));
    }

    // Distant sheet-lightning glow behind Skypiea thunderheads
    col += vec3(0.32, 0.40, 0.56) * uLightning * smoothstep(0.04, 0.38, view.y) * 0.42;

    // Crisp sun disc + subtle horizontal anamorphic lens flare sheen (#86)
    float sun = 1.0 - smoothstep(0.016, 0.021, d);
    float dxSun = abs(dot(view - uSun, normalize(cross(uSun, vec3(0.0, 1.0, 0.0)))));
    float dySun = abs(view.y - uSun.y);
    float lensStreak = exp(-dySun * 110.0) * exp(-dxSun * 4.5) * mix(0.14, 0.34, uSunset);
    col += mix(vec3(1.0, 0.94, 0.82), vec3(1.0, 0.58, 0.22), uSunset)
      * (mix(1.4, 3.0, uSunset) * sun + mix(0.22, 0.58, uSunset) * exp(-13.0 * d) + lensStreak) * (1.0 - uStorm * 0.92);

    // Soft atmospheric sun shafts during epic approaches
    if (uShafts > 0.001 && d < 0.52) {
      float x = dot(view, normalize(cross(uSun, vec3(0.0, 1.0, 0.0))));
      float y = view.y - uSun.y;
      float shafts = exp(-550.0 * pow(abs(x + 0.14 - 0.54 * y), 2.0))
        + 0.65 * exp(-850.0 * pow(abs(x + 0.055 - 0.32 * y), 2.0))
        + 0.8 * exp(-490.0 * pow(abs(x - 0.12 + 0.55 * y), 2.0));
      col += vec3(0.24, 0.17, 0.08) * shafts * uShafts * (1.0 - smoothstep(0.04, 0.32, d));
    }

    gl_FragColor = vec4(col, uOpacity);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

function DaySky({ phaseInfoRef, rays, still }: { still:boolean; phaseInfoRef: MutableRefObject<PhaseInfo>; rays:boolean }) {
  const meshRef = useRef<THREE.Mesh>(null);
  const matRef = useRef<THREE.ShaderMaterial>(null);
  const uniforms = useMemo(() => ({ uBank: {value: cloudBank()}, uDrift:{value:0}, uOpacity: { value: 0 }, uSun: daylight.direction, uHorizon: daylight.horizon, uSunset: daylight.sunset, uStorm: daylight.storm, uLightning: daylight.lightning, uShafts: { value: 0 } }), []);
  const { camera } = useThree();

  useEffect(() => {
    const mesh = meshRef.current;
    return () => {
      uniforms.uBank.value.dispose();
      mesh?.geometry?.dispose();
      matRef.current?.dispose();
    };
  }, []);

  useFrame((_, delta) => {
    if (!matRef.current || !meshRef.current) return;
    const dt = Math.min(delta, 0.1);
    const { phase, phaseProgress } = phaseInfoRef.current;

    const progress = THREE.MathUtils.euclideanModulo(journeyManager.sailingProgress,1);
    if(!still) uniforms.uDrift.value += dt * .0014;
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
  still, rays, starsCount = 2800,
}: {
  phaseInfoRef: MutableRefObject<PhaseInfo>;
  rays:boolean;
  still:boolean;
  starsCount?: number;
}) {
  return (
    <>
      <StarField phaseInfoRef={phaseInfoRef} count={starsCount} />
      <DaySky still={still} rays={rays} phaseInfoRef={phaseInfoRef} />
    </>
  );
}
