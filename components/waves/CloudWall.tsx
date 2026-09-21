"use client";

/**
 * CloudWall — a reusable, camera-DISTANCE-driven volumetric cloud layer.
 *
 * Why this exists:
 *   The original cloud system faded opacity based on scroll `progress` (0-1),
 *   while the camera's actual position followed a steep easing curve. Those two
 *   clocks drift apart — by the time "progress" says clouds should be fading out,
 *   the camera has often already physically flown past them. The result: clouds
 *   that pop, vanish early, or clip through the globe.
 *
 *   CloudWall fixes this at the root: opacity is a pure function of the camera's
 *   REAL position in the scene, recomputed every frame. It cannot drift out of
 *   sync with the camera, no matter how the scroll-to-camera easing changes later.
 *
 * Reuse plan:
 *   - Descent transition (this file's first use): a spherical shell around the
 *     globe. getDistance = (camPos) => camPos.length()
 *   - Skypiea cloud sea (future): a flat layer at a fixed altitude the player
 *     rises through via the Knock Up Stream. Same component, different metric:
 *     getDistance = (camPos) => camPos.y
 *     centerDistance = SKYPIEA_CLOUD_ALTITUDE
 *     halfThickness  = <however thick you want the sea-of-clouds band>
 */

import React, { useRef, MutableRefObject } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import { Cloud, Clouds } from "@react-three/drei";
import * as THREE from "three";

export interface CloudPuffSpec {
  seed: number;
  position: [number, number, number];
  scale: number;
  volume: number;
  segments?: number;
  bounds?: [number, number, number];
  color?: string;
  speed?: number;
  concentrate?: "inside" | "outside" | "random";
}

export interface CloudWallProps {
  puffs: CloudPuffSpec[];
  /** Computes the relevant "distance" metric from the camera's real position. */
  getDistance: (cameraPos: THREE.Vector3) => number;
  /** The distance value at which the wall is at maximum density. */
  centerDistance: number;
  /** Half-width (in the same units as getDistance) of the visible band. */
  halfThickness: number;
  /** Optional slow rotation for a subtle "alive" drift. Radians/sec. */
  rotationSpeed?: number;
  /** Smoothing factor for opacity lerp (higher = snappier, lower = softer). Default 0.15 */
  smoothing?: number;
  /** Optional velocity ref for speed-based cloud stretching along Z. */
  velocityRef?: MutableRefObject<number>;
}

/**
 * A single cloud puff whose opacity is imperatively driven every frame.
 * We mutate material.opacity directly (bypassing drei's own opacity prop)
 * so a single distance calculation can drive an entire group uniformly —
 * this mirrors the direct-material-mutation approach already proven to work
 * in this project's earlier cloud code, just fed by the correct signal now.
 */
function CloudWallInner({
  puffs,
  getDistance,
  centerDistance,
  halfThickness,
  rotationSpeed = 0,
  smoothing = 0.15,
  velocityRef,
}: CloudWallProps) {
  const { camera } = useThree();
  const groupRef = useRef<THREE.Group>(null);
  const opacityRef = useRef(0);

  useFrame((_, delta) => {
    if (!groupRef.current) return;

    const dist = getDistance(camera.position);
    const off = Math.abs(dist - centerDistance);
    const target = THREE.MathUtils.clamp(1 - off / halfThickness, 0, 1);

    opacityRef.current = THREE.MathUtils.lerp(opacityRef.current, target, smoothing);
    const o = opacityRef.current;

    groupRef.current.visible = o > 0.01;
    if (rotationSpeed) groupRef.current.rotation.y += delta * rotationSpeed;

    // Velocity-driven Z-axis stretch — simulates motion blur on clouds
    if (velocityRef) {
      const speed = Math.abs(velocityRef.current);
      const stretch = 1 + speed * 0.15;
      groupRef.current.scale.set(1, 1, stretch);
    }

    groupRef.current.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      const mat = mesh.material as (THREE.Material & { opacity?: number }) | undefined;
      if (mat && typeof mat.opacity === "number") {
        mat.opacity = o;
        mat.transparent = true;
      }
    });
  });

  return (
    <group ref={groupRef}>
      <Clouds material={THREE.MeshBasicMaterial} frustumCulled={false}>
        {puffs.map((p) => (
          <Cloud
            key={p.seed}
            seed={p.seed}
            position={p.position}
            scale={p.scale}
            volume={p.volume}
            segments={p.segments ?? 20}
            bounds={p.bounds ?? [30, 20, 3]}
            color={p.color ?? "#ffffff"}
            speed={p.speed ?? 0.05}
            concentrate={p.concentrate ?? "inside"}
            fade={10}
          />
        ))}
      </Clouds>
    </group>
  );
}

export function CloudWall(props: CloudWallProps) {
  return <CloudWallInner {...props} />;
}

// ─── FOUR-PHASE DESCENT CLOUD JOURNEY ───────────────────────────────────────
// Spans real distance ~11.5 → 6.0. By compressing the clouds into this close
// range, they appear *after* the Earth has filled the screen, rather than
// floating in deep space. The scroll curve spends 70% of its time crossing
// these 5 units, so the journey still feels incredibly long and dense.

// Phase 1 (8.8 -> 8.2): Sparse high-altitude wisps
export const CLOUD_PHASE_1 = {
  center: 8.5,
  halfThickness: 1.2,
  puffs: [
    { seed: 101, position: [-3, 2, 8.7] as [number, number, number], scale: 3.5, volume: 5, bounds: [25, 18, 2] as [number, number, number], color: "#eaf2ff", speed: 0.03, concentrate: "outside" as const },
    { seed: 102, position: [4, -1, 8.4] as [number, number, number], scale: 3.0, volume: 4, bounds: [22, 15, 2] as [number, number, number], color: "#f0f5ff", speed: 0.04, concentrate: "outside" as const },
    { seed: 103, position: [0, 3, 8.8] as [number, number, number], scale: 2.8, volume: 4, bounds: [20, 15, 2] as [number, number, number], color: "#ffffff", speed: 0.03, concentrate: "outside" as const },
  ] as CloudPuffSpec[],
};

// Phase 2 (8.2 -> 7.6): Buildup
export const CLOUD_PHASE_2 = {
  center: 7.9,
  halfThickness: 1.2,
  puffs: [
    { seed: 201, position: [-2, 1.5, 8.1] as [number, number, number], scale: 4.0, volume: 9, bounds: [28, 20, 2] as [number, number, number], color: "#f4f8ff", speed: 0.05, concentrate: "inside" as const },
    { seed: 202, position: [3, -2, 7.8] as [number, number, number], scale: 3.8, volume: 8, bounds: [25, 18, 2] as [number, number, number], color: "#ffffff", speed: 0.06, concentrate: "outside" as const },
    { seed: 203, position: [0, 0, 7.6] as [number, number, number], scale: 4.2, volume: 10, bounds: [30, 22, 2] as [number, number, number], color: "#f8faff", speed: 0.05, concentrate: "inside" as const },
  ] as CloudPuffSpec[],
};

// Phase 3 (7.6 -> 7.0): Dense whiteout
export const CLOUD_PHASE_3 = {
  center: 7.3,
  halfThickness: 1.2,
  puffs: [
    { seed: 301, position: [0, 0, 7.5] as [number, number, number], scale: 5.0, volume: 16, bounds: [35, 25, 3] as [number, number, number], color: "#ffffff", speed: 0.06, concentrate: "inside" as const },
    { seed: 302, position: [-4, -1.5, 7.1] as [number, number, number], scale: 4.5, volume: 14, bounds: [30, 22, 3] as [number, number, number], color: "#f6f9ff", speed: 0.07, concentrate: "inside" as const },
    { seed: 303, position: [4, 1.5, 7.3] as [number, number, number], scale: 4.6, volume: 15, bounds: [30, 22, 3] as [number, number, number], color: "#ffffff", speed: 0.05, concentrate: "inside" as const },
  ] as CloudPuffSpec[],
};

// Phase 4 (7.0 -> 6.4): Thinning
export const CLOUD_PHASE_4 = {
  center: 6.7,
  halfThickness: 1.2,
  puffs: [
    { seed: 401, position: [-3, 1, 6.9] as [number, number, number], scale: 3.6, volume: 8, bounds: [25, 18, 2] as [number, number, number], color: "#ffffff", speed: 0.05, concentrate: "outside" as const },
    { seed: 402, position: [3, -1, 6.6] as [number, number, number], scale: 3.4, volume: 7, bounds: [22, 15, 2] as [number, number, number], color: "#f8fbff", speed: 0.06, concentrate: "outside" as const },
  ] as CloudPuffSpec[],
};

// ─── OCEAN DROP & FINAL SCENE CLOUDS ─────────────────────────────────────────
// Instead of disappearing, these clouds form a permanent, beautiful "vignette" 
// ring around the edges of the screen, framing the Thousand Sunny just like the 
// reference image! They reach max opacity right as the camera settles.
export const OCEAN_CLOUDS = {
  center: 40,        // Max opacity when camera reaches its final resting height
  halfThickness: 10000, // Massive thickness so they instantly appear at 100% opacity and never fade!
  puffs: [
    // ── Foreground (Bottom corners of the screen) ──
    { seed: 601, position: [-60, -25, -20] as [number, number, number], scale: 25.0, volume: 30, bounds: [150, 100, 100] as [number, number, number], color: "#ffffff", speed: 0.04, concentrate: "inside" as const },
    { seed: 602, position: [60, -25, -20] as [number, number, number], scale: 28.0, volume: 32, bounds: [160, 110, 100] as [number, number, number], color: "#f8fbff", speed: 0.05, concentrate: "inside" as const },
    
    // ── Midground (Left and right edges of the screen) ──
    { seed: 603, position: [-70, 5, 0] as [number, number, number], scale: 30.0, volume: 35, bounds: [180, 120, 100] as [number, number, number], color: "#ffffff", speed: 0.03, concentrate: "outside" as const },
    { seed: 604, position: [70, 5, 0] as [number, number, number], scale: 28.0, volume: 35, bounds: [180, 120, 100] as [number, number, number], color: "#f0f5ff", speed: 0.06, concentrate: "outside" as const },
    
    // ── Background (Top corners and far horizon) ──
    { seed: 605, position: [-65, 35, 20] as [number, number, number], scale: 35.0, volume: 40, bounds: [200, 150, 120] as [number, number, number], color: "#ffffff", speed: 0.04, concentrate: "inside" as const },
    { seed: 606, position: [65, 35, 20] as [number, number, number], scale: 32.0, volume: 38, bounds: [200, 140, 120] as [number, number, number], color: "#f8fbff", speed: 0.05, concentrate: "inside" as const },
    { seed: 607, position: [-25, 45, 30] as [number, number, number], scale: 25.0, volume: 30, bounds: [180, 100, 100] as [number, number, number], color: "#ffffff", speed: 0.04, concentrate: "outside" as const },
    { seed: 608, position: [25, 45, 30] as [number, number, number], scale: 26.0, volume: 32, bounds: [180, 100, 100] as [number, number, number], color: "#f0f5ff", speed: 0.06, concentrate: "outside" as const },
  ] as CloudPuffSpec[],
};

// ─── VERTICAL DROP CLOUDS (400m -> 100m) ─────────────────────────────────
// These form a "cloud tunnel" for the camera to plunge through.
// We avoid placing them perfectly at X=0 so the camera doesn't clip directly inside
// the center of a solid block, which causes rendering artifacts.
export const VERTICAL_DROP_CLOUDS = {
  center: 200, 
  halfThickness: 10000, 
  puffs: [
    // ── Massive Flat Stratocumulus Layers (Camera crashes straight through these!) ──
    // Y = 360: The first massive barrier
    { seed: 701, position: [0, 360, -10] as [number, number, number], scale: 40.0, volume: 25, bounds: [400, 15, 400] as [number, number, number], color: "#ffffff", speed: 0.05, concentrate: "inside" as const },
    // Y = 300: The second barrier
    { seed: 702, position: [0, 300, -30] as [number, number, number], scale: 45.0, volume: 28, bounds: [400, 20, 400] as [number, number, number], color: "#f8fbff", speed: 0.06, concentrate: "inside" as const },
    // Y = 230: The third barrier
    { seed: 703, position: [0, 230, -50] as [number, number, number], scale: 35.0, volume: 22, bounds: [300, 15, 300] as [number, number, number], color: "#ffffff", speed: 0.04, concentrate: "inside" as const },
    // Y = 170: The final low-altitude barrier before the ocean
    { seed: 704, position: [0, 170, -70] as [number, number, number], scale: 38.0, volume: 24, bounds: [350, 12, 350] as [number, number, number], color: "#f0f5ff", speed: 0.05, concentrate: "inside" as const },

    // ── Puffy Cumulus scattering between the layers ──
    { seed: 705, position: [-40, 330, -20] as [number, number, number], scale: 25.0, volume: 15, bounds: [60, 40, 60] as [number, number, number], color: "#ffffff", speed: 0.08, concentrate: "inside" as const },
    { seed: 706, position: [50, 270, -40] as [number, number, number], scale: 28.0, volume: 18, bounds: [70, 50, 70] as [number, number, number], color: "#ffffff", speed: 0.07, concentrate: "random" as const },
    { seed: 707, position: [-30, 200, -60] as [number, number, number], scale: 22.0, volume: 14, bounds: [50, 30, 50] as [number, number, number], color: "#f8fbff", speed: 0.09, concentrate: "random" as const },
    { seed: 708, position: [45, 140, -80] as [number, number, number], scale: 30.0, volume: 20, bounds: [80, 40, 80] as [number, number, number], color: "#ffffff", speed: 0.06, concentrate: "inside" as const },
  ] as CloudPuffSpec[],
};

