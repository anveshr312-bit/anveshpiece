"use client";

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
  const heroWeight = Math.max(0, 1.0 - distFromHero * 7.5);
  const wHero = heroWeight * heroWeight * (3 - 2 * heroWeight); // smoothstep

  // Gaze target (lookAt):
  // At Hero, looks 43 units left of ship to frame title reflection on water.
  // During voyage, centers on the ship and sweeps dynamically across the viewport,
  // allowing the ship to naturally traverse substantial screen space!
  const lookAtLateral = THREE.MathUtils.lerp(
    HERO_LOOKAT_OFFSET.x, // -43 at Hero
    Math.sin(normT * Math.PI * 2) * 18.0, // sweeps smoothly across voyage
    1.0 - wHero
  );

  const lookAtForward = THREE.MathUtils.lerp(
    HERO_LOOKAT_OFFSET.z, // 41.2 at Hero
    shipTangent ? shipTangent.z * 7.0 : 0,
    1.0 - wHero
  );

  // Subtle elevation dip during the misty midpoint
  const dip = Math.sin(normT * Math.PI) * 18;

  // Camera chase offset:
  // At Hero: (-43, 101, 101.2) -> produces exact (0, 100, -90)
  // During voyage: Camera elevation and distance modulate so the ship visibly grows in foreground
  // and recedes toward the horizon as it navigates deep water!
  const camChaseX = THREE.MathUtils.lerp(
    HERO_CAM_OFFSET.x, // -43 at Hero
    -Math.sin(normT * Math.PI * 2) * 24.0,
    1.0 - wHero
  );

  const camChaseY = THREE.MathUtils.lerp(
    HERO_CAM_OFFSET.y, // 101 at Hero
    110 - dip,
    1.0 - wHero
  );

  const camChaseZ = THREE.MathUtils.lerp(
    HERO_CAM_OFFSET.z, // 101.2 at Hero
    115 - Math.cos(normT * Math.PI * 2) * 28.0,
    1.0 - wHero
  );

  _camPos.set(
    shipPosition.x + camChaseX,
    shipPosition.y + camChaseY,
    shipPosition.z + camChaseZ
  );

  _lookAt.set(
    shipPosition.x + lookAtLateral,
    shipPosition.y + THREE.MathUtils.lerp(8, HERO_LOOKAT_OFFSET.y, wHero),
    shipPosition.z + lookAtForward
  );

  return {
    position: _camPos,
    lookAt: _lookAt,
  };
}
