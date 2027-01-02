"use client";

import React, { useRef, useMemo } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { ScrollControls, useScroll, Cloud, Clouds, Text, Float, useTexture } from "@react-three/drei";
import * as THREE from "three";

/**
 * SkyTraversal — Full R3F traversal scene
 * 
 * Architecture identical to clevir.li reference:
 * - Single R3F Canvas with ScrollControls (6 pages, damping 0.4)
 * - Camera physically moves through 3D space using MathUtils.damp
 * - Clouds from @react-three/drei — dense cloud journey
 * - DAY SKY (blue gradient, no stars)
 * - Skypiea gate embedded in 3D world mid-traversal
 * - Scroll hint at TOP of screen
 */

// ─── SKY GRADIENT (Day sky backdrop — follows mouse for parallax) ───
function DaySky() {
  const meshRef = useRef<THREE.Mesh>(null);

  useFrame((state) => {
    if (!meshRef.current) return;
    // Subtle mouse parallax on the sky — makes it feel alive
    meshRef.current.position.x = THREE.MathUtils.lerp(
      meshRef.current.position.x,
      state.pointer.x * 3,
      0.02
    );
    meshRef.current.position.y = THREE.MathUtils.lerp(
      meshRef.current.position.y,
      state.pointer.y * 2,
      0.02
    );
  });

  return (
    <mesh ref={meshRef} position={[0, 0, 0]} scale={[250, 250, 250]}>
      <sphereGeometry args={[1, 32, 32]} />
      <shaderMaterial
        vertexShader={`
          varying vec2 vUv;
          void main() {
            vUv = uv;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          }
        `}
        fragmentShader={`
          varying vec2 vUv;
          void main() {
            vec3 top = vec3(0.15, 0.45, 0.85);
            vec3 bottom = vec3(0.55, 0.78, 0.95);
            // vUv.y on a sphere goes from 0 (bottom) to 1 (top)
            vec3 color = mix(bottom, top, vUv.y);
            gl_FragColor = vec4(color, 1.0);
          }
        `}
        side={THREE.BackSide}
        depthWrite={false}
      />
    </mesh>
  );
}

const CLOUD_TEXTURE = "/images/cloud.webp";

// ─── 6-STAGE ATMOSPHERIC CLOUD PROGRESSION ───
function CloudLayers() {
  return (
    <>
      {/* PHASE 1: OPEN SKY (y = 0 to -10) */}
      {/* Very open. Bright blue sky. Minimal clouds. Massive negative space. */}
      <Clouds material={THREE.MeshBasicMaterial} position={[0, -5, 0]} frustumCulled={false} texture={CLOUD_TEXTURE}>
        <Cloud seed={1} segments={1} concentrate="outside" bounds={[20, 5, 20]} growth={2} position={[-15, 0, 5]} smallestVolume={1} scale={1.5} volume={1} fade={15} speed={0.05} />
        <Cloud seed={2} segments={1} concentrate="outside" bounds={[20, 5, 20]} growth={2} position={[18, -5, -5]} smallestVolume={1} scale={1.2} volume={1} fade={15} speed={0.05} />
      </Clouds>

      {/* PHASE 2: CLOUD BUILDUP (y = -10 to -20) */}
      {/* Clouds increase gradually. Depth and scale start building. */}
      <Clouds material={THREE.MeshBasicMaterial} position={[0, -15, 0]} frustumCulled={false} texture={CLOUD_TEXTURE}>
        <Cloud seed={3} segments={1} concentrate="inside" bounds={[15, 10, 15]} growth={3} position={[-10, 0, 0]} smallestVolume={2} scale={2} volume={2} speed={0.1} fade={10} />
        <Cloud seed={4} segments={1} concentrate="outside" bounds={[15, 10, 15]} growth={3} position={[12, -3, 5]} smallestVolume={2} scale={1.8} volume={2} speed={0.12} fade={8} />
      </Clouds>

      {/* PHASE 3: DENSE TRAVERSE (y = -20 to -28) */}
      {/* Thick clouds. Visibility softens. Forefront cloud crossings. */}
      <Clouds material={THREE.MeshBasicMaterial} position={[0, -25, 5]} frustumCulled={false} texture={CLOUD_TEXTURE}>
        <Cloud seed={5} segments={2} concentrate="inside" bounds={[20, 15, 15]} growth={4} position={[0, 0, 5]} smallestVolume={2} scale={3} volume={3.5} speed={0.15} fade={15} />
        <Cloud seed={6} segments={1} concentrate="inside" bounds={[10, 10, 10]} growth={4} position={[-8, -2, 8]} smallestVolume={2} scale={2.5} volume={3} speed={0.18} fade={10} />
      </Clouds>

      {/* PHASE 4: THINNING & WARM LIGHT (y = -28 to -32) */}
      {/* Clouds begin to thin. Warm heavenly light increases. A sense of something ahead. */}
      {/* (The warm light is handled by the point lights inside EpicSkypieaReveal) */}
      <Clouds material={THREE.MeshBasicMaterial} position={[0, -30, 8]} frustumCulled={false} texture={CLOUD_TEXTURE}>
        <Cloud seed={7} segments={1} concentrate="outside" bounds={[25, 5, 10]} growth={2} position={[-12, 0, 2]} smallestVolume={1.5} scale={2} volume={2} speed={0.08} fade={10} />
        <Cloud seed={8} segments={1} concentrate="outside" bounds={[25, 5, 10]} growth={2} position={[12, -2, -2]} smallestVolume={1.5} scale={2} volume={2} speed={0.05} fade={12} />
      </Clouds>

      {/* CLOUDS FOR THE JOURNEY CONTINUING UPWARD (y = -35 to -65) */}
      <Clouds material={THREE.MeshBasicMaterial} position={[0, -50, 0]} frustumCulled={false} texture={CLOUD_TEXTURE}>
        <Cloud seed={9} segments={1} concentrate="outside" bounds={[15, 30, 15]} growth={3} position={[-10, 0, 5]} smallestVolume={2} scale={2} volume={2} speed={0.1} fade={15} />
        <Cloud seed={10} segments={1} concentrate="outside" bounds={[15, 30, 15]} growth={3} position={[10, 0, -5]} smallestVolume={2} scale={2} volume={2} speed={0.1} fade={15} />
      </Clouds>
    </>
  );
}

// ─── PHASE 5 & 6: EPIC SKYPIEA REVEAL (Layered Cinematic Asset) ───
function EpicSkypieaReveal() {
  const gateTex = useTexture("/images/gate_skypiea.webp");
  const titleTex = useTexture("/images/Skypiea_text.webp");

  const groupRef = useRef<THREE.Group>(null);

  // Custom shader: Keys out black, leaves soft edges, supports haze coloring for distant silhouettes
  const MatteShader = {
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform sampler2D tDiffuse;
      uniform float hazeFactor;
      uniform float useLumaKey;
      varying vec2 vUv;
      void main() {
        vec4 texColor = texture2D(tDiffuse, vUv);
        
        float alpha = texColor.a;
        // Apply luma keying only if requested (for black background assets)
        if (useLumaKey > 0.5) {
          float lum = dot(texColor.rgb, vec3(0.299, 0.587, 0.114));
          alpha *= smoothstep(0.02, 0.25, lum);
        }
        
        // Haze and atmospheric blending
        vec3 hazeColor = vec3(1.0, 0.96, 0.88); // Warm heavenly light
        vec3 finalColor = mix(texColor.rgb, hazeColor, hazeFactor);
        
        // Edge softening based on luminance
        float edgeSoftness = mix(1.0, 0.7, alpha);
        
        gl_FragColor = vec4(finalColor, alpha * edgeSoftness);
      }
    `
  };

  useFrame((state, delta) => {
    if (!groupRef.current) return;
    // Layered parallax drift (moves up and down relative to the group's local Y axis, which is world Z after rotation)
    groupRef.current.position.y += Math.sin(state.clock.elapsedTime * 0.4) * delta * 0.15;
  });

  return (
    // Moved to the END of the scroll path (y = -75). Camera stops at y = -65, z = 45.
    // The gate emerges right in front of the camera as ascension completes, framing the realm perfectly.
    // Camera ends at y = -65, and the group is at y = -75, so the gate sits exactly 10 units away at the end of the journey.
    <group position={[0, -75, 45]} rotation={[-Math.PI / 2, 0, 0]}>

      {/* WARM HEAVENLY LIGHT (Phase 5) */}
      <pointLight position={[0, 0, 10]} intensity={150} color="#ffedd5" distance={60} decay={1.5} />
      <pointLight position={[-5, 5, 5]} intensity={80} color="#fff7ed" distance={30} decay={2} />
      
      <group ref={groupRef as any}>
        {/* We keep the light and clouds inside the animated drift group for parallax */}
      </group>

      {/* TEXT: Passed at ~42% scroll. Perfectly centered on camera trajectory. */}
      <mesh position={[2.1, 50.0, 14.5]} rotation={[0, 0, 0]}>
        <planeGeometry args={[154.0, 89.0]} />
        <shaderMaterial
          transparent
          depthWrite={false}
          uniforms={{
            tDiffuse: { value: titleTex },
            hazeFactor: { value: 0.0 },
            useLumaKey: { value: 1.0 }
          }}
          vertexShader={MatteShader.vertexShader}
          fragmentShader={MatteShader.fragmentShader}
        />
      </mesh>

      {/* GATE: Passed at ~60% scroll. Perfectly centered on camera trajectory. */}
      <mesh position={[-3.5, 6.0, -49.0]} rotation={[0, 0, 0]}>
        <planeGeometry args={[170.0, 189.0]} />
        <shaderMaterial
          transparent
          depthWrite={false}
          uniforms={{
            tDiffuse: { value: gateTex },
            hazeFactor: { value: 0.05 },
            useLumaKey: { value: 1.0 }
          }}
          vertexShader={MatteShader.vertexShader}
          fragmentShader={MatteShader.fragmentShader}
        />
      </mesh>

      {/* PARALLAX CLOUDS */}
      <Clouds material={THREE.MeshBasicMaterial} frustumCulled={false} position={[0, -5, 0]} texture={CLOUD_TEXTURE}>
        {/* Deep background cloud layer (Behind the gate) */}
        <Cloud seed={201} segments={40} bounds={[100, 15, 30]} volume={40} position={[0, -10, -20]} scale={5} color="#f8fafc" fade={40} speed={0.05} />
        <Cloud seed={202} segments={40} bounds={[100, 15, 30]} volume={40} position={[0, 15, -20]} scale={5} color="#fcfcfc" fade={40} speed={0.04} />
        
        {/* Midground cloud banks (Wrapping the gate) */}
        <Cloud seed={203} segments={20} bounds={[40, 10, 10]} volume={20} position={[-15, -5, -5]} scale={4} color="#f8fafc" fade={30} speed={0.08} />
        <Cloud seed={204} segments={20} bounds={[40, 10, 10]} volume={20} position={[15, -5, -5]} scale={4} color="#fcfcfc" fade={30} speed={0.07} />
        
        {/* Foreground passing clouds (In front of the gate, creating parallax) */}
        <Cloud seed={205} segments={30} bounds={[50, 10, 20]} volume={30} position={[-10, 0, 8]} scale={3.5} color="#ffffff" fade={25} speed={0.1} opacity={0.6} />
        <Cloud seed={206} segments={30} bounds={[50, 10, 20]} volume={30} position={[10, 0, 8]} scale={3.5} color="#f8fafc" fade={25} speed={0.11} opacity={0.6} />
      </Clouds>

      {/* FOREGROUND BIRDS (Scale & Life) */}
      <Float speed={2} rotationIntensity={0.2} floatIntensity={0.5}>
        <group position={[-2, 2, 5]}>
          <mesh position={[0, 0, 0]} rotation={[0, 0, 0.2]}>
            <planeGeometry args={[0.15, 0.04]} />
            <meshBasicMaterial color="#3a3631" />
          </mesh>
          <mesh position={[1.5, -0.8, -1]} rotation={[0, 0, -0.1]}>
            <planeGeometry args={[0.1, 0.03]} />
            <meshBasicMaterial color="#3a3631" />
          </mesh>
          <mesh position={[-1, 1.5, -2]} rotation={[0, 0, 0.15]}>
            <planeGeometry args={[0.12, 0.03]} />
            <meshBasicMaterial color="#3a3631" />
          </mesh>
        </group>
      </Float>
    </group>
  );
}

// ─── WARM LIGHT TRANSITION (increases as clouds thin) ───
function HeavenlyLight() {
  const lightRef = useRef<THREE.DirectionalLight>(null);
  const data = useScroll();

  useFrame((_, delta) => {
    if (!lightRef.current) return;
    const d = data.range(0.4, 0.4); // Warm light from 40% to 80%
    lightRef.current.intensity = THREE.MathUtils.damp(
      lightRef.current.intensity,
      0.3 + d * 2.5,
      3, delta
    );
    // Shift color from cool to warm
    const r = 1;
    const g = 0.95 - d * 0.1;
    const b = 0.85 - d * 0.3;
    lightRef.current.color.setRGB(r, g, b);
  });

  return <directionalLight ref={lightRef} position={[5, -30, 10]} intensity={0.3} />;
}

// ─── SCROLL CAMERA CONTROLLER (same as reference ScrollWrapper) ───
function ScrollCamera({ children, onReachEnd }: { children: React.ReactNode; onReachEnd?: () => void }) {
  const { camera } = useThree();
  const data = useScroll();
  const hasTriggeredEnd = useRef(false);

  useFrame((state, delta) => {
    if (!data) return;

    // Scroll ranges — tuned for 6-page traversal with slow atmospheric pacing
    const a = data.range(0, 0.15);    // Camera rotation (tilt down into clouds)
    const b = data.range(0.1, 0.7);   // Camera Y (descend from open sky, through clouds, to ruins)
    const d = data.range(0.5, 0.3);   // Camera Z (push forward into the ruins during reveal)

    // Damp camera rotation — tilt downward as we scroll
    camera.rotation.x = THREE.MathUtils.damp(
      camera.rotation.x,
      -0.5 * Math.PI * a,
      4,
      delta
    );

    // Damp camera Y — physical descent
    // -65 creates a long journey through open sky -> clouds -> reveal
    camera.position.y = THREE.MathUtils.damp(
      camera.position.y,
      -200.0 * b,
      6,
      delta
    );

    // Subtle atmospheric flow — camera drifts slightly on X as it descends
    const xDrift = Math.sin(b * Math.PI * 2) * 4;
    camera.position.x = THREE.MathUtils.damp(
      camera.position.x,
      xDrift,
      3,
      delta
    );

    // Damp camera Z — push forward through the gate (15 → 45)
    camera.position.z = THREE.MathUtils.damp(
      camera.position.z,
      15 + (35.0 - 15) * d,
      7,
      delta
    );

    // Subtle mouse-based camera rotation for immersion
    camera.rotation.y = THREE.MathUtils.lerp(
      camera.rotation.y,
      -(state.pointer.x * Math.PI) / 90,
      0.05
    );

    // When scroll reaches >95%, signal to parent
    const total = data.range(0, 1);
    if (total > 0.95 && !hasTriggeredEnd.current && onReachEnd) {
      hasTriggeredEnd.current = true;
      onReachEnd();
    }
  });

  return <>{children}</>;
}

// ─── MAIN EXPORTED COMPONENT ───
interface Props {
  onReachEnd?: () => void;
}

export default function SkyTraversal({ onReachEnd }: Props) {
  return (
    <div className="fixed inset-0 z-[100]">
      <Canvas
        shadows
        dpr={[1, 2]}
        camera={{ position: [0, 0, 15], fov: 60 }}
        style={{ width: "100%", height: "100%" }}
      >
        <ambientLight intensity={0.5} />

        <ScrollControls pages={6} damping={0.4} maxSpeed={1} distance={1}>
          <ScrollCamera onReachEnd={onReachEnd}>
            {/* Warm light that increases as clouds thin */}
            <HeavenlyLight />

            {/* Day sky backdrop */}
            <DaySky />

            {/* 6-Stage Cloud Progression */}
            <CloudLayers />

            {/* Skypiea Cinematic Reveal */}
            <EpicSkypieaReveal />
          </ScrollCamera>
        </ScrollControls>
      </Canvas>

      {/* Scroll hint — positioned at TOP */}
      <div className="fixed top-8 w-full flex justify-center pointer-events-none z-[110]">
        <div className="flex flex-col items-center gap-2 animate-pulse">
          <svg width="16" height="24" viewBox="0 0 16 24" fill="none" className="opacity-50 rotate-180">
            <path d="M8 4v16M2 14l6 6 6-6" stroke="white" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          <span className="text-white/50 font-serif tracking-[0.3em] uppercase text-xs">Scroll</span>
        </div>
      </div>
    </div>
  );
}
