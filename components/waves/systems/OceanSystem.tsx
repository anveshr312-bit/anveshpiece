"use client";

import React, { useRef, useMemo, MutableRefObject } from "react";
import { useFrame, useThree, extend, Object3DNode } from "@react-three/fiber";
import * as THREE from "three";
import { Water } from "three-stdlib";
import { PhaseInfo, WorldPhase, isPhaseAtLeast } from "./WorldPhase";
import { journeyManager } from "./JourneyManager";

extend({ Water });

declare module "@react-three/fiber" {
  interface ThreeElements {
    water: Object3DNode<Water, typeof Water>;
  }
}

export function OceanSystem({
  isFreeRoam,
  phaseInfoRef,
  velocityRef,
  descentDistanceRef,
}: {
  isFreeRoam: boolean;
  phaseInfoRef: MutableRefObject<PhaseInfo>;
  velocityRef: MutableRefObject<number>;
  descentDistanceRef: MutableRefObject<number>;
}) {
  const ref = useRef<Water>(null);
  const gl = useThree((state) => state.gl);
  const oceanAlphaRef = useRef(0);
  const shaderPatched = useRef(false);

  const waterNormals = useMemo(() => {
    const texture = new THREE.TextureLoader().load("/images/waternormals.jpg");
    texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
    return texture;
  }, []);

  const waterOptions = useMemo(() => ({
    textureWidth: 512,
    textureHeight: 512,
    waterNormals,
    sunDirection: new THREE.Vector3(1, 0.5, 0).normalize(),
    sunColor: 0xffffff,
    waterColor: 0x0055ff,
    distortionScale: 3.7,
    fog: false,
    format: gl.outputColorSpace,
  }), [waterNormals, gl]);

  useFrame((state, delta) => {
    if (!ref.current) return;

    const mat = ref.current.material as THREE.ShaderMaterial;

    // --- PATCH SHADER (once) to inject ship wake disturbance ---
    if (!shaderPatched.current) {
      // Add our custom uniforms
      mat.uniforms.uShipPos = { value: new THREE.Vector3(100, -1, -250) };
      mat.uniforms.uShipDir = { value: new THREE.Vector2(-1, 0) };
      mat.uniforms.uShipActive = { value: 0.0 };

      // Inject uniform declarations into the fragment shader
      mat.fragmentShader = mat.fragmentShader.replace(
        "uniform float alpha;",
        `uniform float alpha;
uniform vec3 uShipPos;
uniform vec2 uShipDir;
uniform float uShipActive;`
      );

      // Inject V-wake perturbation right after surfaceNormal is calculated
      mat.fragmentShader = mat.fragmentShader.replace(
        "vec3 surfaceNormal = normalize( noise.xzy * vec3( 1.5, 1.0, 1.5 ) );",
        `vec3 surfaceNormal = normalize( noise.xzy * vec3( 1.5, 1.0, 1.5 ) );

        // === SHIP V-WAKE ===
        vec2 toFrag = worldPosition.xz - uShipPos.xz;
        float dist = length(toFrag);
        vec2 fragDir = toFrag / max(dist, 0.001);

        // Distance along & perpendicular to ship movement
        float alongDist = -dot(toFrag, uShipDir);
        vec2 perpDir = vec2(-uShipDir.y, uShipDir.x);
        float perpDist = abs(dot(toFrag, perpDir));
        
        // Only behind the ship (alongDist > 0 means behind)
        float behindMask = smoothstep(0.0, 5.0, alongDist);
        
        // Distance falloff — visible but contained
        float distFade = exp(-dist * 0.05);
        
        // V-wake arms at Kelvin angle (~19.5°, tan ≈ 0.35)
        float idealPerpDist = alongDist * 0.35;
        float armWidth = 2.0 + alongDist * 0.1;
        float onArm = exp(-pow(perpDist - idealPerpDist, 2.0) / max(armWidth * armWidth, 1.0));
        
        // Center turbulence channel directly behind stern
        float centerWake = exp(-perpDist * perpDist / max(3.0 + alongDist * 0.2, 1.0));
        
        // Combine — visible but not overwhelming
        float wakeStrength = behindMask * distFade * uShipActive;
        float centerRipple = sin(alongDist * 0.8 - time * 12.0) * centerWake * 0.15;
        float armRipple = sin(dist * 2.0 - time * 10.0) * onArm * 0.1;
        float totalRipple = (centerRipple + armRipple) * wakeStrength;
        
        // Gentle normal perturbation
        surfaceNormal.xz += fragDir * totalRipple;
        surfaceNormal = normalize(surfaceNormal);
        // === END SHIP WAKE ===`
      );

      mat.needsUpdate = true;
      shaderPatched.current = true;
    }

    // Update wake uniforms every frame (only after shader is patched)
    if (shaderPatched.current) {
      mat.uniforms.uShipPos.value.set(
        journeyManager.shipPosition.x,
        journeyManager.shipPosition.y,
        journeyManager.shipPosition.z
      );
      mat.uniforms.uShipDir.value.set(
        journeyManager.shipDirection.x,
        journeyManager.shipDirection.y
      );

      // Smoothly ramp up ripple strength when ship becomes visible
      const shipVisible =
        isPhaseAtLeast(phaseInfoRef.current.phase, WorldPhase.OCEAN) ||
        journeyManager.phase === "ASSEMBLY" ||
        journeyManager.phase === "HERO_UI";
      const targetActive = shipVisible ? 1.0 : 0.0;
      mat.uniforms.uShipActive.value = THREE.MathUtils.lerp(
        mat.uniforms.uShipActive.value,
        targetActive,
        0.05
      );
    }

    // --- EXISTING ocean logic ---
    ref.current.material.uniforms.time.value += delta * 0.2;

    const { phase, phaseProgress } = phaseInfoRef.current;
    const speed = Math.abs(velocityRef.current);

    const shouldBeVisible = isPhaseAtLeast(phase, WorldPhase.BREAKTHROUGH);

    let targetAlpha = 0;
    if (isFreeRoam) {
      targetAlpha = 1;
    } else if (phase === WorldPhase.BREAKTHROUGH) {
      targetAlpha = phaseProgress;
    } else if (shouldBeVisible) {
      targetAlpha = 1;
    }

    oceanAlphaRef.current = THREE.MathUtils.lerp(oceanAlphaRef.current, targetAlpha, 0.08);

    ref.current.visible = oceanAlphaRef.current > 0.01;

    mat.transparent = oceanAlphaRef.current < 0.99;
    mat.uniforms.alpha = mat.uniforms.alpha || { value: 1.0 };
    mat.uniforms.alpha.value = oceanAlphaRef.current;

    const baseDistortion = 3.7;
    const velocityBoost = Math.min(speed * 5, 4);
    mat.uniforms.distortionScale = mat.uniforms.distortionScale || { value: baseDistortion };
    mat.uniforms.distortionScale.value = THREE.MathUtils.lerp(
      mat.uniforms.distortionScale.value,
      baseDistortion + velocityBoost,
      0.05,
    );

    mat.uniforms.size.value = THREE.MathUtils.lerp(0.1, 1.0, oceanAlphaRef.current);
  });

  return (
    <water
      ref={ref}
      args={[new THREE.PlaneGeometry(10000, 10000), waterOptions]}
      rotation={[-Math.PI / 2, 0, 0]}
      position={[0, -3, 0]}
    />
  );
}
