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

// Winding real-world Grand Line sea route (NOT a perfect circle):
// Sweeps out southwest from Foosha harbor -> curves RIGHT around Uncharted Reef ->
// bends LEFT past colossal Water 7 -> long channel curving RIGHT to Marineford ->
// dramatic outer western bend & inward S-curve bay into Egghead -> zigzags past
// Loguetown -> Skypiea -> Fish-Man Island -> clean deep-water return EAST of Foosha.
const COLLINEAR_DIST = 480;

const P0 = new THREE.Vector3().copy(SHIP_HERO_POS);
const P1 = new THREE.Vector3(P0.x + T0_X * 360, -1, P0.z + T0_Z * 360);
const P2 = new THREE.Vector3(-420, -1, 680);
const P3 = new THREE.Vector3(-1180, -1, 860);
const P4 = new THREE.Vector3(-1880, -1, 420);
const P5 = new THREE.Vector3(-2120, -1, -480);
const P6 = new THREE.Vector3(-2620, -1, -1350);
const P7 = new THREE.Vector3(-1980, -1, -2180);
const P8 = new THREE.Vector3(-1020, -1, -2060);
const P9 = new THREE.Vector3(-240, -1, -2680);
const P10 = new THREE.Vector3(820, -1, -2420);
const P11 = new THREE.Vector3(1480, -1, -1620);
const P12 = new THREE.Vector3(1060, -1, -820);
const P13 = new THREE.Vector3(P0.x - T0_X * COLLINEAR_DIST, -1, P0.z - T0_Z * COLLINEAR_DIST);

export const worldTrajectorySpline = new THREE.CatmullRomCurve3(
  [P0, P1, P2, P3, P4, P5, P6, P7, P8, P9, P10, P11, P12, P13],
  true, // Closed loop
  "catmullrom",
  0.5 // Centripetal parameterization for smooth curvature with no loops
);

// Units are shared by the route, camera, foam and LOD.
export const geography:Record<string,{scale:number;radius:number;height:number}>={
  home: {scale:3.4,radius:195,height:120},
  "water-7": {scale:3.4,radius:162,height:155},
  marineford: {scale:3.2,radius:262,height:155},
  egghead: {scale:3.25,radius:101,height:124},
  loguetown: {scale:3.15,radius:106,height:75},
  skypiea: {scale:1.68,radius:102,height:129},
  "fishman-island": {scale:3.4,radius:108,height:92},
  "lost-navigation": {scale:1.45,radius:37,height:36},
};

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
  const reach=geography[id].radius+78;
  // Orient Water 7 & Marineford front facades (+Z in glTF) directly toward the arrival camera on either side
  const yaw=id==="water-7"
    ? Math.atan2(dir.z*side,-dir.x*side)+.92*side
    : id==="marineford"
      ? Math.atan2(dir.z*side,-dir.x*side)+1.02*side
      : Math.atan2(-dir.x,-dir.z)-side*.55;
  return [{id,start,mid,end,side,x:p.x-dir.z*side*reach,z:p.z+dir.x*side*reach,yaw}];
});

// Positioned cleanly behind the hero bay with wide open water on both departure AND return arcs
export const homePort={id:"home",x:-120,z:-475,yaw:0};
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
    ? (port?.id==="water-7" ? size.radius*2.42 : port?.id==="marineford" ? size.radius*2.52 : size.radius*3.24)+145*narrow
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
    const lateral=side*(port.id==="marineford"?74:isEpic?68:14);
    _camPos.x-=Math.cos(orbit)*lateral;
    _camPos.z+=Math.sin(orbit)*lateral;
    // Dramatic low-angle heroic swells for epic landmarks (sweeping up as the ship closes in)
    const camElev = port.id==="water-7" ? 20
      : port.id==="marineford" ? 24
      : port.id==="skypiea" ? 54
      : port.id==="egghead" ? 36
      : large ? 42 : 11;
    _camPos.y+=approach*camElev;
    const lookElev = port.id==="water-7" ? size.height*.35-2
      : port.id==="marineford" ? size.height*.39-4
      : port.id==="skypiea" ? size.height*.52
      : size.height*.40-8;
    _lookAt.y+=approach*lookElev;
    // Sweeping horizontal pan frames each island monumentally while keeping the Sunny visible across from it
    let pan=side*(large?size.radius*1.08:48);
    if(port.id==="water-7")pan=side*size.radius*.96;
    if(port.id==="marineford")pan=side*size.radius*.82;
    if(port.id==="skypiea")pan=side*size.radius*1.05;
    _lookAt.x += Math.cos(orbit)*pan;
    _lookAt.z -= Math.sin(orbit)*pan;
  }

  return {
    position: _camPos,
    lookAt: _lookAt,
  };
}
