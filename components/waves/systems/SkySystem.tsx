"use client";

import React, { useRef, useMemo, useEffect, MutableRefObject } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { PhaseInfo, WorldPhase, isPhaseAtLeast } from "./WorldPhase";

import { journeyManager } from "./JourneyManager";
import { ports } from "./WorldTrajectory";
import { daylight } from "./EnvironmentController";

// Bake two bands of billows once. The red channel holds light and alpha holds
// coverage, so a change of sun angle never requires rebuilding the panorama.
function cloudBank() {
  const canvas = document.createElement("canvas");
  canvas.width = 4096;
  canvas.height = 160;
  const ctx = canvas.getContext("2d")!;
  let state = 704;
  const random = () => ((state = Math.imul(1664525,state)+1013904223 >>> 0) / 4294967296);
  for (let band = 0; band < 2; band++) {
    for (let i = 0; i < 34; i++) {
      const x = (i+random())*canvas.width/34;
      const base = 154 - band*8 - random()*13;
      const size = (band ? 16 : 9) + random()**2 * (band ? 59 : 30);
      for (let j = -4; j <= 4; j++) {
        const radius = size * (.36+random()*.48) * (1-Math.abs(j)*.14);
        const y = base - radius*(.58+random()*.44) - 3*random();
        const width = (1.28+random()*.35)*radius;
        for (const wrap of [-canvas.width,0,canvas.width]) {
          const cx = x + j*size*.44 + wrap;
          if (cx < -2*radius || cx>canvas.width+2*radius) continue;
          const gradient = ctx.createLinearGradient(cx,y-radius,cx,base);
          gradient.addColorStop(0,"#ffffff");
          gradient.addColorStop(.15,"#dcdcdc");
          gradient.addColorStop(.65,"#999999");
          gradient.addColorStop(1,"#474747");
          ctx.fillStyle = gradient;
          ctx.beginPath();
          ctx.ellipse(cx,y,width,radius,0,0,2*Math.PI);
          ctx.fill();
        }
      }
    }
  }
  const bank = new THREE.CanvasTexture(canvas);
  bank.wrapS = THREE.RepeatWrapping;
  // Prevent mipmap selection seam where atan(view.z, view.x) wraps across -PI/+PI
  bank.generateMipmaps = false;
  bank.minFilter = THREE.LinearFilter;
  bank.magFilter = THREE.LinearFilter;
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

// Calibrated for ACESFilmicToneMapping + sRGB output:
// Natural photographic maritime sky with procedural multi-octave billowing cumulus & cirrus wisps
// (replaces hard circular cartoon ellipse blobs) + sunlit silver-warm rim & horizon haze separation.
const SKY_FRAG = `
  varying vec2 vUv;
  varying vec3 vDirection;
  uniform vec3 uSun, uHorizon;
  uniform float uSunset, uShafts, uDrift;
  uniform sampler2D uBank;
  uniform float uOpacity;

  float hash21(vec2 p) {
    p = fract(p * vec2(123.34, 456.21));
    p += dot(p, p + 45.32);
    return fract(p.x * p.y);
  }
  float vnoise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(hash21(i), hash21(i + vec2(1.0, 0.0)), f.x),
      mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), f.x),
      f.y
    );
  }
  float fbm(vec2 p) {
    float v = 0.0;
    float a = 0.5;
    mat2 rot = mat2(0.80, -0.60, 0.60, 0.80);
    for (int i = 0; i < 4; i++) {
      v += a * vnoise(p);
      p = rot * p * 2.06 + vec2(13.7, 7.1);
      a *= 0.5;
    }
    return v;
  }

  void main() {
    vec3 horizon = uHorizon;
    vec3 mid     = vec3(0.042, 0.195, 0.44);
    vec3 zenith  = vec3(0.011, 0.078, 0.26);

    float h = abs(vUv.y - 0.5) * 2.0;

    mid = mix(mid, vec3(0.28, 0.14, 0.22), uSunset);
    zenith = mix(zenith, vec3(0.048, 0.048, 0.15), uSunset);
    vec3 col = mix(horizon, mid, smoothstep(0.0, 0.11, h));
    col = mix(col, zenith, smoothstep(0.11, 0.58, h));

    vec3 view = normalize(vDirection);
    float d = length(view - uSun);
    float sunDot = max(dot(view, uSun), 0.0);

    // Restrained atmospheric Mie scattering glow toward sun side
    col += mix(vec3(0.32, 0.42, 0.54), vec3(0.75, 0.36, 0.14), uSunset)
      * (0.11 * pow(sunDot, 5.0) + 0.26 * pow(sunDot, 32.0));

    // Crisp, volumetric maritime cumulus banks (dark slate undersides + sunlit cream crests)
    if (view.y > 0.004 && view.y < 0.44) {
      float invY = 1.0 / (view.y + 0.11);
      vec2 cp = view.xz * invY;

      vec2 p1 = cp * 0.72 + vec2(uDrift * 18.0, -uDrift * 6.0);
      float baseShape = fbm(p1);
      float detail = fbm(p1 * 2.5 + vec2(4.2, -1.7));
      float density = baseShape * 0.72 + detail * 0.32;
      float bankMask = smoothstep(0.515, 0.675, density);
      float altFade = smoothstep(0.008, 0.06, view.y) * (1.0 - smoothstep(0.17, 0.36, view.y));
      float cover = bankMask * altFade;

      // Stronger directional self-shadowing gives clouds unmistakable 3D volume
      float litSample = fbm(p1 + normalize(uSun.xz) * 0.14);
      float selfLight = clamp(0.36 + (baseShape - litSample) * 4.2 + smoothstep(0.02, 0.24, view.y) * 0.75, 0.0, 1.0);
      float silverRim = pow(sunDot, 7.0) * (1.0 - bankMask * 0.38) * 0.48;

      vec3 cShade = mix(vec3(0.14, 0.24, 0.39), vec3(0.17, 0.10, 0.17), uSunset);
      vec3 cLit   = mix(vec3(0.84, 0.83, 0.79), vec3(1.06, 0.62, 0.36), uSunset);
      vec3 cloudCol = mix(cShade, cLit, selfLight) + cLit * silverRim;

      // Smooth horizon atmospheric melt
      cloudCol = mix(horizon, cloudCol, smoothstep(0.006, 0.075, view.y));
      col = mix(col, cloudCol, cover * 0.92);

      // Delicate high-altitude cirrus wisps
      vec2 p2 = cp * vec2(0.26, 0.76) + vec2(uDrift * 28.0 + 9.1, 3.3);
      float cirrus = smoothstep(0.58, 0.82, fbm(p2)) * smoothstep(0.09, 0.20, view.y) * (1.0 - smoothstep(0.28, 0.42, view.y));
      col = mix(col, mix(vec3(0.68, 0.74, 0.80), vec3(0.88, 0.62, 0.42), uSunset), cirrus * 0.20);
    }

    // Crisp sun disc + subtle horizontal anamorphic lens flare sheen (#86)
    float sun = 1.0 - smoothstep(0.016, 0.021, d);
    float dxSun = abs(dot(view - uSun, normalize(cross(uSun, vec3(0.0, 1.0, 0.0)))));
    float dySun = abs(view.y - uSun.y);
    float lensStreak = exp(-dySun * 110.0) * exp(-dxSun * 4.5) * mix(0.14, 0.34, uSunset);
    col += mix(vec3(1.0, 0.94, 0.82), vec3(1.0, 0.58, 0.22), uSunset)
      * (mix(1.4, 3.0, uSunset) * sun + mix(0.22, 0.58, uSunset) * exp(-13.0 * d) + lensStreak);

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
  const uniforms = useMemo(() => ({ uBank: {value: cloudBank()}, uDrift:{value:0}, uOpacity: { value: 0 }, uSun: daylight.direction, uHorizon: daylight.horizon, uSunset: daylight.sunset, uShafts: { value: 0 } }), []);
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
