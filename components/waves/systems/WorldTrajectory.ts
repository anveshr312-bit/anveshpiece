"use client";

import { DESTINATIONS } from "@/lib/journey/destinations";
import * as THREE from "three";

// ─── CLOSED-WORLD TRAJECTORY DEFINITION ─────────────────────────────────────
// The ship embarks on a continuous circumnavigation of the 3D world:
// HERO (t=0) → Open Sea → Prologue Mist (t≈0.50) → Southern Sea → HERO (t=1.0)
//
// Constructed with symmetric incoming (P7) and outgoing (P1) points collinear
// with the initial heading vector T0, guaranteeing C1 position and tangent continuity.

export const SHIP_HERO_POS = new THREE.Vector3(43, -1, -191.2);
export const SHIP_HERO_ROTATION = 5.7; // radians (~326.5 deg)

// Heading unit vector at Hero: T0 = (sin(5.7), 0, cos(5.7))
const T0_X = Math.sin(SHIP_HERO_ROTATION); // -0.5506855
const T0_Z = Math.cos(SHIP_HERO_ROTATION); //  0.8347127

const COLLINEAR_DIST = 500;

const P0 = new THREE.Vector3().copy(SHIP_HERO_POS);
const P1 = new THREE.Vector3(P0.x + T0_X * COLLINEAR_DIST, -1, P0.z + T0_Z * COLLINEAR_DIST); // (-232.34, -1, 226.16) - Harbor exit
const P2 = new THREE.Vector3(-800, -1, 750);    // Northern open sea
const P3 = new THREE.Vector3(-1550, -1, 500);   // Northern horizon arc
const P4 = new THREE.Vector3(-1900, -1, -300);  // Approaching western misty waters
const P5 = new THREE.Vector3(-1750, -1, -1100); // Prologue waters (t ≈ 0.50)
const P6 = new THREE.Vector3(-1100, -1, -1900); // Southern sea transition
const P7 = new THREE.Vector3(-200, -1, -2250);  // Distant southern ocean
const P8 = new THREE.Vector3(750, -1, -1950);   // Sweeping eastward
const P9 = new THREE.Vector3(1200, -1, -1250);  // Eastern sea return arc
const P10 = new THREE.Vector3(P0.x - T0_X * COLLINEAR_DIST, -1, P0.z - T0_Z * COLLINEAR_DIST); // (318.34, -1, -608.56) - Collinear approach corridor

export const worldTrajectorySpline = new THREE.CatmullRomCurve3(
  [P0, P1, P2, P3, P4, P5, P6, P7, P8, P9, P10],
  true, // Closed loop
  "catmullrom",
  0.5 // Centripetal parameterization for smooth curvature with no loops
);

// Landmark coordinates share the trajectory's arc-length parameter.
export const ports = DESTINATIONS.flatMap(({id,progressRange})=>{
  if (!progressRange) return [];
  const [start,end]=progressRange, mid=(start+end)/2;
  const p=worldTrajectorySpline.getPointAt(mid);
  const dir=worldTrajectorySpline.getTangentAt(mid);
  const side=id==="fishman-island" || id==="lost-navigation" ? 1 : -1;
  return [{id,start,mid,end,side,x:p.x-dir.z*side*66,z:p.z+dir.x*side*66,
    yaw:Math.atan2(-dir.x,-dir.z)}];
});

// Keep the shoreline shader and the village on the same stretch of coast.
export const homePort = { id: "home", x: 51, z: -252, yaw: 0 };
const shoalRadius: Record<string, number> = {
  home:22, "water-7":32, marineford:35, egghead:31, loguetown:32,
  "fishman-island":28, "lost-navigation":24,
};
export const coasts = [homePort, ...ports].filter(p=>shoalRadius[p.id])
  .map(p=>new THREE.Vector3(p.x,p.z,shoalRadius[p.id]));

// Reusable scratch vectors to prevent GC pressure in useFrame
const _pos = new THREE.Vector3();
const _tangent = new THREE.Vector3();
const _nextTangent = new THREE.Vector3();

export interface ShipWorldTransform {
  position: THREE.Vector3;
  rotationY: number;
  tangent: THREE.Vector3;
  bankRoll: number;
}

/**
 * Returns the exact 3D world position, heading (rotationY), tangent, and bank angle
 * along the closed world trajectory for any progress t in [0, 1].
 */
export function getShipWorldTransform(t: number): ShipWorldTransform {
  // Normalize t to [0, 1)
  const normT = ((t % 1.0) + 1.0) % 1.0;

  worldTrajectorySpline.getPointAt(normT, _pos);
  worldTrajectorySpline.getTangentAt(normT, _tangent);

  // Compute heading from forward tangent (Three.js standard: local +Z is bow)
  let heading = Math.atan2(_tangent.x, _tangent.z);
  if (heading < 0) {
    heading += Math.PI * 2;
  }

  // Calculate curvature for subtle ship banking into turns
  const dt = 0.01;
  const nextT = (normT + dt) % 1.0;
  worldTrajectorySpline.getTangentAt(nextT, _nextTangent);
  let nextHeading = Math.atan2(_nextTangent.x, _nextTangent.z);
  if (nextHeading < 0) {
    nextHeading += Math.PI * 2;
  }
  let dYaw = nextHeading - heading;
  if (dYaw > Math.PI) dYaw -= Math.PI * 2;
  if (dYaw < -Math.PI) dYaw += Math.PI * 2;

  // Gentle banking roll proportional to turn rate
  const bankRoll = THREE.MathUtils.clamp(-dYaw * 1.8, -0.08, 0.08);

  return {
    position: _pos,
    rotationY: heading,
    tangent: _tangent,
    bankRoll,
  };
}

// Fixed camera offset from ship at Hero resting state
const HERO_CAM_OFFSET = new THREE.Vector3(
  0 - SHIP_HERO_POS.x,       // -43
  100 - SHIP_HERO_POS.y,     // 101
  -90 - SHIP_HERO_POS.z      // 101.2
);

const HERO_LOOKAT_OFFSET = new THREE.Vector3(
  0 - SHIP_HERO_POS.x,       // -43
  50 - SHIP_HERO_POS.y,      //  51
  -150 - SHIP_HERO_POS.z     //  41.2
);

const _camPos = new THREE.Vector3();
const _lookAt = new THREE.Vector3();

export interface CameraWorldTransform {
  position: THREE.Vector3;
  lookAt: THREE.Vector3;
}

/**
 * Returns dynamic cinematic camera position and look-at target.
 * - At Hero (t=0 & t=1): Exactly matches (0, 100, -90) looking at (0, 50, -150).
 * - During voyage: Unlocks camera gaze from the rigid Hero offset, letting the ship
 *   visibly traverse across the center, left, right, foreground, and background of the screen.
 * - Adds dynamic lead-room and elevation variation for grand spatial scale.
 */
export function getCameraWorldTransform(
  shipPosition: THREE.Vector3,
  t: number,
  shipTangent?: THREE.Vector3
): CameraWorldTransform {
  const normT = ((t % 1.0) + 1.0) % 1.0;
  const distFromHero = Math.min(normT, 1.0 - normT);

  // Smooth blend weight for Hero harbor framing (1.0 at Hero, 0.0 out in open sea)
  const heroWeight = Math.max(0, 1.0 - distFromHero * 16.5);
  const wHero = heroWeight * heroWeight * (3 - 2 * heroWeight); // smoothstep

  // Blend angles, not opposite offsets: the camera must never pass through the ship.
  const yaw = shipTangent ? Math.atan2(-shipTangent.x, -shipTangent.z) : 0;
  const port = ports.find(p=>Math.abs(normT-p.mid)<.04);
  const approach = port ? 1 - THREE.MathUtils.smoothstep(Math.abs(normT-port.mid),0,.04) : 0;
  const orbit = yaw * (1 - wHero);
  const pullback = port?.id === "skypiea" ? 111 : port?.id === "egghead" ? 85 :
    port?.id === "water-7" || port?.id === "marineford" ? 82 : 65;
  const radius = THREE.MathUtils.lerp(130 + pullback*approach - Math.cos(normT * Math.PI * 2) * 12,
    Math.hypot(HERO_CAM_OFFSET.x, HERO_CAM_OFFSET.z), wHero);
  const bearing = orbit + Math.atan2(HERO_CAM_OFFSET.x, HERO_CAM_OFFSET.z) * wHero;
  const dip = Math.sin(normT * Math.PI) * 18;

  _camPos.set(
    shipPosition.x + radius * Math.sin(bearing),
    shipPosition.y + THREE.MathUtils.lerp(30 - dip * .2, HERO_CAM_OFFSET.y, wHero),
    shipPosition.z + radius * Math.cos(bearing)
  );
  _lookAt.set(
    shipPosition.x + (HERO_LOOKAT_OFFSET.x * Math.cos(orbit) + HERO_LOOKAT_OFFSET.z * Math.sin(orbit)) * wHero,
    shipPosition.y + THREE.MathUtils.lerp(10, HERO_LOOKAT_OFFSET.y, wHero * wHero),
    shipPosition.z + (HERO_LOOKAT_OFFSET.z * Math.cos(orbit) - HERO_LOOKAT_OFFSET.x * Math.sin(orbit)) * wHero
  );

  if(port){
    const elevation=port.id==="skypiea"?36:port.id==="egghead"?16:9;
    _camPos.y+=elevation*approach;
    if (port.id==="skypiea" || port.id==="egghead") _lookAt.y += approach * 24;
    else _lookAt.y += approach * 4;
    const pan=approach * port.side * 36;
    _lookAt.x += Math.cos(orbit)*pan;
    _lookAt.z -= Math.sin(orbit)*pan;
  }

  return {
    position: _camPos,
    lookAt: _lookAt,
  };
}
