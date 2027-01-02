"use client";

import React, { useRef, useEffect, MutableRefObject } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { PhaseInfo, WorldPhase } from "./WorldPhase";

import { useGraphicsQuality } from "./GraphicsQuality";
import { audioManager } from "@/lib/audio/AudioManager";
import { HANDOFF, returnTime } from "./SkyReturn";
import { journeyManager, JourneyPhase } from "./JourneyManager";

// All passes share one motivated sun and the same linear-space horizon colour.
export const daylight = {
  sunset: { value: 0 },
  storm: { value: 0 },
  lightning: { value: 0 },
  direction: { value: new THREE.Vector3(62, 54, 48).normalize() },
  horizon: { value: new THREE.Color(0.22, 0.43, 0.62) },
};
const afternoon = daylight.direction.value.clone();
const evening = new THREE.Vector3(-1, 0.085, 0.14).normalize();
const blue = daylight.horizon.value.clone();
const amber = new THREE.Color(0.68, 0.30, 0.13);
const stormHorizon = new THREE.Color(0.055, 0.082, 0.125);
const stormSky = new THREE.Color("#2b3b4e");
const stormGround = new THREE.Color("#081019");
const stormSun = new THREE.Color("#9ab4d2");
const warmKey = new THREE.Color("#ffad60");

// Build a physical equirectangular sky+sea environment map once (zero network fetch, <15ms)
// so metals, brass, timber, glass, sails, and stone receive real sky-to-ocean IBL reflections.
function buildMaritimeEnvMap(renderer: THREE.WebGLRenderer): THREE.WebGLRenderTarget {
  const W = 256;
  const H = 128;
  const data = new Float32Array(W * H * 4);
  const sunDir = daylight.direction.value.clone().normalize();
  const dir = new THREE.Vector3();
  for (let y = 0; y < H; y++) {
    const v = (y + 0.5) / H; // 0 = top (+Y), 1 = bottom (-Y)
    const theta = v * Math.PI;
    const sinT = Math.sin(theta);
    const cosT = Math.cos(theta);
    for (let x = 0; x < W; x++) {
      const u = (x + 0.5) / W;
      const phi = (u - 0.5) * Math.PI * 2;
      dir.set(sinT * Math.cos(phi), cosT, sinT * Math.sin(phi));
      let r = 0, g = 0, b = 0;
      if (dir.y >= 0) {
        // Rayleigh-inspired maritime sky dome (brighter horizon, rich cobalt zenith)
        const h = Math.pow(dir.y, 0.58);
        r = THREE.MathUtils.lerp(0.68, 0.08, h);
        g = THREE.MathUtils.lerp(0.84, 0.28, h);
        b = THREE.MathUtils.lerp(1.02, 0.72, h);
        // Subtle Mie solar aureole & crisp specular sun lobe for brass/glass glints
        const dotS = Math.max(0, dir.dot(sunDir));
        const aureole = Math.pow(dotS, 6) * 0.45 + Math.pow(dotS, 64) * 3.8;
        r += aureole * 1.05;
        g += aureole * 0.94;
        b += aureole * 0.76;
        // Soft cloud-bank brightness bounce near lower sky band
        const cloudBand = Math.exp(-Math.pow((dir.y - 0.16) / 0.11, 2));
        r += cloudBand * 0.16;
        g += cloudBand * 0.18;
        b += cloudBand * 0.20;
      } else {
        // Deep oceanic bounce from below (cool teal-navy)
        const d = Math.min(1, -dir.y * 2.2);
        r = THREE.MathUtils.lerp(0.18, 0.02, d);
        g = THREE.MathUtils.lerp(0.32, 0.08, d);
        b = THREE.MathUtils.lerp(0.46, 0.18, d);
      }
      const idx = (y * W + x) * 4;
      data[idx] = r;
      data[idx + 1] = g;
      data[idx + 2] = b;
      data[idx + 3] = 1;
    }
  }
  const tex = new THREE.DataTexture(data, W, H, THREE.RGBAFormat, THREE.FloatType);
  tex.mapping = THREE.EquirectangularReflectionMapping;
  tex.colorSpace = THREE.LinearSRGBColorSpace;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearFilter;
  tex.needsUpdate = true;

  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();
  const envRT = pmrem.fromEquirectangular(tex);
  tex.dispose();
  pmrem.dispose();
  return envRT;
}

interface LightingPreset {
  ambientIntensity: number;
  ambientColor: THREE.Color;
  dirIntensity: number;
  dirColor: THREE.Color;
  dirPosition: THREE.Vector3;
  hemiIntensity: number;
  hemiSkyColor: THREE.Color;
  hemiGroundColor: THREE.Color;
}

const SPACE_RIG: LightingPreset = {
  ambientIntensity: 0.08,
  ambientColor: new THREE.Color("#0e1538"),
  dirIntensity: 2.1,
  dirColor: new THREE.Color("#ffffff"),
  dirPosition: new THREE.Vector3(20, 15, 10),
  hemiIntensity: 0,
  hemiSkyColor: new THREE.Color("#000000"),
  hemiGroundColor: new THREE.Color("#000000"),
};

const CLOUD_RIG: LightingPreset = {
  ambientIntensity: 0.55,
  ambientColor: new THREE.Color("#e8e4dc"),
  dirIntensity: 0.9,
  dirColor: new THREE.Color("#fff4e0"),
  dirPosition: new THREE.Vector3(15, 25, 10),
  hemiIntensity: 0.35,
  hemiSkyColor: new THREE.Color("#c8daf0"),
  hemiGroundColor: new THREE.Color("#7088a0"),
};

// One strong motivated sun + weak sky/deep-sea fill (true photographic bright/dark separation)
const OCEAN_RIG: LightingPreset = {
  ambientIntensity: 0.14,
  ambientColor: new THREE.Color("#7aa0c8"),
  dirIntensity: 3.35,
  dirColor: new THREE.Color("#ffeed0"),
  dirPosition: new THREE.Vector3(62, 54, 48),
  hemiIntensity: 0.48,
  hemiSkyColor: new THREE.Color("#8ab6e2"),
  hemiGroundColor: new THREE.Color("#162c3d"),
};

function createMutablePreset(src: LightingPreset): LightingPreset {
  return {
    ambientIntensity: src.ambientIntensity,
    ambientColor: src.ambientColor.clone(),
    dirIntensity: src.dirIntensity,
    dirColor: src.dirColor.clone(),
    dirPosition: src.dirPosition.clone(),
    hemiIntensity: src.hemiIntensity,
    hemiSkyColor: src.hemiSkyColor.clone(),
    hemiGroundColor: src.hemiGroundColor.clone(),
  };
}

// Reusable scratch target — zero per-frame allocations
const _scratchTarget: LightingPreset = createMutablePreset(SPACE_RIG);

export function EnvironmentController({
  phaseInfoRef,
  castShadows = true,
  shadowMapSize = 1024,
  enableEnvMap = true,
}: {
  phaseInfoRef: MutableRefObject<PhaseInfo>;
  descentDistanceRef?: MutableRefObject<number>;
  castShadows?: boolean;
  shadowMapSize?: number;
  enableEnvMap?: boolean;
}) {
  const { gl, scene } = useThree();
  const ambientRef = useRef<THREE.AmbientLight>(null);
  const dirRef = useRef<THREE.DirectionalLight>(null);
  const hemiRef = useRef<THREE.HemisphereLight>(null);
  const sunTarget = useRef<THREE.Object3D | null>(null);
  const nextFlashAt = useRef(0);
  const flashAge = useRef(10);
  const thunderDelay = useRef(0);
  const {effectiveReducedMotion}=useGraphicsQuality();

  const currentPreset = useRef<LightingPreset>(createMutablePreset(SPACE_RIG));

  // Attach stable directional-light target so real sun-following shadows track the Sunny cleanly
  useEffect(() => {
    const t = new THREE.Object3D();
    scene.add(t);
    sunTarget.current = t;
    if (dirRef.current) {
      dirRef.current.target = t;
    }
    return () => {
      scene.remove(t);
      sunTarget.current = null;
    };
  }, [scene]);

  // Mount real sky+sea PMREM environment map once for metallic/wood/glass/water PBR response (skipped in Lite)
  useEffect(() => {
    if (!enableEnvMap) {
      scene.environment = null;
      return;
    }
    let envRT: THREE.WebGLRenderTarget | null = null;
    try {
      envRT = buildMaritimeEnvMap(gl);
      scene.environment = envRT.texture;
      if ("environmentIntensity" in scene) {
        (scene as THREE.Scene & { environmentIntensity: number }).environmentIntensity = 0.46;
      }
    } catch {
      // Safe fallback if FloatType RT unsupported
    }
    return () => {
      if (envRT) {
        if (scene.environment === envRT.texture) scene.environment = null;
        envRT.dispose();
      }
    };
  }, [gl, scene, enableEnvMap]);

  useFrame(({ clock }, delta) => {
    const dt = Math.min(delta, 0.1);
    const { phase, phaseProgress } = phaseInfoRef.current;

    let target: LightingPreset;
    if (phase === WorldPhase.SPACE || phase === WorldPhase.HIGH_ATMOSPHERE) {
      target = SPACE_RIG;
    } else if (phase === WorldPhase.WHITEOUT) {
      target = CLOUD_RIG;
    } else if (phase === WorldPhase.BREAKTHROUGH) {
      const t = phaseProgress;
      _scratchTarget.ambientIntensity = THREE.MathUtils.lerp(
        CLOUD_RIG.ambientIntensity,
        OCEAN_RIG.ambientIntensity,
        t
      );
      _scratchTarget.ambientColor.copy(CLOUD_RIG.ambientColor).lerp(OCEAN_RIG.ambientColor, t);
      _scratchTarget.dirIntensity = THREE.MathUtils.lerp(
        CLOUD_RIG.dirIntensity,
        OCEAN_RIG.dirIntensity,
        t
      );
      _scratchTarget.dirColor.copy(CLOUD_RIG.dirColor).lerp(OCEAN_RIG.dirColor, t);
      _scratchTarget.dirPosition.copy(CLOUD_RIG.dirPosition).lerp(OCEAN_RIG.dirPosition, t);
      _scratchTarget.hemiIntensity = THREE.MathUtils.lerp(
        CLOUD_RIG.hemiIntensity,
        OCEAN_RIG.hemiIntensity,
        t
      );
      _scratchTarget.hemiSkyColor.copy(CLOUD_RIG.hemiSkyColor).lerp(OCEAN_RIG.hemiSkyColor, t);
      _scratchTarget.hemiGroundColor
        .copy(CLOUD_RIG.hemiGroundColor)
        .lerp(OCEAN_RIG.hemiGroundColor, t);
      target = _scratchTarget;
    } else {
      target = OCEAN_RIG;
    }

    const sailing = journeyManager.phase===JourneyPhase.EXPLORING ||
      journeyManager.phase===JourneyPhase.DESTINATION_ENCOUNTER;
    const progress = THREE.MathUtils.euclideanModulo(journeyManager.sailingProgress,1);
    // Keep Water 7 (t≈0.14–0.23) in crisp bright azure daylight, shifting golden sunset to mid/late voyage
    const sunset = sailing ? THREE.MathUtils.smoothstep(Math.min(progress,1-progress),.24,.35)
      * (1-.72*THREE.MathUtils.smoothstep(progress,.44,.58)
        +.54*THREE.MathUtils.smoothstep(progress,.67,.82)) : 0;
    const amount = daylight.sunset.value = THREE.MathUtils.damp(daylight.sunset.value,sunset,3,dt);
    // Storm belongs strictly to the Skypiea zone (0.72..0.88), clearing once Knock Up Stream climbs above clouds
    const inSkypieaZone = sailing ? (
      THREE.MathUtils.smoothstep(progress, 0.72, 0.765) *
      (1 - THREE.MathUtils.smoothstep(progress, 0.835, 0.875))
    ) : 0;
    const ascentBreak = journeyManager.skypieaAscent === "ascending"
      ? THREE.MathUtils.smoothstep(journeyManager.skypieaAscentProgress, 0.55, 0.92)
      : 0;
    const clearing=journeyManager.skypieaAscent==="descending"
      ? THREE.MathUtils.smoothstep(returnTime(journeyManager.skypieaAscentProgress),HANDOFF-.32,HANDOFF+.49) : 0;
    const targetStorm = inSkypieaZone * (1 - ascentBreak) * (1-.82*clearing);
    const storm = daylight.storm.value = THREE.MathUtils.damp(daylight.storm.value, targetStorm, 2.2, dt);

    // Subtle rolling lightning flashes while inside the Skypiea storm
    if (!effectiveReducedMotion && storm > .32 &&
        journeyManager.skypieaAscent !== "descending" &&
        journeyManager.skypieaAscent !== "island" &&
        journeyManager.skypieaAscent !== "arrival") {
      const tNow = clock.elapsedTime;
      if (tNow >= nextFlashAt.current) {
        flashAge.current = 0;
        // One distant rumble per strike. Delay scales with distance in metres.
        thunderDelay.current=(285+128*Math.sin(tNow*2.3))/343;
        nextFlashAt.current = tNow + 3.2 + ((Math.sin(tNow * 19.7) * 0.5 + 0.5) * 4.5);
      } else {
        flashAge.current += dt;
      }
      const fa = flashAge.current;
      if(thunderDelay.current>0 && fa>=thunderDelay.current) {
        thunderDelay.current=0;
        audioManager.playSfx("thunder");
      }
      // Fast return stroke and a slower glow in the clouds, sharing the same
      // illumination signal as the ocean and ship. Never flash a fullscreen quad.
      const stroke=Math.exp(-fa/.052)+(fa>.156?.59*Math.exp(- (fa-.156)/.058):0);
      const glow=.31*(1-Math.exp(-fa*25))*Math.exp(-fa/.44);
      daylight.lightning.value = Math.min(1,stroke+glow)*storm;
    } else {
      daylight.lightning.value = THREE.MathUtils.damp(daylight.lightning.value, 0, 10, dt);
      nextFlashAt.current = clock.elapsedTime + 1.8;
      thunderDelay.current=0;
      flashAge.current=10;
    }

    daylight.direction.value.copy(afternoon).lerp(evening,amount).normalize();
    daylight.horizon.value.copy(blue).lerp(amber,amount).lerp(stormHorizon, storm);
    daylight.horizon.value.offsetHSL(0, 0, daylight.lightning.value * 0.22);

    const c = currentPreset.current;
    const lambda = 4.0;
    const alpha = 1 - Math.exp(-lambda * dt);

    c.ambientIntensity = THREE.MathUtils.lerp(c.ambientIntensity, target.ambientIntensity, alpha);
    c.ambientColor.lerp(target.ambientColor, alpha);
    c.dirIntensity = THREE.MathUtils.lerp(c.dirIntensity, target.dirIntensity, alpha);
    c.dirColor.lerp(target.dirColor, alpha);
    c.dirPosition.lerp(target.dirPosition, alpha);
    c.hemiIntensity = THREE.MathUtils.lerp(c.hemiIntensity, target.hemiIntensity, alpha);
    c.hemiSkyColor.lerp(target.hemiSkyColor, alpha);
    c.hemiGroundColor.lerp(target.hemiGroundColor, alpha);

    const flash = daylight.lightning.value;
    if (ambientRef.current) {
      ambientRef.current.intensity = THREE.MathUtils.lerp(c.ambientIntensity, 0.22, storm) + flash * 0.65;
      ambientRef.current.color.copy(c.ambientColor).lerp(stormSky, storm).lerp(stormSun, flash*.58);
    }
    if (dirRef.current) {
      dirRef.current.intensity = THREE.MathUtils.lerp(c.dirIntensity, 1.05, storm) + flash * 2.2;
      dirRef.current.color.copy(c.dirColor).lerp(warmKey,amount).lerp(stormSun, storm);
      if (target===OCEAN_RIG && sunTarget.current) {
        // Snap shadow frustum to texel grid around the ship to prevent shadow swimming
        const shadowRange = 72;
        const step = (2 * shadowRange) / shadowMapSize * 4;
        const sx = Math.round(journeyManager.shipPosition.x / step) * step;
        const sz = Math.round(journeyManager.shipPosition.z / step) * step;
        sunTarget.current.position.set(sx, 0, sz);
        sunTarget.current.updateMatrixWorld();
        dirRef.current.position.set(sx, 0, sz).addScaledVector(daylight.direction.value, 160);
      } else {
        dirRef.current.position.copy(c.dirPosition);
      }
    }
    if (hemiRef.current) {
      hemiRef.current.intensity = THREE.MathUtils.lerp(c.hemiIntensity, 0.34, storm) + flash * 0.5;
      hemiRef.current.color.copy(c.hemiSkyColor).lerp(stormSky, storm).lerp(stormSun, flash*.55);
      hemiRef.current.groundColor.copy(c.hemiGroundColor).lerp(stormGround, storm);
    }
  });

  return (
    <>
      <ambientLight ref={ambientRef} intensity={0.08} color="#0e1538" />
      <directionalLight
        ref={dirRef}
        intensity={2.1}
        color="#ffffff"
        position={[20, 15, 10]}
        castShadow={castShadows}
        shadow-mapSize={[shadowMapSize, shadowMapSize]}
        shadow-camera-left={-72}
        shadow-camera-right={72}
        shadow-camera-top={72}
        shadow-camera-bottom={-72}
        shadow-camera-near={10}
        shadow-camera-far={360}
        shadow-bias={-0.0004}
        shadow-normalBias={0.06}
        shadow-radius={3}
      />
      <hemisphereLight ref={hemiRef} intensity={0} color="#000000" groundColor="#000000" />
    </>
  );
}
