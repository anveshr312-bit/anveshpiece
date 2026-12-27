"use client";

import React, { useRef, MutableRefObject, useEffect } from "react";
import { sampleSea } from "./Swell";
import { useFrame } from "@react-three/fiber";
import { useGLTF } from "@react-three/drei";
import * as THREE from "three";
import { PhaseInfo, WorldPhase } from "./WorldPhase";
import { journeyManager, JourneyPhase } from "./JourneyManager";
import { getShipWorldTransform } from "./WorldTrajectory";

// Local Draco decoder — zero external gstatic network fetch
useGLTF.setDecoderPath("/draco/");

export const SUNNY_GLB_PATH = "/models/thousand_sunny_v1.glb";

const SHIP_FINAL_POS = new THREE.Vector3(43, -1, -191.2);
const SHIP_START_POS = new THREE.Vector3(44, -1, -210);
const SHIP_ROTATION = 5.7;
const SHIP_SCALE = 0.004;

export function SunnySystem({
  phaseInfoRef,
  sailingProgressRef,
  reducedMotion = false,
  anisotropy = 4,
}: {
  phaseInfoRef: MutableRefObject<PhaseInfo>;
  sailingProgressRef?: MutableRefObject<number>;
  reducedMotion?: boolean;
  anisotropy?: number;
}) {
  const { scene } = useGLTF(SUNNY_GLB_PATH);
  const shipRef = useRef<THREE.Group>(null);
  const currentPos = useRef(new THREE.Vector3().copy(SHIP_START_POS));
  const lastShipPos = useRef(new THREE.Vector3().copy(SHIP_START_POS));
  const smoothedSailing = useRef(0);
  const entryProgress = useRef(0);
  const spray = useRef<THREE.Points>(null);
  const drops = React.useMemo(() => new Float32Array(96 * 3), []);
  const wind = useRef({ value: 0 });

  // Calibrate GLB materials for crisp sunlight/shadow separation & warm natural timber/sails
  useEffect(() => {
    scene.traverse((child) => {
      if ((child as THREE.Mesh).isMesh) {
        const mesh = child as THREE.Mesh;
        mesh.castShadow = false;
        mesh.receiveShadow = false;
        const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
        for (const mat of materials) {
          if (!(mat instanceof THREE.MeshStandardMaterial)) continue;
          // Preserve authored PBR differences and packed roughness/metalness maps.
          // The two broad, shallow cloth panels in thousand_sunny_v1.glb use Z-up coordinates.
          if (mat.name === "surface_006" || mat.name === "surface_010") {
            mat.onBeforeCompile = shader => {
              shader.uniforms.uWind = wind.current;
              shader.vertexShader = "uniform float uWind;\n" + shader.vertexShader.replace(
                "#include <begin_vertex>",
                `#include <begin_vertex>
                 float span = max(0.,1.-pow(abs(position.x)/1640.,2.));
                 transformed.y += span * (90. * sin(position.z*.006 + uWind*1.7) + 20. * sin(position.x*.009 + uWind*3.6));`
              );
            };
            mat.needsUpdate = true;
          }
          if (mat.map && mat.map.colorSpace !== THREE.SRGBColorSpace) {
            mat.map.colorSpace = THREE.SRGBColorSpace;
            mat.map.needsUpdate = true;
          }
          if (!mat.roughnessMap) mat.roughness = THREE.MathUtils.clamp(mat.roughness, 0.26, 0.94);
          if (mat.map && mat.map.anisotropy !== anisotropy) {
            mat.map.anisotropy = anisotropy;
            mat.map.needsUpdate = true;
          }
        }
      }
    });
    journeyManager.setSunnyReady(true, false);
  }, [scene, anisotropy]);

  useFrame(({clock}, delta) => {
    if (!shipRef.current) return;
    const dt = Math.min(delta, 0.1);

    const { phase } = phaseInfoRef.current;
    const journeyPhase = journeyManager.phase;

    const shouldBeVisible =
      phase === WorldPhase.OCEAN ||
      phase === WorldPhase.FREE_ROAM ||
      journeyPhase === JourneyPhase.ASSEMBLY ||
      journeyPhase === JourneyPhase.MAIN_MENU ||
      journeyPhase === JourneyPhase.DEPARTURE ||
      journeyPhase === JourneyPhase.ENTERING_MIST ||
      journeyPhase === JourneyPhase.PROLOGUE ||
      journeyPhase === JourneyPhase.LEAVING_MIST ||
      journeyPhase === JourneyPhase.EXPLORING ||
      journeyPhase === JourneyPhase.DESTINATION_ENCOUNTER;

    const fullyObscuredInPrologue =
      journeyPhase === JourneyPhase.PROLOGUE && journeyManager.mistIntensity >= 0.95;

    shipRef.current.visible = shouldBeVisible && !fullyObscuredInPrologue;

    if (spray.current) spray.current.visible = false;
    if (!shouldBeVisible) {
      currentPos.current.copy(SHIP_START_POS);
      lastShipPos.current.copy(SHIP_START_POS);
      entryProgress.current = 0;
      smoothedSailing.current = 0;
      return;
    }

    if (fullyObscuredInPrologue) {
      return;
    }

    const motionMul = reducedMotion ? 0.25 : 1.0;
    const t = clock.elapsedTime * (reducedMotion ? .3 : 1);
    wind.current.value = t;

    const targetSailing = sailingProgressRef
      ? sailingProgressRef.current
      : journeyManager.sailingProgress;

    // Snap immediately to target when returning to harbor or resuming Continue Voyage cleanly
    if (journeyPhase === JourneyPhase.MAIN_MENU && journeyManager.returnToOriginPending) {
      smoothedSailing.current = THREE.MathUtils.damp(smoothedSailing.current, 0, 7.5, dt);
      if (Math.abs(smoothedSailing.current) < 0.0005) {
        smoothedSailing.current = 0;
        journeyManager.returnToOriginPending = false;
      }
    } else if (journeyPhase === JourneyPhase.LEAVING_MIST) {
      smoothedSailing.current = targetSailing;
    } else {
      smoothedSailing.current = THREE.MathUtils.damp(
        smoothedSailing.current,
        targetSailing,
        journeyPhase === JourneyPhase.DESTINATION_ENCOUNTER ? 2.4 : 3.4,
        dt
      );
    }

    let headingY = SHIP_ROTATION;
    let bankRoll = 0;

    if (journeyPhase === JourneyPhase.ASSEMBLY) {
      entryProgress.current = THREE.MathUtils.damp(entryProgress.current, 1.0, 2.4, dt);
      currentPos.current.lerpVectors(SHIP_START_POS, SHIP_FINAL_POS, entryProgress.current);
    } else if (
      journeyPhase === JourneyPhase.MAIN_MENU ||
      journeyPhase === JourneyPhase.DEPARTURE ||
      journeyPhase === JourneyPhase.ENTERING_MIST ||
      journeyPhase === JourneyPhase.LEAVING_MIST ||
      journeyPhase === JourneyPhase.EXPLORING ||
      journeyPhase === JourneyPhase.DESTINATION_ENCOUNTER ||
      journeyPhase === JourneyPhase.FREE_ROAM ||
      phase === WorldPhase.FREE_ROAM
    ) {
      const transform = getShipWorldTransform(smoothedSailing.current);
      currentPos.current.copy(transform.position);
      headingY = transform.rotationY;
      bankRoll = transform.bankRoll;
    }

    shipRef.current.position.copy(currentPos.current);
    shipRef.current.scale.setScalar(SHIP_SCALE);
    shipRef.current.rotation.y = headingY;

    const dx = currentPos.current.x - lastShipPos.current.x;
    const dz = currentPos.current.z - lastShipPos.current.z;
    const speed = Math.sqrt(dx * dx + dz * dz) / Math.max(dt, 0.001);

    const { x, z } = currentPos.current;
    const sea = sampleSea(x, z, t);
    const c = Math.cos(headingY), s = Math.sin(headingY);
    shipRef.current.rotation.order = "YXZ";
    const pitchScale = 1.0 + Math.min(speed * 0.025, 0.5);
    const heave = sea.height;
    const roll =
      (sea.dx * c - sea.dz * s) * .95 * motionMul;
    const pitch =
      -(sea.dx * s + sea.dz * c) * .68 * pitchScale * motionMul;

    shipRef.current.position.y += heave;
    shipRef.current.rotation.z = roll + bankRoll;
    shipRef.current.rotation.x = pitch;

    // Sync shared ship state for Ocean wake & listeners
    journeyManager.shipPosition.x = currentPos.current.x;
    journeyManager.shipPosition.y = currentPos.current.y;
    journeyManager.shipPosition.z = currentPos.current.z;
    journeyManager.shipMoving = speed > 0.5;
    journeyManager.setSailingProgress(smoothedSailing.current, speed);

    // Ship-local +Z is forward, including when scrolling backwards or at rest.
    journeyManager.shipDirection.x = s;
    journeyManager.shipDirection.y = c;

    if (spray.current) {
      const power = reducedMotion ? 0 : Math.min(1, speed / 14);
      spray.current.visible = power > .05;
      if (spray.current.visible) {
        const dir = journeyManager.shipDirection;
        spray.current.position.set(x, -3 + sea.height, z);
        spray.current.rotation.y = Math.atan2(dir.x, dir.y);
        for (let i=0; i<96; i++) {
          const age = (t * 1.65 + i * .618034) % 1;
          const scatter = .5 + .5 * Math.sin(i * 87);
          drops[i*3] = (i%2 ? 1 : -1) * (2.1 + age * (2 + scatter*3));
          drops[i*3+1] = power * (1 + scatter * 2) * 4 * age * (1-age);
          // Local -Y before the GLB root rotation, measured to the figurehead.
          drops[i*3+2] = 2968.1 * SHIP_SCALE - age * (6 + scatter * 4);
        }
        spray.current.geometry.attributes.position.needsUpdate = true;
      }
    }
    lastShipPos.current.copy(currentPos.current);
  }, -1); // Publish this frame's hull pose before camera and wake sampling.

  return (
    <group renderOrder={1000}>
      <points ref={spray} visible={false} frustumCulled={false}>
        <bufferGeometry>
          <bufferAttribute attach="attributes-position" args={[drops,3]} />
        </bufferGeometry>
        <pointsMaterial size={.65} color="#defaff" transparent opacity={.85} depthWrite={false}
          onBeforeCompile={shader => {
            shader.fragmentShader = shader.fragmentShader.replace("#include <opaque_fragment>",
              `diffuseColor.a *= 1. - smoothstep(.18,.5,length(gl_PointCoord - .5));
               #include <opaque_fragment>`);
          }} />
      </points>
      <group ref={shipRef}>
        <primitive object={scene} scale={1} />
      </group>
    </group>
  );
}
