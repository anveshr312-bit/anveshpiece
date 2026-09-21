"use client";

import * as THREE from "three";

// ─── WORLD PHASE ─────────────────────────────────────────────────────────────
// The single source of truth for the cinematic descent.
// Every system subscribes to this instead of maintaining its own thresholds.

export enum WorldPhase {
  SPACE           = 'SPACE',
  HIGH_ATMOSPHERE = 'HIGH_ATMOSPHERE',
  WHITEOUT        = 'WHITEOUT',
  BREAKTHROUGH    = 'BREAKTHROUGH',
  OCEAN           = 'OCEAN',
  FREE_ROAM       = 'FREE_ROAM',
}

// ─── SCROLL BOUNDARIES ───────────────────────────────────────────────────────
// Scroll progress (0 → 1). Defined once, imported everywhere.
export const SCROLL_BOUNDARIES = {
  SPACE_END:         0.15,
  HIGH_ATMO_END:     0.25,
  WHITEOUT_END:      0.35,
  BREAKTHROUGH_END:  0.40,
  OCEAN_END:         1.00,
} as const;

// Ordered phase list for comparison helpers
const PHASE_ORDER: WorldPhase[] = [
  WorldPhase.SPACE,
  WorldPhase.HIGH_ATMOSPHERE,
  WorldPhase.WHITEOUT,
  WorldPhase.BREAKTHROUGH,
  WorldPhase.OCEAN,
  WorldPhase.FREE_ROAM,
];

// ─── PHASE COMPUTATION ──────────────────────────────────────────────────────
export interface PhaseInfo {
  phase: WorldPhase;
  /** 0→1 progress within the current phase */
  phaseProgress: number;
  /** The scroll progress where current phase started */
  phaseStartProgress: number;
  /** The scroll progress where current phase ends */
  phaseEndProgress: number;
}

export function computeWorldPhase(progress: number, isFreeRoam: boolean): PhaseInfo {
  if (isFreeRoam) {
    return {
      phase: WorldPhase.FREE_ROAM,
      phaseProgress: 1,
      phaseStartProgress: 0,
      phaseEndProgress: 1,
    };
  }

  const B = SCROLL_BOUNDARIES;

  if (progress <= B.SPACE_END) {
    const start = 0;
    const end = B.SPACE_END;
    return {
      phase: WorldPhase.SPACE,
      phaseProgress: THREE.MathUtils.clamp((progress - start) / (end - start), 0, 1),
      phaseStartProgress: start,
      phaseEndProgress: end,
    };
  }

  if (progress <= B.HIGH_ATMO_END) {
    const start = B.SPACE_END;
    const end = B.HIGH_ATMO_END;
    return {
      phase: WorldPhase.HIGH_ATMOSPHERE,
      phaseProgress: THREE.MathUtils.clamp((progress - start) / (end - start), 0, 1),
      phaseStartProgress: start,
      phaseEndProgress: end,
    };
  }

  if (progress <= B.WHITEOUT_END) {
    const start = B.HIGH_ATMO_END;
    const end = B.WHITEOUT_END;
    return {
      phase: WorldPhase.WHITEOUT,
      phaseProgress: THREE.MathUtils.clamp((progress - start) / (end - start), 0, 1),
      phaseStartProgress: start,
      phaseEndProgress: end,
    };
  }

  if (progress <= B.BREAKTHROUGH_END) {
    const start = B.WHITEOUT_END;
    const end = B.BREAKTHROUGH_END;
    return {
      phase: WorldPhase.BREAKTHROUGH,
      phaseProgress: THREE.MathUtils.clamp((progress - start) / (end - start), 0, 1),
      phaseStartProgress: start,
      phaseEndProgress: end,
    };
  }

  const start = B.BREAKTHROUGH_END;
  const end = B.OCEAN_END;
  return {
    phase: WorldPhase.OCEAN,
    phaseProgress: THREE.MathUtils.clamp((progress - start) / (end - start), 0, 1),
    phaseStartProgress: start,
    phaseEndProgress: end,
  };
}

// ─── HELPERS ─────────────────────────────────────────────────────────────────

/** Returns true if `current` is at or past `target` in the descent order. */
export function isPhaseAtLeast(current: WorldPhase, target: WorldPhase): boolean {
  return PHASE_ORDER.indexOf(current) >= PHASE_ORDER.indexOf(target);
}

/** Returns true if `current` is before `target` in the descent order. */
export function isPhaseBefore(current: WorldPhase, target: WorldPhase): boolean {
  return PHASE_ORDER.indexOf(current) < PHASE_ORDER.indexOf(target);
}

/**
 * Compute a 0→1 lerp factor for a transition that spans across two adjacent phases.
 */
export function crossPhaseLerp(
  progress: number,
  fadeStartProgress: number,
  fadeEndProgress: number,
): number {
  return THREE.MathUtils.clamp(
    (progress - fadeStartProgress) / (fadeEndProgress - fadeStartProgress),
    0,
    1,
  );
}
