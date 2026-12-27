"use client";

import React, { useRef, useMemo, useEffect, MutableRefObject } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { swellGLSL, oceanGrid } from "./Swell";
import { Water } from "three-stdlib";
import { PhaseInfo, WorldPhase, isPhaseAtLeast } from "./WorldPhase";
import { journeyManager, JourneyPhase } from "./JourneyManager";

const SUN_DIR = new THREE.Vector3(48, 76, 40).normalize();

// Patch Three.js Water shader once per Water instance for rich maritime color depth,
// clean Fresnel, title reflection contrast preservation, and hull/wake contact ripples.
function patchMaritimeWaterShader(water: Water) {
  const mat = water.material as THREE.ShaderMaterial;

  mat.uniforms.uShipPos = { value: new THREE.Vector3(43, -1, -191.2) };
  mat.uniforms.uShipDir = { value: new THREE.Vector2(-0.55, 0.83) };
  mat.uniforms.uWake = { value: 0 };
  mat.uniforms.uShipActive = { value: 0.0 };

  // Match declarations independently of minification. Commit all edits together.
  const source = mat.fragmentShader;
  const normal = /vec3\s+surfaceNormal\s*=\s*normalize\s*\(\s*[^;]*;/;
  const lighting = /sunLight\s*\(\s*surfaceNormal\s*,\s*eyeDirection\b[^;]*;[\s\S]*?vec3\s+albedo\s*=\s*mix\s*\([^;]*;/;
  const alphaDecl = /uniform\s+float\s+alpha\s*;/;
  if (!normal.test(source) || !lighting.test(source) || !alphaDecl.test(source)) {
    console.warn("Ocean shader layout changed. Using stock Water.");
    return;
  }
  const vertex = mat.vertexShader;
  if (!vertex.includes("mirrorCoord = modelMatrix") || !vertex.includes("modelViewMatrix * vec4( position, 1.0 )")) {
    console.warn("Water vertex shader changed. Using stock Water.");
    return;
  }
  mat.uniforms.uSeaTime = { value: 0 };
  mat.vertexShader = swellGLSL + vertex
    .replace("mirrorCoord = modelMatrix * vec4( position, 1.0 );", `
      mirrorCoord = modelMatrix * vec4( position, 1.0 );
      vec2 origin = mirrorCoord.xz;
      vec3 shift = vec3(0.);
      vec2 slope = vec2(0.);
      applySwell(origin, shift, slope);
      mirrorCoord.xyz += shift;
      vSlope = slope;
      vHeight = shift.y;`)
    .replace("modelViewMatrix * vec4( position, 1.0 )", "viewMatrix * worldPosition");

  const declared = source.replace(alphaDecl, `uniform float alpha;
uniform float uWake;
varying vec2 vSlope;
varying float vHeight;
uniform vec3 uShipPos;
uniform vec2 uShipDir;
uniform float uShipActive;`
  );

  // Inject ship Kelvin V-wake + hull waterline contact disturbance onto surfaceNormal
  const rippled = declared.replace(normal,
    `$&
    float detailFade = 1.0 - smoothstep(125.0, 430.0, length(cameraPosition - worldPosition.xyz));
    float gain = mix(0.23, 0.59, detailFade);
    vec2 swell = vec2(
      sin(dot(worldPosition.xz, vec2(.078, .046)) + time * 1.3),
      cos(dot(worldPosition.xz, vec2(-.055, .107)) - time * 1.6)
    );
    surfaceNormal.xz *= gain;
    surfaceNormal.xz += swell * .032 - vSlope;

    // === SHIP V-WAKE & HULL CONTACT ===
    vec2 toFrag = worldPosition.xz - uShipPos.xz;
    float shipDist = length(toFrag);
    vec2 fragDir = toFrag / max(shipDist, 0.001);

    float alongDist = -dot(toFrag, uShipDir);
    vec2 perpDir = vec2(-uShipDir.y, uShipDir.x);
    float perpDist = abs(dot(toFrag, perpDir));

    // Tight waterline foam rim broken up by surface waves (avoids flat soft oval halo)
    float hullEllip = length(vec2(alongDist / 8.8, perpDist / 4.1));
    float hullRimBand = exp(-90.25 * (hullEllip - 1.0) * (hullEllip - 1.0)) * uShipActive;
    float foamBreakup = clamp(0.4 + noise.y * 1.8 + .18 * sin(shipDist * 1.45 - time * 4.2 + noise.x * 9.), 0.0, 1.0);
    float hullRim = hullRimBand * foamBreakup;

    float behindMask = smoothstep(2.0, 9.0, alongDist);
    float distFade = exp(-shipDist * 0.045);
    float idealPerpDist = alongDist * 0.354;
    float armWidth = 1.8 + alongDist * 0.09;
    float onArm = exp(-(perpDist - idealPerpDist) * (perpDist - idealPerpDist) / max(armWidth * armWidth, 1.0));
    float centerWake = exp(-perpDist * perpDist / max(2.8 + alongDist * 0.18, 1.0));

    float wakeStrength = behindMask * distFade * uShipActive * uWake;
    float centerRipple = sin(alongDist * 0.8 - time * 10.0) * centerWake * 0.10;
    float armRipple = sin(shipDist * 1.8 - time * 8.5) * onArm * 0.08;
    float contactRipple = sin(hullEllip * 14.0 - time * 4.5) * hullRim * 0.06;
    float totalRipple = (centerRipple + armRipple) * wakeStrength + contactRipple;

    surfaceNormal.xz += fragDir * totalRipple;
    surfaceNormal = normalize(surfaceNormal);`
  );

  // Replace default pale specular/scatter/reflectance block with rich maritime ocean grading
  const maritimeLightingBlock = `sunLight( surfaceNormal, eyeDirection, 140.0, 1.15, 0.35, diffuseLight, specularLight );

    float distance = length(worldToEye);

    vec2 distortion = surfaceNormal.xz * ( 0.001 + 1.0 / distance ) * distortionScale;
    vec3 reflectionSample = vec3( texture2D( mirrorSampler, mirrorCoord.xy / mirrorCoord.w + distortion ) );

    float theta = clamp(dot(eyeDirection, surfaceNormal), 0.0, 1.0);
    float rf0 = 0.035;
    float fresnel = rf0 + ( 1.0 - rf0 ) * pow( ( 1.0 - theta ), 4.2 );
    float skyReflectance = clamp(fresnel * 0.62, 0.035, 0.52);

    // Multi-scale maritime color depth (linear space calibrated to #103D70 -> #1763A2 -> #248BC2)
    float swellA = sin(worldPosition.x * 0.011 + worldPosition.z * 0.008 + time * 0.18);
    float swellB = cos(worldPosition.x * 0.006 - worldPosition.z * 0.013 - time * 0.12);
    float depthMix = clamp(0.5 + 0.26 * swellA + 0.16 * swellB + 0.10 * swell.x * swell.y, 0.0, 1.0);

    vec3 deepWater = vec3(0.006, 0.044, 0.155);    // ~#103D70
    vec3 midOcean  = vec3(0.011, 0.118, 0.345);    // ~#1763A2
    vec3 azureTint = vec3(0.022, 0.245, 0.510);    // ~#248BC2
    vec3 crestAqua = vec3(0.110, 0.440, 0.590);    // ~#66BBD3
    vec3 foamWhite = vec3(0.660, 0.840, 0.860);    // ~#D8EEF0

    float slopeSun = clamp(dot(surfaceNormal, normalize(sunDirection)) * 0.75 + 0.25, 0.0, 1.0);
    vec3 bodyColor = mix(deepWater, midOcean, depthMix);
    bodyColor = mix(bodyColor, azureTint, smoothstep(0.45, 0.92, slopeSun) * 0.52);

    // Subtle azure crest & crisp broken waterline/wake foam
    float crestFactor = smoothstep(0.76, 0.97, slopeSun) * 0.22;
    float wakeFoam = clamp(hullRim * 0.14 + (centerWake * 0.08 + onArm * 0.06) * wakeStrength, 0.0, 0.18);
    vec3 waterBody = mix(bodyColor, crestAqua, crestFactor) + diffuseLight * vec3(0.04, 0.10, 0.16);
    waterBody *= 1.0 - 0.33 * uShipActive * (1.0 - smoothstep(0.84, 1.36, hullEllip));
    waterBody = mix(waterBody, foamWhite, clamp(wakeFoam * 2.6 + wakeStrength * onArm * foamBreakup * .52
      + smoothstep(.38,.54,vHeight) * smoothstep(.06,.35,noise.x) * detailFade * .26, 0., .85));
    float glitter = pow(max(dot(reflect(-normalize(sunDirection),surfaceNormal),eyeDirection),0.),180.);
    waterBody += vec3(1.,.84,.55) * glitter * .65;
    waterBody = mix(waterBody,vec3(.42,.67,.86),smoothstep(180.,1100.,distance)*.8);

    // Preserve bright reflected artwork (ANVESH title & sunny sails) clearly above sky background
    float reflLuma = dot(reflectionSample, vec3(0.299, 0.587, 0.114));
    float brightFeature = smoothstep(0.48, 0.86, reflLuma);
    float finalReflectance = mix(skyReflectance, 0.94, brightFeature);

    vec3 reflectedColor = reflectionSample + specularLight * mix(0.22, 0.08, brightFeature);
    vec3 albedo = mix(waterBody * getShadowMask(), reflectedColor, finalReflectance);`;

  mat.fragmentShader = rippled.replace(lighting, maritimeLightingBlock);
  mat.needsUpdate = true;
}

export function OceanSystem({
  isFreeRoam,
  phaseInfoRef,
  velocityRef,
  waterResolution = 256,
  anisotropy = 4,
  reducedMotion = false,
}: {
  isFreeRoam: boolean;
  phaseInfoRef: MutableRefObject<PhaseInfo>;
  velocityRef: MutableRefObject<number>;
  descentDistanceRef?: MutableRefObject<number>;
  waterResolution?: number;
  anisotropy?: number;
  reducedMotion?: boolean;
}) {
  const { scene } = useThree();
  const groupRef = useRef<THREE.Group>(null);
  const waterRef = useRef<Water | null>(null);
  const oceanAlphaRef = useRef(0);

  // Load optimized seamless water normal map once
  const waterNormals = useMemo(() => {
    const loader = new THREE.TextureLoader();
    const tex = loader.load(
      "/images/optimized/waternormals-v1.webp",
      () => {
        journeyManager.setOceanReady(true);
      },
      undefined,
      () => {
        journeyManager.setOceanReady(true);
      }
    );
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.anisotropy = anisotropy;
    return tex;
  }, [anisotropy]);

  useEffect(() => {
    return () => {
      waterNormals.dispose();
    };
  }, [waterNormals]);

  const geometry = useMemo(() => oceanGrid(waterResolution >= 512 ? 160 : 96), [waterResolution]);
  useEffect(() => {
    return () => {
      geometry.dispose();
    };
  }, [geometry]);

  // Construct Water imperatively ONLY when resolution changes; cleanly dispose previous renderTarget/material
  useEffect(() => {
    const host = groupRef.current;
    if (!host) return;

    const water = new Water(geometry, {
      textureWidth: waterResolution,
      textureHeight: waterResolution,
      waterNormals,
      sunDirection: SUN_DIR,
      sunColor: 0xfff3dc,
      waterColor: 0x1763a2,
      distortionScale: 2.3,
      fog: false,
    });
    water.rotation.x = -Math.PI / 2;
    water.position.set(0, -3, 0);
    water.visible = false;

    patchMaritimeWaterShader(water);

    // Guard reflection render pass when ocean is invisible OR fully obscured behind Prologue mist
    const origOnBeforeRender = water.onBeforeRender;
    let cachedTitleMesh: THREE.Object3D | undefined;
    water.onBeforeRender = function (renderer, sc, cam, geo, mat, grp) {
      if (
        oceanAlphaRef.current <= 0.02 ||
        (journeyManager.phase === JourneyPhase.PROLOGUE && journeyManager.mistIntensity >= 0.95)
      ) {
        return;
      }
      if (!cachedTitleMesh) {
        cachedTitleMesh = sc.getObjectByName("ReflectionTitleMesh");
      }
      const shouldReflect = Boolean(cachedTitleMesh?.userData?.shouldReflect);
      if (cachedTitleMesh && shouldReflect) {
        cachedTitleMesh.visible = true;
      }
      try {
        origOnBeforeRender.call(this, renderer, sc, cam, geo, mat, grp);
      } finally {
        if (cachedTitleMesh) cachedTitleMesh.visible = false;
      }
    };

    host.add(water);
    waterRef.current = water;

    return () => {
      host.remove(water);
      waterRef.current = null;
      const mat = water.material as THREE.ShaderMaterial;
      const rt = mat.uniforms?.mirrorSampler?.value as THREE.WebGLRenderTarget | undefined;
      if (rt && typeof rt.dispose === "function") {
        rt.dispose();
      }
      mat.dispose();
    };
  }, [geometry, waterNormals, waterResolution, scene]);

  useFrame(({camera, clock}, delta) => {
    const water = waterRef.current;
    if (!water) return;
    // Snap the dense centre of the grid while keeping waves in world coordinates.
    water.position.x = Math.round(camera.position.x / 4) * 4;
    water.position.z = Math.round(camera.position.z / 4) * 4;

    const dt = Math.min(delta, 0.1);
    const mat = water.material as THREE.ShaderMaterial;

    if (mat.uniforms.uShipPos?.value) {
      mat.uniforms.uShipPos.value.set(
        journeyManager.shipPosition.x,
        journeyManager.shipPosition.y,
        journeyManager.shipPosition.z
      );
    }
    if (mat.uniforms.uShipDir?.value) {
      mat.uniforms.uShipDir.value.set(
        journeyManager.shipDirection.x,
        journeyManager.shipDirection.y
      );
    }
    if (mat.uniforms.uShipActive) {
      const shipVisible =
        isPhaseAtLeast(phaseInfoRef.current.phase, WorldPhase.OCEAN) ||
        journeyManager.phase === JourneyPhase.ASSEMBLY ||
        journeyManager.phase === JourneyPhase.MAIN_MENU ||
        journeyManager.phase === JourneyPhase.DEPARTURE ||
        journeyManager.phase === JourneyPhase.ENTERING_MIST ||
        journeyManager.phase === JourneyPhase.LEAVING_MIST ||
        journeyManager.phase === JourneyPhase.EXPLORING ||
        journeyManager.phase === JourneyPhase.DESTINATION_ENCOUNTER;
      const targetActive = shipVisible ? 1.0 : 0.0;
      mat.uniforms.uShipActive.value = THREE.MathUtils.damp(
        mat.uniforms.uShipActive.value,
        targetActive,
        3.5,
        dt
      );
    }

    // Pause wave simulation while Prologue completely obscures the sea
    if (journeyManager.phase === JourneyPhase.PROLOGUE && journeyManager.mistIntensity >= 0.95) {
      return;
    }

    const sailingSpeed = Math.abs(journeyManager.sailingVelocity || 0);
    mat.uniforms.uWake.value = THREE.MathUtils.damp(
      mat.uniforms.uWake.value, Math.min(sailingSpeed / 16, 1), 4, dt
    );
    const motionFactor = reducedMotion ? 0.3 : 1.0;
    const waveFlowSpeed = (0.18 + Math.min(sailingSpeed * 0.06, 0.32)) * motionFactor;
    if (mat.uniforms.uSeaTime) mat.uniforms.uSeaTime.value = clock.elapsedTime * motionFactor;
    mat.uniforms.time.value += dt * waveFlowSpeed;

    const { phase, phaseProgress } = phaseInfoRef.current;
    const speed = Math.abs(velocityRef.current) + Math.min(sailingSpeed * 0.04, 0.5);
    const shouldBeVisible = isPhaseAtLeast(phase, WorldPhase.BREAKTHROUGH);

    let targetAlpha = 0;
    if (isFreeRoam) {
      targetAlpha = 1;
    } else if (phase === WorldPhase.BREAKTHROUGH) {
      targetAlpha = phaseProgress;
    } else if (shouldBeVisible) {
      targetAlpha = 1;
    }

    oceanAlphaRef.current = THREE.MathUtils.damp(oceanAlphaRef.current, targetAlpha, 5.0, dt);

    const isVis = oceanAlphaRef.current > 0.02;
    water.visible = isVis;
    if (!isVis) return;

    mat.transparent = oceanAlphaRef.current < 0.99;
    mat.uniforms.alpha.value = oceanAlphaRef.current;

    // Subtle crisp distortion at rest so reflected title reads sharply; richer wake ripples when sailing
    const baseDistortion = 1.2;
    const velocityBoost = Math.min(speed * 3.5, 2.2);
    mat.uniforms.distortionScale.value = THREE.MathUtils.damp(
      mat.uniforms.distortionScale.value,
      baseDistortion + velocityBoost,
      3.5,
      dt
    );

    mat.uniforms.size.value = THREE.MathUtils.damp(
      mat.uniforms.size.value,
      THREE.MathUtils.lerp(0.25, 1.05, oceanAlphaRef.current),
      5.0,
      dt
    );
  });

  return <group ref={groupRef} />;
}
