"use client";

import React, { MutableRefObject, useRef, useMemo } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { useInputSystem } from "./InputSystem";
import { PhaseInfo, WorldPhase } from "./WorldPhase";

// ─── CAMERA CONSTANTS ────────────────────────────────────────────────────────
const BASE_FOV = 25;
const MAX_FOV = 65;
const FOV_VELOCITY_SCALE = 40;

// ─── EASY TWEAKS: FINAL CAMERA RESTING POSITION ──────────────────────────────
// To change how close the camera gets to the ocean at the end of the scroll,
// simply increase FINAL_CAMERA_HEIGHT (e.g. from 4 to 12).
// The look-at spline will automatically adjust to keep the horizon level!
export const FINAL_CAMERA_HEIGHT = 100; 
export const FINAL_CAMERA_Z = -90;

// To change how much ocean vs sky you see in the final shot (the tilt/pitch),
// change this value. If the camera height is 40, making this 0 will force the 
// camera to look sharply down at the ocean, filling the screen with water!
export const FINAL_LOOK_AT_HEIGHT = 50;

// This controls how incredibly high in the sky you are the exact moment the 
// clouds part. You will descend from this height down to FINAL_CAMERA_HEIGHT.
const BREAKTHROUGH_HEIGHT = 400;

// Turbulence parameters
const TURBULENCE_PHASES = new Set([WorldPhase.HIGH_ATMOSPHERE, WorldPhase.WHITEOUT]);
const MAX_TURBULENCE = 0.08;

// ─── SCROLL BUDGET ALLOCATION ────────────────────────────────────────────────
// Maps scroll progress (0→1) to desired spline t (0→1).
// This guarantees that at specific scroll percentages, we are exactly at specific
// physical control points on the uniform splines.
function scrollToDesiredT(scrollProgress: number): number {
  const segments = [
    { scrollEnd: 0.15, tStart: 0.00, tEnd: 0.25 }, // SPACE
    { scrollEnd: 0.35, tStart: 0.25, tEnd: 0.50 }, // ATMO -> WHITEOUT
    { scrollEnd: 0.40, tStart: 0.50, tEnd: 0.60 }, // BREAKTHROUGH
    { scrollEnd: 1.00, tStart: 0.60, tEnd: 1.00 }, // OCEAN APPROACH
  ];

  let prevScrollEnd = 0;
  for (const seg of segments) {
    if (scrollProgress <= seg.scrollEnd) {
      const segProgress = (scrollProgress - prevScrollEnd) / (seg.scrollEnd - prevScrollEnd);
      const smoothed = segProgress * segProgress * (3 - 2 * segProgress);
      return THREE.MathUtils.lerp(seg.tStart, seg.tEnd, smoothed);
    }
    prevScrollEnd = seg.scrollEnd;
  }
  return 1;
}

// ─── SPLINE DEFINITIONS ─────────────────────────────────────────────────────
// We split the cinematic into two completely separate splines.
// This prevents the massive 400-unit ocean drop from "pulling" on the camera
// during the Earth approach (which causes the Earth to shrink).

function createSpaceCameraSpline(): THREE.CatmullRomCurve3 {
  return new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 15, 120),    // t=0.0 Space start
    new THREE.Vector3(0, 12, 60),     // t=0.5 Approach
    new THREE.Vector3(0, 7.3, 0),     // t=1.0 Plunging exactly into the clouds
  ], false, "catmullrom", 0.5);
}

function createOceanCameraSpline(): THREE.CatmullRomCurve3 {
  return new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, BREAKTHROUGH_HEIGHT, 0), // t=0.0 Emerging high above ocean
    new THREE.Vector3(0, THREE.MathUtils.lerp(BREAKTHROUGH_HEIGHT, FINAL_CAMERA_HEIGHT, 0.7), FINAL_CAMERA_Z / 2), // t=0.5 Drone approach
    new THREE.Vector3(0, FINAL_CAMERA_HEIGHT, FINAL_CAMERA_Z), // t=1.0 Final rest
  ], false, "catmullrom", 0.5);
}

function createSpaceLookAtSpline(): THREE.CatmullRomCurve3 {
  return new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, 0),       // t=0.0 Looking at globe
    new THREE.Vector3(0, 0, 0),       // t=0.5 Looking at globe
    new THREE.Vector3(0, -20, -10),   // t=1.0 Looking straight down into clouds
  ], false, "catmullrom", 0.5);
}

function createOceanLookAtSpline(): THREE.CatmullRomCurve3 {
  return new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, -20, -10),   // t=0.0 Looking straight down at breakthrough
    new THREE.Vector3(0, FINAL_LOOK_AT_HEIGHT - 4, FINAL_CAMERA_Z - 20), // t=0.5 Slowly tilting up
    new THREE.Vector3(0, FINAL_LOOK_AT_HEIGHT, FINAL_CAMERA_Z - 60),     // t=1.0 Gaze tilt
  ], false, "catmullrom", 0.5);
}

// ─── CAMERA SYSTEM COMPONENT ─────────────────────────────────────────────────
export function CameraSystem({
  progressRef,
  isFreeRoam,
  descentDistanceRef,
  velocityRef,
  phaseInfoRef,
}: {
  progressRef: MutableRefObject<number>;
  isFreeRoam: boolean;
  descentDistanceRef: MutableRefObject<number>;
  velocityRef: MutableRefObject<number>;
  phaseInfoRef: MutableRefObject<PhaseInfo>;
}) {
  const { camera } = useThree();
  const { keys, rot } = useInputSystem(isFreeRoam);
  const freeroamPos = useRef({ x: 0, h: 5, y: 4 });

  // Smoothing state
  const springState = useRef({
    currentT: 0,
    velocity: 0,
  });

  const turbulenceOffset = useRef(new THREE.Vector3());
  const turbulenceSeed = useRef(Math.random() * 1000);

  const spaceCamSpline = useMemo(() => createSpaceCameraSpline(), []);
  const oceanCamSpline = useMemo(() => createOceanCameraSpline(), []);
  const spaceLookSpline = useMemo(() => createSpaceLookAtSpline(), []);
  const oceanLookSpline = useMemo(() => createOceanLookAtSpline(), []);

  const _pos = useMemo(() => new THREE.Vector3(), []);
  const _lookAt = useMemo(() => new THREE.Vector3(), []);

  useFrame((state, delta) => {
    delta = Math.min(delta, 0.1); 

    if (!isFreeRoam) {
      // ── Layer 1: Scroll → Desired t ──────────────────────────────────────
      const desiredT = scrollToDesiredT(progressRef.current);

      // ── Layer 2: Exponential Smoothing (Zero Overshoot/Bounce) ───────────
      const spring = springState.current;
      const previousT = spring.currentT;
      // Use MathUtils.damp for framerate-independent, critically-damped easing
      spring.currentT = THREE.MathUtils.damp(spring.currentT, desiredT, 4.0, delta);
      spring.velocity = (spring.currentT - previousT) / delta;

      // ── Layer 3: Spline Evaluation (Decoupled Halves) ────────────────────
      const t = spring.currentT;
      if (t < 0.5) {
        // First half of cinematic: Space to Clouds
        const localT = t * 2.0; // map 0.0-0.5 to 0.0-1.0
        spaceCamSpline.getPoint(localT, _pos);
        spaceLookSpline.getPoint(localT, _lookAt);
      } else {
        // Second half of cinematic: Ocean Drop
        const localT = (t - 0.5) * 2.0; // map 0.5-1.0 to 0.0-1.0
        oceanCamSpline.getPoint(localT, _pos);
        oceanLookSpline.getPoint(localT, _lookAt);

        // ── Cinematic Drift ────────────────────────────────────────────────
        // When the scroll is almost finished (localT > 0.9), introduce an infinite, 
        // slow, time-based drift so the scene feels alive and moving.
        const driftIntensity = Math.max(0, (localT - 0.9) * 10.0); // 0 at 0.9, 1 at 1.0
        if (driftIntensity > 0) {
          const time = state.clock.elapsedTime;
          // Slowly orbit/pan around the ship (reduced radius and speed for subtlety)
          _pos.x += Math.sin(time * 0.05) * 8.0 * driftIntensity;
          _pos.z += Math.cos(time * 0.04) * 5.0 * driftIntensity;
          _pos.y += Math.sin(time * 0.03) * 1.5 * driftIntensity; // slight bobbing
        }
      }

      // ── Subtle X-drift during WHITEOUT ───────────────────────────────────
      const phase = phaseInfoRef.current.phase;
      if (phase === WorldPhase.WHITEOUT || phase === WorldPhase.HIGH_ATMOSPHERE) {
        _pos.x += Math.sin(t * Math.PI * 3) * 0.3;
      }

      // ── Turbulence (atmospheric buffeting) ───────────────────────────────
      if (TURBULENCE_PHASES.has(phase)) {
        const speed = Math.abs(spring.velocity);
        const intensity = Math.min(speed * speed * 2, MAX_TURBULENCE);
        const time = state.clock.elapsedTime + turbulenceSeed.current;
        turbulenceOffset.current.set(
          Math.sin(time * 13.7) * intensity,
          Math.sin(time * 17.3) * intensity * 0.7,
          Math.sin(time * 11.1) * intensity * 0.5,
        );
        _pos.add(turbulenceOffset.current);
      }

      // ── Apply camera ────────────────────────────────────────────────────
      camera.position.copy(_pos);
      camera.lookAt(_lookAt);

      // ── FOV driven by velocity ──────────────────────────────────────────
      const cam = camera as THREE.PerspectiveCamera;
      const speed = Math.abs(spring.velocity);
      const targetFOV = THREE.MathUtils.clamp(
        BASE_FOV + speed * FOV_VELOCITY_SCALE,
        BASE_FOV,
        MAX_FOV,
      );
      cam.fov = THREE.MathUtils.lerp(cam.fov, targetFOV, 0.06);
      cam.updateProjectionMatrix();

      // ── Write shared refs ───────────────────────────────────────────────
      descentDistanceRef.current = camera.position.length();
      velocityRef.current = spring.velocity;

    } else {
      // ── Free Roam Mode ──────────────────────────────────────────────────
      const speed = 20.0 * delta;
      const { yaw, pitch } = rot.current;

      freeroamPos.current.x = camera.position.x;
      freeroamPos.current.h = camera.position.y;
      freeroamPos.current.y = camera.position.z;

      const fx = -Math.sin(yaw) * Math.cos(pitch);
      const fy = Math.sin(pitch);
      const fz = -Math.cos(yaw) * Math.cos(pitch);
      const rx = -Math.sin(yaw - Math.PI / 2);
      const rz = -Math.cos(yaw - Math.PI / 2);

      if (keys.current.w) {
        freeroamPos.current.x += fx * speed;
        freeroamPos.current.h += fy * speed;
        freeroamPos.current.y += fz * speed;
      }
      if (keys.current.s) {
        freeroamPos.current.x -= fx * speed;
        freeroamPos.current.h -= fy * speed;
        freeroamPos.current.y -= fz * speed;
      }
      if (keys.current.a) {
        freeroamPos.current.x -= rx * speed;
        freeroamPos.current.y -= rz * speed;
      }
      if (keys.current.d) {
        freeroamPos.current.x += rx * speed;
        freeroamPos.current.y += rz * speed;
      }
      if (keys.current.space) freeroamPos.current.h += speed;
      if (keys.current.shift) freeroamPos.current.h -= speed;
      freeroamPos.current.h = Math.max(1.5, freeroamPos.current.h);

      camera.position.set(freeroamPos.current.x, freeroamPos.current.h, freeroamPos.current.y);
      camera.rotation.order = "YXZ";
      camera.rotation.y = yaw;
      camera.rotation.x = pitch;

      descentDistanceRef.current = camera.position.length();
      velocityRef.current = 0;
    }
  });

  return null;
}
