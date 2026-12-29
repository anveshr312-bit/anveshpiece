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

// ─── MASTER BOUNDING-BOX NORMALIZATION & SCALE MODE ─────────────────────────
// Thousand Sunny (thousand_sunny_v1.glb) raw length = 5241.87 × SHIP_SCALE(0.004) = 20.97 world units.
// 1.0 normalized Sunny unit = SUNNY_WORLD_LENGTH (canon 39m length, 56m mast height).
export const SUNNY_WORLD_LENGTH = 20.97;

export type ScaleMode = "GAME" | "LORE";
// Switch to "LORE" for canon pixel-scaled island multipliers relative to the 39m Thousand Sunny.
export const SCALE_MODE: ScaleMode = "GAME";

export const ISLAND_SCALE_RATIOS: Record<ScaleMode, Record<string, number>> = {
  GAME: {
    home: 24.0,             // Foosha Village: 24× Sunny (~503.3 units wide — proud coastal village hero scale)
    loguetown: 30.0,        // Loguetown: 30× Sunny (~629.1 units wide)
    marineford: 60.0,       // Marineford: 60× Sunny (~1,258 units wide)
    "water-7": 70.0,        // Water 7: 70× Sunny (~1,468 units wide)
    egghead: 140.0,         // Egghead Island: 140× Sunny (~2,936 units wide)
    skypiea: 24.0,          // Upper sky island landmark (~503 units)
    "fishman-island": 18.0, // Deep-sea reef (~377 units)
    "lost-navigation": 4.0, // Small uncharted wreck (~84 units)
  },
  LORE: {
    home: 12.0,             // ~470 m
    loguetown: 40.0,        // ~1.5 km
    marineford: 85.0,       // ~3.3 km
    "water-7": 105.0,       // ~4.1 km
    egghead: 1300.0,        // ~50 km
    skypiea: 48.0,
    "fishman-island": 36.0,
    "lost-navigation": 4.0,
  },
};

export function getIslandTargetWidth(id: string): number {
  const ratio = ISLAND_SCALE_RATIOS[SCALE_MODE][id] ?? 15.0;
  return ratio * SUNNY_WORLD_LENGTH;
}

// Winding real-world Grand Line sea route expanded for normalized Game-Scale islands
// (15× Foosha, 30× Loguetown, 60× Marineford, 70× Water 7, 140× Egghead — zero collisions).
const COLLINEAR_DIST = 720;

const P0 = new THREE.Vector3().copy(SHIP_HERO_POS);
const P1 = new THREE.Vector3(P0.x + T0_X * 520, -1, P0.z + T0_Z * 520);
const P2 = new THREE.Vector3(-950, -1, 1650);
const P3 = new THREE.Vector3(-3200, -1, 2500);
const P4 = new THREE.Vector3(-5600, -1, 1300);
const P5 = new THREE.Vector3(-6400, -1, -1400);
const P6 = new THREE.Vector3(-7600, -1, -4300);
const P7 = new THREE.Vector3(-5400, -1, -7200);
const P8 = new THREE.Vector3(-2200, -1, -6800);
const P9 = new THREE.Vector3(200, -1, -8200);
const P10 = new THREE.Vector3(3100, -1, -6500);
const P11 = new THREE.Vector3(3600, -1, -3400);
const P12 = new THREE.Vector3(2100, -1, -1550);
const P13 = new THREE.Vector3(P0.x - T0_X * COLLINEAR_DIST, -1, P0.z - T0_Z * COLLINEAR_DIST);

export const worldTrajectorySpline = new THREE.CatmullRomCurve3(
  [P0, P1, P2, P3, P4, P5, P6, P7, P8, P9, P10, P11, P12, P13],
  true, // Closed loop
  "catmullrom",
  0.5 // Centripetal parameterization for smooth curvature with no loops
);

// Aspect-height ratios (height / horizontal width) from measured Box3 land dimensions
const LAND_HEIGHT_ASPECT: Record<string, number> = {
  home: 33.2 / 153.7,
  "water-7": 74.4 / 211.8,
  marineford: 264.0 / 871.2,
  egghead: 118.0 / 107.6,
  loguetown: 32.1 / 139.2,
  skypiea: 129.0 / 204.0,
  "fishman-island": 54.0 / 63.5,
  "lost-navigation": 25.0 / 51.0,
};

// World-space island footprints derived directly from SUNNY_WORLD_LENGTH × ISLAND_SCALE_RATIOS[SCALE_MODE]
export const geography: Record<string, { scale: number; radius: number; height: number; targetWidth: number }> = Object.fromEntries(
  Object.keys(ISLAND_SCALE_RATIOS[SCALE_MODE]).map((id) => {
    const targetWidth = getIslandTargetWidth(id);
    const radius = targetWidth * 0.5;
    const height = targetWidth * (LAND_HEIGHT_ASPECT[id] ?? 0.35);
    return [id, { scale: 1, radius, height, targetWidth }];
  })
);

// Alternate islands across BOTH port (+1, left) and starboard (-1, right) sides
const PORT_SIDES: Record<string, number> = {
  "lost-navigation": 1,
  "water-7": -1,
  marineford: 1,
  egghead: -1,
  loguetown: 1,
  skypiea: -1,
  "fishman-island": 1,
};

// Landmark coordinates share the trajectory's arc-length parameter.
export const ports = DESTINATIONS.flatMap(({id,progressRange})=>{
  if (!progressRange) return [];
  const [start,end]=progressRange, mid=(start+end)/2;
  const p=worldTrajectorySpline.getPointAt(mid);
  const dir=worldTrajectorySpline.getTangentAt(mid);
  const side=PORT_SIDES[id] ?? -1;
  const clearance = id === "egghead" ? 240 : (id === "water-7" || id === "marineford") ? 140 : 95;
  const reach=geography[id].radius+clearance;
  // Orient Water 7 & Marineford front facades (+Z in glTF) directly toward the arrival camera on either side
  const yaw=id==="water-7"
    ? Math.atan2(dir.z*side,-dir.x*side)+.92*side
    : id==="marineford"
      ? Math.atan2(dir.z*side,-dir.x*side)+1.02*side
      : Math.atan2(-dir.x,-dir.z)-side*.55;
  return [{id,start,mid,end,side,x:p.x-dir.z*side*reach,z:p.z+dir.x*side*reach,yaw}];
});

// Positioned cleanly behind the hero bay with wide open water (131 units clear ahead of Sunny)
export const homePort={id:"home",x:-125,z:-535,yaw:0};
export const coasts=[homePort,...ports].filter(p=>p.id!=="skypiea")
  .map(p=>new THREE.Vector3(p.x,p.z,geography[p.id].radius));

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
  shipTangent?: THREE.Vector3,
  aspect=16/9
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
  const size=port?geography[port.id]:null;
  const large=size && size.radius>80;
  // Distance is based on the horizontal field of view. Move back on
  // narrow displays, without stretching the scene or its reflection.
  const narrow=1-THREE.MathUtils.smoothstep(aspect,.46,.82);
  const distance=large
    ? (port?.id==="water-7" ? size.radius*2.42 : port?.id==="marineford" ? size.radius*2.52 : port?.id==="egghead" ? size.radius*5.65 : size.radius*3.24)+145*narrow
    : 191+96*narrow;
  const chase=130-Math.cos(normT*Math.PI*2)*12;
  const radius = THREE.MathUtils.lerp(THREE.MathUtils.lerp(chase,distance,approach),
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

  if(port && size){
    const side=approach*port.side;
    const isEpic = port.id==="water-7" || port.id==="marineford" || port.id==="egghead" || port.id==="skypiea";
    const lateral=side*(port.id==="egghead"?220:port.id==="marineford"?160:isEpic?140:28);
    _camPos.x-=Math.cos(orbit)*lateral;
    _camPos.z+=Math.sin(orbit)*lateral;
    // Dramatic heroic framing scaled proportionally to each normalized island's silhouette
    // Keeps Thousand Sunny clearly inside the lower-third foreground while framing the full landmark.
    const camElev = port.id==="water-7" ? size.height*0.18
      : port.id==="marineford" ? size.height*0.22
      : port.id==="skypiea" ? size.height*0.42
      : port.id==="egghead" ? size.height*0.18
      : large ? size.height*0.28 : 11;
    _camPos.y+=approach*camElev;
    const lookElev = port.id==="water-7" ? size.height*.32
      : port.id==="marineford" ? size.height*.36
      : port.id==="skypiea" ? size.height*.50
      : port.id==="egghead" ? size.height*.38
      : size.height*.36;
    _lookAt.y+=approach*lookElev;
    // Sweeping horizontal pan frames each island monumentally while keeping the Sunny visible across from it
    let pan=side*(large?size.radius*1.04:48);
    if(port.id==="water-7")pan=side*size.radius*.96;
    if(port.id==="marineford")pan=side*size.radius*.82;
    if(port.id==="egghead")pan=side*size.radius*.56;
    if(port.id==="skypiea")pan=side*size.radius*1.05;
    _lookAt.x += Math.cos(orbit)*pan;
    _lookAt.z -= Math.sin(orbit)*pan;
  }

  return {
    position: _camPos,
    lookAt: _lookAt,
  };
}
