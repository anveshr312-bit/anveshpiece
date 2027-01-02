"use client";

import { assetPath } from "@/lib/assetPath";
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
  getDistance: (cameraPos: THREE.Vector3) => number;
  centerDistance: number;
  halfThickness: number;
  rotationSpeed?: number;
  smoothingLambda?: number;
  velocityRef?: MutableRefObject<number>;
  texture?: string;
  maxSegments?: number;
  opacityScale?: number;
}

function CloudWallInner({
  puffs,
  getDistance,
  centerDistance,
  halfThickness,
  rotationSpeed = 0,
  smoothingLambda = 9.0,
  velocityRef,
  texture = assetPath("/images/optimized/cloud-v1.webp"),
  maxSegments = 14,
  opacityScale = 1.0,
}: CloudWallProps) {
  const { camera } = useThree();
  const groupRef = useRef<THREE.Group>(null);
  const opacityRef = useRef(0);
  const cachedMatsRef = useRef<(THREE.Material & { opacity: number; transparent: boolean })[] | null>(
    null
  );

  useFrame((_, delta) => {
    if (!groupRef.current) return;
    const dt = Math.min(delta, 0.1);

    const dist = getDistance(camera.position);
    const off = Math.abs(dist - centerDistance);
    const target = THREE.MathUtils.clamp(1 - off / halfThickness, 0, 1) * opacityScale;

    opacityRef.current = THREE.MathUtils.damp(opacityRef.current, target, smoothingLambda, dt);
    const o = opacityRef.current;
    const isVis = o > 0.005;

    if (!isVis && target === 0 && !groupRef.current.visible) {
      return;
    }

    groupRef.current.visible = isVis;
    if (rotationSpeed && isVis) groupRef.current.rotation.y += dt * rotationSpeed;

    if (velocityRef && isVis) {
      const speed = Math.abs(velocityRef.current);
      const stretch = 1 + Math.min(speed * 0.05, .12);
      groupRef.current.scale.set(1, 1, stretch);
    }

    if (!cachedMatsRef.current) {
      const mats: (THREE.Material & { opacity: number; transparent: boolean })[] = [];
      groupRef.current.traverse((obj) => {
        const mesh = obj as THREE.Mesh;
        const mat = mesh.material as
          | (THREE.Material & { opacity?: number; transparent?: boolean })
          | undefined;
        if (mat && typeof mat.opacity === "number") {
          mat.transparent = true;
          mat.depthWrite = false;
          mats.push(mat as THREE.Material & { opacity: number; transparent: boolean });
        }
      });
      if (mats.length > 0) {
        cachedMatsRef.current = mats;
      }
    }

    if (cachedMatsRef.current && (isVis || o > 0)) {
      const mats = cachedMatsRef.current;
      for (let i = 0; i < mats.length; i++) {
        mats[i].opacity = o;
      }
    }
  });

  return (
    <group ref={groupRef} visible={false}>
      <Clouds material={THREE.MeshBasicMaterial} frustumCulled={false} texture={texture}>
        {puffs.map((p) => (
          <Cloud
            key={p.seed}
            seed={p.seed}
            position={p.position}
            scale={p.scale}
            volume={p.volume}
            segments={Math.min(p.segments ?? maxSegments, maxSegments)}
            bounds={p.bounds ?? [30, 20, 3]}
            color={p.color ?? "#ffffff"}
            speed={p.speed ?? 0.05}
            concentrate={p.concentrate ?? "inside"}
            opacity={0.33}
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
export const CLOUD_PHASE_1 = {
  center: 8.5,
  halfThickness: 1.2,
  puffs: [
    { seed: 101, position: [-3, 2, 8.7] as [number, number, number], scale: 3.5, volume: 5, bounds: [25, 18, 2] as [number, number, number], color: "#eaf2ff", speed: 0.03, concentrate: "outside" as const },
    { seed: 102, position: [4, -1, 8.4] as [number, number, number], scale: 3.0, volume: 4, bounds: [22, 15, 2] as [number, number, number], color: "#f0f5ff", speed: 0.04, concentrate: "outside" as const },
    { seed: 103, position: [0, 3, 8.8] as [number, number, number], scale: 2.8, volume: 4, bounds: [20, 15, 2] as [number, number, number], color: "#ffffff", speed: 0.03, concentrate: "outside" as const },
  ] as CloudPuffSpec[],
};

export const CLOUD_PHASE_2 = {
  center: 7.9,
  halfThickness: 1.2,
  puffs: [
    { seed: 201, position: [-2, 1.5, 8.1] as [number, number, number], scale: 4.0, volume: 9, bounds: [28, 20, 2] as [number, number, number], color: "#f4f8ff", speed: 0.05, concentrate: "inside" as const },
    { seed: 202, position: [3, -2, 7.8] as [number, number, number], scale: 3.8, volume: 8, bounds: [25, 18, 2] as [number, number, number], color: "#ffffff", speed: 0.06, concentrate: "outside" as const },
    { seed: 203, position: [0, 0, 7.6] as [number, number, number], scale: 4.2, volume: 10, bounds: [30, 22, 2] as [number, number, number], color: "#f8faff", speed: 0.05, concentrate: "inside" as const },
  ] as CloudPuffSpec[],
};

export const CLOUD_PHASE_3 = {
  center: 7.3,
  halfThickness: 1.2,
  puffs: [
    { seed: 301, position: [0, 0, 7.5] as [number, number, number], scale: 5.0, volume: 16, bounds: [35, 25, 3] as [number, number, number], color: "#ffffff", speed: 0.06, concentrate: "inside" as const },
    { seed: 302, position: [-4, -1.5, 7.1] as [number, number, number], scale: 4.5, volume: 14, bounds: [30, 22, 3] as [number, number, number], color: "#f6f9ff", speed: 0.07, concentrate: "inside" as const },
    { seed: 303, position: [4, 1.5, 7.3] as [number, number, number], scale: 4.6, volume: 15, bounds: [30, 22, 3] as [number, number, number], color: "#ffffff", speed: 0.05, concentrate: "inside" as const },
  ] as CloudPuffSpec[],
};

export const CLOUD_PHASE_4 = {
  center: 6.7,
  halfThickness: 1.2,
  puffs: [
    { seed: 401, position: [-3, 1, 6.9] as [number, number, number], scale: 3.6, volume: 8, bounds: [25, 18, 2] as [number, number, number], color: "#ffffff", speed: 0.05, concentrate: "outside" as const },
    { seed: 402, position: [3, -1, 6.6] as [number, number, number], scale: 3.4, volume: 7, bounds: [22, 15, 2] as [number, number, number], color: "#f8fbff", speed: 0.06, concentrate: "outside" as const },
  ] as CloudPuffSpec[],
};

// Restrained bright upper-horizon cumulus puffs — clean negative space on the left menu & water
export const OCEAN_CLOUDS = {
  center: 40,
  halfThickness: 10000,
  puffs: [
    { seed: 605, position: [-95, 58, 45] as [number, number, number], scale: 26.0, volume: 28, bounds: [160, 80, 90] as [number, number, number], color: "#ffffff", speed: 0.03, concentrate: "inside" as const },
    { seed: 606, position: [95, 54, 42] as [number, number, number], scale: 28.0, volume: 30, bounds: [170, 80, 90] as [number, number, number], color: "#f8fcff", speed: 0.035, concentrate: "inside" as const },
    { seed: 607, position: [12, 68, 65] as [number, number, number], scale: 24.0, volume: 26, bounds: [180, 70, 80] as [number, number, number], color: "#ffffff", speed: 0.025, concentrate: "outside" as const },
  ] as CloudPuffSpec[],
};

export const VERTICAL_DROP_CLOUDS = {
  center: 200,
  halfThickness: 10000,
  puffs: [
    { seed: 701, position: [0, 360, -10] as [number, number, number], scale: 40.0, volume: 25, bounds: [400, 15, 400] as [number, number, number], color: "#ffffff", speed: 0.05, concentrate: "inside" as const },
    { seed: 702, position: [0, 300, -30] as [number, number, number], scale: 45.0, volume: 28, bounds: [400, 20, 400] as [number, number, number], color: "#f8fbff", speed: 0.06, concentrate: "inside" as const },
    { seed: 703, position: [0, 230, -50] as [number, number, number], scale: 35.0, volume: 22, bounds: [300, 15, 300] as [number, number, number], color: "#ffffff", speed: 0.04, concentrate: "inside" as const },
    { seed: 704, position: [0, 170, -70] as [number, number, number], scale: 38.0, volume: 24, bounds: [350, 12, 350] as [number, number, number], color: "#f0f5ff", speed: 0.05, concentrate: "inside" as const },
    { seed: 705, position: [-40, 330, -20] as [number, number, number], scale: 25.0, volume: 15, bounds: [60, 40, 60] as [number, number, number], color: "#ffffff", speed: 0.08, concentrate: "inside" as const },
    { seed: 706, position: [50, 270, -40] as [number, number, number], scale: 28.0, volume: 18, bounds: [70, 50, 70] as [number, number, number], color: "#ffffff", speed: 0.07, concentrate: "random" as const },
    { seed: 707, position: [-30, 200, -60] as [number, number, number], scale: 22.0, volume: 14, bounds: [50, 30, 50] as [number, number, number], color: "#f8fbff", speed: 0.09, concentrate: "random" as const },
    { seed: 708, position: [45, 140, -80] as [number, number, number], scale: 30.0, volume: 20, bounds: [80, 40, 80] as [number, number, number], color: "#ffffff", speed: 0.06, concentrate: "inside" as const },
  ] as CloudPuffSpec[],
};
