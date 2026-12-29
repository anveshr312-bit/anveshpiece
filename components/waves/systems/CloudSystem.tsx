"use client";

import React, { useRef, useEffect, useState, MutableRefObject } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import {
  CloudWall,
  CLOUD_PHASE_1,
  CLOUD_PHASE_2,
  CLOUD_PHASE_3,
  CLOUD_PHASE_4,
  OCEAN_CLOUDS,
  VERTICAL_DROP_CLOUDS,
} from "../CloudWall";
import { PhaseInfo, WorldPhase, isPhaseAtLeast, isPhaseBefore } from "./WorldPhase";
import { FINAL_CAMERA_Z, FINAL_CAMERA_HEIGHT, FINAL_LOOK_AT_HEIGHT } from "./CameraSystem";
import { journeyManager } from "./JourneyManager";

const deltaY = Math.abs(FINAL_CAMERA_HEIGHT - FINAL_LOOK_AT_HEIGHT);
const requiredDrop = FINAL_CAMERA_HEIGHT - -1;
const rayMultiplier = requiredDrop / deltaY;
const centerWaterZ = FINAL_CAMERA_Z + -60 * rayMultiplier;

const cloudOffsetZ = centerWaterZ;
const dynamicOceanPuffs = OCEAN_CLOUDS.puffs.map((puff) => ({
  ...puff,
  position: [puff.position[0], puff.position[1], puff.position[2] + cloudOffsetZ] as [
    number,
    number,
    number,
  ],
}));

const FOG_COLOR_WHITE = new THREE.Color("#c2d8ea");
import { daylight } from "./EnvironmentController";
const FOG_COLOR_WARM = new THREE.Color("#bcd7e6");
const FOG_COLOR_MIST_SKY = new THREE.Color("#9cc2dc");
const FOG_COLOR_MIST_DEEP = new THREE.Color("#163452");
const _scratchMistColor = new THREE.Color();
const FOG_NEAR_DENSE = 0.5;
const FOG_FAR_DENSE = 4;
const FOG_NEAR_DISABLED = 28000;
const FOG_FAR_DISABLED = 28001;

export function CloudSystem({
  phaseInfoRef,
  velocityRef,
  reducedMotion,
  maxSegments = 10,
  oceanCloudDensity = 0.85,
}: {
  phaseInfoRef: MutableRefObject<PhaseInfo>;
  sailingProgressRef?: MutableRefObject<number>;
  velocityRef: MutableRefObject<number>;
  descentDistanceRef?: MutableRefObject<number>;
  reducedMotion: boolean;
  maxSegments?: number;
  oceanCloudDensity?: number;
}) {
  const { scene } = useThree();
  const fogRef = useRef<THREE.Fog | null>(null);
  const currentFogNear = useRef(FOG_NEAR_DISABLED);
  const currentFogFar = useRef(FOG_FAR_DISABLED);
  const currentFogColor = useRef(new THREE.Color("#ffffff"));
  const [mountDescentClouds, setMountDescentClouds] = useState(true);
  const [mountOceanClouds, setMountOceanClouds] = useState(false);

  useEffect(() => {
    const fog = new THREE.Fog(FOG_COLOR_WHITE, FOG_NEAR_DISABLED, FOG_FAR_DISABLED);
    fogRef.current = fog;
    scene.fog = fog;
    return () => {
      if (scene.fog === fog) {
        scene.fog = null;
      }
      fogRef.current = null;
    };
  }, [scene]);

  const getDistance = (camPos: THREE.Vector3) => camPos.length();

  const getDistanceOcean = (camPos: THREE.Vector3) => {
    const phase = phaseInfoRef.current.phase;
    if (
      phase === WorldPhase.BREAKTHROUGH ||
      phase === WorldPhase.OCEAN ||
      phase === WorldPhase.FREE_ROAM
    ) {
      return camPos.y;
    }
    return 100000;
  };

  const light = useRef<THREE.ShaderMaterial>(null);
  const shafts = React.useMemo(() => ({ strength: { value: 0 }, seconds: { value: 0 } }), []);
  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.1);
    const { phase, phaseProgress } = phaseInfoRef.current;
    const illumination = phase === WorldPhase.WHITEOUT ? phaseProgress :
      phase === WorldPhase.BREAKTHROUGH ? 1 - phaseProgress : 0;
    shafts.strength.value = THREE.MathUtils.damp(shafts.strength.value, illumination, 5, delta);
    if (!reducedMotion) shafts.seconds.value += dt;
    if (light.current) light.current.visible = shafts.strength.value > .002;

    const needDescent = isPhaseBefore(phase, WorldPhase.OCEAN);
    if (needDescent !== mountDescentClouds) {
      setMountDescentClouds(needDescent);
    }
    const needOcean = isPhaseAtLeast(phase, WorldPhase.HIGH_ATMOSPHERE) && isPhaseBefore(phase, WorldPhase.OCEAN);
    if (needOcean !== mountOceanClouds) {
      setMountOceanClouds(needOcean);
    }

    let targetNear = FOG_NEAR_DISABLED;
    let targetFar = FOG_FAR_DISABLED;
    let targetColor = FOG_COLOR_WHITE;

    if (phase === WorldPhase.WHITEOUT) {
      const density = Math.min(phaseProgress * 2, 1);
      targetNear = THREE.MathUtils.lerp(FOG_NEAR_DISABLED, FOG_NEAR_DENSE, density);
      targetFar = THREE.MathUtils.lerp(FOG_FAR_DISABLED, FOG_FAR_DENSE, density);
      targetColor = FOG_COLOR_WHITE;
    } else if (phase === WorldPhase.BREAKTHROUGH) {
      const thinning = phaseProgress;
      targetNear = THREE.MathUtils.lerp(FOG_NEAR_DENSE, FOG_NEAR_DISABLED, thinning);
      targetFar = THREE.MathUtils.lerp(FOG_FAR_DENSE, FOG_FAR_DISABLED, thinning);
      targetColor = FOG_COLOR_WARM;
    } else if (phase === WorldPhase.OCEAN || phase === WorldPhase.FREE_ROAM) {
      targetNear = 7000;
      targetFar = 24000;
      targetColor = daylight.horizon.value;
      // Mist is driven explicitly by JourneyManager (Departure -> Mist -> Prologue -> Leaving Mist),
      // NEVER automatically at sailing midpoint cycle = 0.50.
      const mist = journeyManager.mistIntensity;
      if (mist > 0.004) {
        const shaped = Math.pow(mist, 1.15);
        targetNear = THREE.MathUtils.lerp(targetNear, 12, shaped);
        targetFar = THREE.MathUtils.lerp(targetFar, 118, shaped);
        _scratchMistColor.copy(FOG_COLOR_MIST_SKY).lerp(FOG_COLOR_MIST_DEEP, shaped * 0.72);
        targetColor = _scratchMistColor;
      } else if (currentFogFar.current < 6000) {
        // Snap clear of distant colossal islands immediately when leaving cloud breakthrough / mist
        currentFogNear.current = targetNear;
        currentFogFar.current = targetFar;
      }
    }

    const alpha = 1 - Math.exp(-5.0 * dt);
    currentFogNear.current = THREE.MathUtils.lerp(currentFogNear.current, targetNear, alpha);
    currentFogFar.current = THREE.MathUtils.lerp(currentFogFar.current, targetFar, alpha);
    currentFogColor.current.lerp(targetColor, alpha);

    if (fogRef.current) {
      fogRef.current.near = currentFogNear.current;
      fogRef.current.far = currentFogFar.current;
      fogRef.current.color.copy(currentFogColor.current);
    }
  });

  return (
    <>
      {/* Soft cloud veil during the cloud crossing. */}
      <mesh frustumCulled={false} renderOrder={1001}>
        <planeGeometry args={[2,2]} />
        <shaderMaterial ref={light} transparent depthWrite={false} depthTest={false}
          uniforms={shafts}
          vertexShader={`varying vec2 coord;
            void main(){coord=uv; gl_Position=vec4(position.xy,0.,1.);}`}
          fragmentShader={`varying vec2 coord;
            uniform float strength,seconds;
            float seed(vec2 p){return fract(sin(dot(p,vec2(17.7,51.3)))*14872.);}
            float vapor(vec2 p){
              vec2 f=fract(p),i=floor(p);
              f=f*f*(3.-2.*f);
              return mix(mix(seed(i),seed(i+vec2(1,0)),f.x),
                         mix(seed(i+vec2(0,1)),seed(i+1.),f.x),f.y);
            }
            void main(){
              vec2 p=(coord-.5)*vec2(5.,3.)*exp(-strength*.6);
              float a=vapor(p+seconds*.45);
              float b=vapor(2.3*p+vec2(-seconds*.65,a));
              float haze=smoothstep(.08,.92,.56*a+.32*b+.12*vapor(6.*p+b));
              gl_FragColor=vec4(mix(vec3(.62,.8,.94),vec3(1.,.99,.95),haze),
                smoothstep(0.,.84,strength)*(.63+.37*haze));
            }`} />
      </mesh>
      {mountDescentClouds && (
        <>
          <CloudWall
            puffs={CLOUD_PHASE_1.puffs}
            getDistance={getDistance}
            centerDistance={CLOUD_PHASE_1.center}
            halfThickness={CLOUD_PHASE_1.halfThickness}
            rotationSpeed={0.004}
            velocityRef={velocityRef}
            maxSegments={maxSegments}
          />
          <CloudWall
            puffs={CLOUD_PHASE_2.puffs}
            getDistance={getDistance}
            centerDistance={CLOUD_PHASE_2.center}
            halfThickness={CLOUD_PHASE_2.halfThickness}
            rotationSpeed={0.006}
            velocityRef={velocityRef}
            maxSegments={maxSegments}
          />
          <CloudWall
            puffs={CLOUD_PHASE_3.puffs}
            getDistance={getDistance}
            centerDistance={CLOUD_PHASE_3.center}
            halfThickness={CLOUD_PHASE_3.halfThickness}
            rotationSpeed={0.008}
            velocityRef={velocityRef}
            maxSegments={maxSegments}
          />
          <CloudWall
            puffs={CLOUD_PHASE_4.puffs}
            getDistance={getDistance}
            centerDistance={CLOUD_PHASE_4.center}
            halfThickness={CLOUD_PHASE_4.halfThickness}
            rotationSpeed={0.01}
            velocityRef={velocityRef}
            maxSegments={maxSegments}
          />
          <CloudWall
            puffs={VERTICAL_DROP_CLOUDS.puffs}
            getDistance={getDistanceOcean}
            centerDistance={VERTICAL_DROP_CLOUDS.center}
            halfThickness={VERTICAL_DROP_CLOUDS.halfThickness}
            rotationSpeed={0.003}
            velocityRef={velocityRef}
            maxSegments={maxSegments}
          />
        </>
      )}

      {mountOceanClouds && (
        <CloudWall
          puffs={dynamicOceanPuffs}
          getDistance={getDistanceOcean}
          centerDistance={OCEAN_CLOUDS.center}
          halfThickness={OCEAN_CLOUDS.halfThickness}
          rotationSpeed={0.003}
          velocityRef={velocityRef}
          maxSegments={maxSegments}
          opacityScale={0.55 * oceanCloudDensity}
        />
      )}
    </>
  );
}
