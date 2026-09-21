"use client";

/**
 * GlobeIntro — Google Earth-style scroll-driven zoom-in (v2)
 *
 * Key fixes vs v1:
 *  - Clouds are a SHADER on a sphere shell (not floating drei sprites)
 *    → they are painted on the globe surface, rotate with it, never visible in space alone
 *  - Progress is stored in a ref so useFrame closures always read the latest value
 *  - Camera easing is smooth and reversible
 *
 * Scroll phases:
 *   0.00 → 0.30  Deep space — globe in the distance, stars around it
 *   0.30 → 0.60  Atmospheric entry — globe fills screen, glow intensifies
 *   0.60 → 0.82  Camera inside cloud layer — cloud sphere fills screen (milky white)
 *   0.82 → 1.00  Clouds clear, blue sky, ocean crossfade begins
 */

import React, { useRef, useMemo } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { Stars } from "@react-three/drei";
import * as THREE from "three";

// ─── SHARED FBM GLSL ────────────────────────────────────────────────────────
// Used by both the ocean globe and the cloud sphere shaders
const FBM_GLSL = `
  vec2 hash2(vec2 p) {
    p = vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3)));
    return -1.0 + 2.0 * fract(sin(p) * 43758.5453123);
  }
  float noise(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(dot(hash2(i + vec2(0,0)), f - vec2(0,0)),
          dot(hash2(i + vec2(1,0)), f - vec2(1,0)), u.x),
      mix(dot(hash2(i + vec2(0,1)), f - vec2(0,1)),
          dot(hash2(i + vec2(1,1)), f - vec2(1,1)), u.x),
      u.y
    );
  }
  float fbm(vec2 p) {
    float v = 0.0; float a = 0.5;
    for (int i = 0; i < 6; i++) {
      v += a * noise(p);
      p = p * 2.1 + vec2(1.7, 9.2);
      a *= 0.5;
    }
    return v;
  }
`;

// ─── CAMERA ZOOM DRIVER ─────────────────────────────────────────────────────
function ZoomCamera({ progressRef }: { progressRef: React.MutableRefObject<number> }) {
  const { camera } = useThree();

  useFrame(() => {
    const p = progressRef.current;
    // Ease-in-out: fast approach, slows near surface
    const eased = p < 0.5
      ? 2 * p * p
      : 1 - Math.pow(-2 * p + 2, 2) / 2;

    // Space → just above ocean surface
    const targetZ = THREE.MathUtils.lerp(110, -1, eased);
    const targetY = THREE.MathUtils.lerp(10, 0, eased);
    // FOV widens as we dive in (gives sense of speed)
    const targetFov = THREE.MathUtils.lerp(30, 75, Math.min(p * 1.8, 1));

    camera.position.z = THREE.MathUtils.lerp(camera.position.z, targetZ, 0.07);
    camera.position.y = THREE.MathUtils.lerp(camera.position.y, targetY, 0.07);
    (camera as THREE.PerspectiveCamera).fov = THREE.MathUtils.lerp(
      (camera as THREE.PerspectiveCamera).fov, targetFov, 0.07
    );
    (camera as THREE.PerspectiveCamera).updateProjectionMatrix();
    camera.lookAt(0, 0, 0);
  });
  return null;
}

// ─── STAR FIELD ─────────────────────────────────────────────────────────────
function StarField({ progressRef }: { progressRef: React.MutableRefObject<number> }) {
  const matRef = useRef<THREE.PointsMaterial>(null);

  useFrame(() => {
    if (!matRef.current) return;
    // Fade stars as we enter atmosphere
    const target = progressRef.current < 0.40 ? 1 : Math.max(0, 1 - (progressRef.current - 0.40) / 0.15);
    matRef.current.opacity = THREE.MathUtils.lerp(matRef.current.opacity, target, 0.06);
  });

  return (
    <Stars
      radius={300}
      depth={80}
      count={5000}
      factor={4}
      saturation={0}
      fade
      speed={0.2}
    />
  );
}

// ─── OCEAN GLOBE ─────────────────────────────────────────────────────────────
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
  ${FBM_GLSL}
  varying vec2 vUv;
  varying vec3 vNormal;
  uniform float uTime;

  void main() {
    vec2 uv = vUv + vec2(uTime * 0.008, 0.0);
    float w1 = fbm(uv * 3.5) * 0.5 + 0.5;
    float w2 = fbm(uv * 7.0 + 1.5) * 0.5 + 0.5;

    vec3 deep    = vec3(0.01, 0.04, 0.20);
    vec3 mid     = vec3(0.02, 0.12, 0.38);
    vec3 shallow = vec3(0.06, 0.30, 0.65);
    vec3 crest   = vec3(0.20, 0.60, 0.95);

    vec3 col = mix(deep, mid, w1);
    col = mix(col, shallow, w2 * 0.45);
    col = mix(col, crest, pow(w2, 8.0) * 0.30);

    // Rim atmosphere
    float rim = pow(1.0 - max(0.0, dot(vNormal, vec3(0,0,1))), 2.8);
    col = mix(col, vec3(0.25, 0.60, 1.0), rim * 0.65);

    // Sun specular (top-right)
    float spec = pow(max(0.0, dot(vNormal, normalize(vec3(0.6, 0.5, 0.8)))), 35.0);
    col += spec * 0.45;

    gl_FragColor = vec4(col, 1.0);
  }
`;

function OceanGlobe({ progressRef }: { progressRef: React.MutableRefObject<number> }) {
  const meshRef = useRef<THREE.Mesh>(null);
  const matRef = useRef<THREE.ShaderMaterial>(null);
  const atmRef = useRef<THREE.Mesh>(null);
  const uniforms = useMemo(() => ({ uTime: { value: 0 } }), []);

  useFrame((_, delta) => {
    uniforms.uTime.value += delta;
    if (meshRef.current) meshRef.current.rotation.y += delta * 0.04;
    // Atmosphere ring fades as camera enters it
    if (atmRef.current) {
      const mat = atmRef.current.material as THREE.MeshBasicMaterial;
      const p = progressRef.current;
      const target = p < 0.55 ? 0.40 : Math.max(0, 0.40 - (p - 0.55) / 0.15);
      mat.opacity = THREE.MathUtils.lerp(mat.opacity, target, 0.06);
    }
  });

  return (
    <group>
      <mesh ref={meshRef}>
        <sphereGeometry args={[8, 128, 64]} />
        <shaderMaterial
          ref={matRef}
          vertexShader={GLOBE_VERT}
          fragmentShader={GLOBE_FRAG}
          uniforms={uniforms}
        />
      </mesh>
      {/* Atmospheric glow ring */}
      <mesh ref={atmRef} scale={1.07}>
        <sphereGeometry args={[8, 48, 48]} />
        <meshBasicMaterial
          color={new THREE.Color(0.18, 0.55, 1.0)}
          transparent
          opacity={0.40}
          side={THREE.BackSide}
          depthWrite={false}
          blending={THREE.AdditiveBlending}
        />
      </mesh>
      {/* Outer soft halo */}
      <mesh scale={1.16}>
        <sphereGeometry args={[8, 32, 32]} />
        <meshBasicMaterial
          color={new THREE.Color(0.05, 0.18, 0.60)}
          transparent
          opacity={0.10}
          side={THREE.BackSide}
          depthWrite={false}
          blending={THREE.AdditiveBlending}
        />
      </mesh>
    </group>
  );
}

// ─── CLOUD SPHERE SHELL ──────────────────────────────────────────────────────
// Clouds are painted as a shader on a sphere JUST outside the globe radius.
// They rotate with the scene and are NEVER visible independently in space.
// The sphere's opacity is progress-controlled: 0 in space, peaks mid-dive, 0 on surface.
const CLOUD_SHELL_VERT = `
  varying vec2 vUv;
  varying vec3 vNormal;
  void main() {
    vUv = uv;
    vNormal = normalize(normalMatrix * normal);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const CLOUD_SHELL_FRAG = `
  ${FBM_GLSL}
  varying vec2 vUv;
  varying vec3 vNormal;
  uniform float uTime;
  uniform float uCloudOpacity; // driven by progress

  void main() {
    // Slowly drift clouds east
    vec2 uv = vUv + vec2(uTime * 0.006, uTime * 0.002);

    // Two-layer FBM for natural cloud shapes
    float base  = fbm(uv * 5.0) * 0.5 + 0.5;
    float detail = fbm(uv * 11.0 + vec2(0.5, 1.3)) * 0.5 + 0.5;
    float cloud  = base * 0.7 + detail * 0.3;

    // Threshold — crisp cloud edges
    float density = smoothstep(0.52, 0.68, cloud);

    // Lit cloud color (bright top, blue shadow underneath)
    float lightFace = max(0.0, dot(vNormal, normalize(vec3(0.6, 0.5, 0.8))));
    vec3 cloudLit  = vec3(1.00, 0.99, 0.97);
    vec3 cloudShad = vec3(0.75, 0.82, 0.94);
    vec3 cloudCol  = mix(cloudShad, cloudLit, lightFace * density);

    float alpha = density * uCloudOpacity;
    gl_FragColor = vec4(cloudCol, alpha);
  }
`;

function CloudSphere({ progressRef }: { progressRef: React.MutableRefObject<number> }) {
  const meshRef = useRef<THREE.Mesh>(null);
  const uniforms = useMemo(() => ({
    uTime:         { value: 0 },
    uCloudOpacity: { value: 0 },
  }), []);

  useFrame((_, delta) => {
    uniforms.uTime.value += delta;
    const p = progressRef.current;

    // Cloud sphere opacity: ramps up as we approach, peaks mid-dive, gone on surface
    // 0 at p<0.35 → 1 at p=0.65 → 0 at p>0.90
    let target = 0;
    if (p >= 0.35 && p < 0.65) {
      target = (p - 0.35) / 0.30; // ramp up
    } else if (p >= 0.65 && p < 0.90) {
      target = 1.0 - (p - 0.65) / 0.25; // ramp down
    }
    uniforms.uCloudOpacity.value = THREE.MathUtils.lerp(
      uniforms.uCloudOpacity.value, target, 0.05
    );

    // Rotate cloud shell independently of globe (slower)
    if (meshRef.current) meshRef.current.rotation.y += delta * 0.015;
  });

  return (
    <mesh ref={meshRef} scale={1.04}>
      {/* Slightly larger than the globe radius (8) so it wraps around it */}
      <sphereGeometry args={[8, 128, 64]} />
      <shaderMaterial
        vertexShader={CLOUD_SHELL_VERT}
        fragmentShader={CLOUD_SHELL_FRAG}
        uniforms={uniforms}
        transparent
        depthWrite={false}
        side={THREE.DoubleSide}
      />
    </mesh>
  );
}

// ─── SKY DOME ─────────────────────────────────────────────────────────────── 
// Fills the screen as a sky backdrop once inside atmosphere
const SKY_FRAG = `
  varying vec2 vUv;
  uniform float uOpacity;
  void main() {
    float h = clamp(vUv.y, 0.0, 1.0);
    vec3 top     = vec3(0.08, 0.25, 0.72);
    vec3 mid     = vec3(0.18, 0.50, 0.90);
    vec3 horizon = vec3(0.45, 0.75, 1.00);
    vec3 sky = h < 0.5 ? mix(horizon, mid, h * 2.0) : mix(mid, top, (h - 0.5) * 2.0);
    gl_FragColor = vec4(sky, uOpacity);
  }
`;

function SkyDome({ progressRef }: { progressRef: React.MutableRefObject<number> }) {
  const matRef = useRef<THREE.ShaderMaterial>(null);
  const uniforms = useMemo(() => ({ uOpacity: { value: 0 } }), []);

  useFrame(() => {
    if (!matRef.current) return;
    const p = progressRef.current;
    const target = p < 0.35 ? 0 : Math.min(1, (p - 0.35) / 0.20);
    uniforms.uOpacity.value = THREE.MathUtils.lerp(uniforms.uOpacity.value, target, 0.05);
  });

  return (
    <mesh scale={500} frustumCulled={false}>
      <sphereGeometry args={[1, 32, 32]} />
      <shaderMaterial
        ref={matRef}
        side={THREE.BackSide}
        transparent
        depthWrite={false}
        uniforms={uniforms}
        vertexShader={`varying vec2 vUv; void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}`}
        fragmentShader={SKY_FRAG}
      />
    </mesh>
  );
}

// ─── SCENE ROOT ──────────────────────────────────────────────────────────────
function GlobeScene({ progressRef }: { progressRef: React.MutableRefObject<number> }) {
  return (
    <>
      <ZoomCamera progressRef={progressRef} />
      <StarField progressRef={progressRef} />
      <ambientLight intensity={0.25} />
      <directionalLight position={[20, 15, 10]} intensity={1.3} color="#fff8f0" />
      <SkyDome progressRef={progressRef} />
      <OceanGlobe progressRef={progressRef} />
      <CloudSphere progressRef={progressRef} />
    </>
  );
}

// ─── EXPORTED COMPONENT ──────────────────────────────────────────────────────
interface GlobeIntroProps {
  progressRef: React.MutableRefObject<number>;
  opacity: number;
}

export default function GlobeIntro({ progressRef, opacity }: GlobeIntroProps) {
  return (
    <div
      className="fixed inset-0"
      style={{
        zIndex: 16,
        opacity,
        pointerEvents: opacity < 0.02 ? "none" : "auto",
        background: "black",
      }}
    >
      <Canvas
        camera={{ position: [0, 10, 110], fov: 30 }}
        gl={{ antialias: true, powerPreference: "high-performance", alpha: false }}
        dpr={[0.75, 1.5]}
      >
        <GlobeScene progressRef={progressRef} />
      </Canvas>
    </div>
  );
}
