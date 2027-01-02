"use client";
import { assetPath } from "@/lib/assetPath";

import { HANDOFF, returnTime, returnOffset } from "./SkyReturn";
import React, { useRef, MutableRefObject, useEffect } from "react";
import { pressureVertex, pressureFragment, dischargeVertex, dischargeFragment } from "./BurstShaders";
import { sampleSea } from "./Swell";
import { useFrame, useThree } from "@react-three/fiber";
import { useGLTF } from "@react-three/drei";
import * as THREE from "three";
import { PhaseInfo, WorldPhase } from "./WorldPhase";
import { warmActor } from "./WarmActor";
import { journeyManager, JourneyPhase, useSkypieaAscent } from "./JourneyManager";
import { getShipWorldTransform } from "./WorldTrajectory";

// Local Draco decoder — zero external gstatic network fetch
useGLTF.setDecoderPath("/draco/");

export const SUNNY_GLB_PATH = assetPath("/models/thousand_sunny_v1.glb");

const SHIP_FINAL_POS = new THREE.Vector3(43, -1, -191.2);
const SHIP_START_POS = new THREE.Vector3(44, -1, -210);
const SHIP_ROTATION = 5.7;
const SHIP_SCALE = 0.004;

export function SunnySystem({
  phaseInfoRef,
  sailingProgressRef,
  reducedMotion = false,
  anisotropy = 4,
  enableShadows = true,
  enableParticles = true,
}: {
  phaseInfoRef: MutableRefObject<PhaseInfo>;
  sailingProgressRef?: MutableRefObject<number>;
  reducedMotion?: boolean;
  anisotropy?: number;
  enableShadows?: boolean;
  enableParticles?: boolean;
}) {
  const snap=useRef({value:0});
  const { scene } = useGLTF(SUNNY_GLB_PATH);
  const {gl,camera,scene:world}=useThree();
  const shipRef = useRef<THREE.Group>(null);
  const currentPos = useRef(new THREE.Vector3().copy(SHIP_START_POS));
  const lastShipPos = useRef(new THREE.Vector3().copy(SHIP_START_POS));
  const smoothedSailing = useRef(0);
  const entryProgress = useRef(0);
  const spray = useRef<THREE.InstancedMesh>(null);
  const contactRef = useRef<THREE.Mesh>(null);
  const sprayData = React.useMemo(() => Array.from({length: 96}, (_, i) => ({
    side: i % 2 ? 1 : -1,
    seed: (i * 0.618034) % 1,
    scatter: 0.5 + 0.5 * Math.sin(i * 87.3),
  })), []);
  const sprayObj = React.useMemo(() => new THREE.Object3D(), []);
  const blast=useRef<THREE.InstancedMesh>(null);
  const wakeFront=useRef<THREE.Mesh>(null);
  const burstFx=React.useMemo(()=>({
    age:{value:0}, uSeaTime:{value:0}, landed:{value:false}
  }),[]);
  const dischargeId=useRef(-Infinity);
  const jet = useRef<THREE.Group>(null);
  const pose = React.useMemo(()=>new THREE.Euler(0,0,0,"YXZ"),[]);
  const wind = useRef({ value: 0 });

  // Calibrate GLB materials for crisp sunlight/shadow separation & warm natural timber/sails
  useEffect(() => {
    scene.traverse((child) => {
      if ((child as THREE.Mesh).isMesh) {
        const mesh = child as THREE.Mesh;
        mesh.castShadow = enableShadows;
        mesh.receiveShadow = enableShadows;
        const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
        for (const mat of materials) {
          if (!(mat instanceof THREE.MeshStandardMaterial)) continue;
          // Preserve authored PBR differences and packed roughness/metalness maps.
          // The two broad, shallow cloth panels in thousand_sunny_v1.glb use Z-up coordinates.
          if (mat.name === "surface_006" || mat.name === "surface_010") {
            mat.onBeforeCompile = shader => {
              shader.uniforms.uSnap=snap.current;
              shader.uniforms.uWind = wind.current;
              shader.vertexShader = "uniform float uSnap; uniform float uWind;\n" + shader.vertexShader.replace(
                "#include <begin_vertex>",
                `#include <begin_vertex>
                 float span = max(0.,1.-pow(abs(position.x)/1640.,2.));
                 transformed.y += span * (320.*uSnap + 90. * sin(position.z*.006 + uWind*1.7) + 20. * sin(position.x*.009 + uWind*3.6));`
              );
            };
            mat.needsUpdate = true;
          }
          if (mat.map && mat.map.colorSpace !== THREE.SRGBColorSpace) {
            mat.map.colorSpace = THREE.SRGBColorSpace;
            mat.map.needsUpdate = true;
          }
          // Real sky+sea IBL response: gleaming gold/brass lion figurehead & crisp backlit canvas sails
          const isSail = mat.name === "surface_006" || mat.name === "surface_010";
          mat.envMapIntensity = mat.metalness > 0.3 ? 1.35 : isSail ? 1.28 : 1.06;
          if (isSail && mat.map) {
            // Subtle sunlit canvas cloth transmission (keeps black Jolly Roger crisp while lifting shaded grey cloth)
            mat.emissive.set("#e2dac2");
            mat.emissiveMap = mat.map;
            mat.emissiveIntensity = 0.18;
          }
          if (!mat.roughnessMap) mat.roughness = THREE.MathUtils.clamp(mat.roughness, 0.22, 0.88);
          if (mat.map && mat.map.anisotropy !== anisotropy) {
            mat.map.anisotropy = anisotropy;
            mat.map.needsUpdate = true;
          }
        }
      }
    });
    journeyManager.setSunnyReady(true, false);
  }, [scene, anisotropy, enableShadows]);

  useEffect(()=>{
    // Queue both ship variants during the globe. The stern blast and shock
    // front are invisible until sailing and can compile after the menu.
    const mirror = new THREE.WebGLRenderTarget(1,1);
    const previous = gl.getRenderTarget();
    let pending;
    try {
      gl.setRenderTarget(mirror);
      pending = gl.compileAsync(scene,camera,world);
    } finally {
      gl.setRenderTarget(previous);
      mirror.dispose();
    }
    let cancelled=false;
    void pending.then(()=>cancelled ? undefined : gl.compileAsync(scene,camera,world))
      .catch(()=>{ /* first draw fallback */ });
    return ()=>{ cancelled=true; };
  },[gl,camera,scene,world]);

  // The Sunny is already resident from the menu. Reuse that GLTF.
  const skyPhase = useSkypieaAscent();
  useEffect(() => {
    if (skyPhase !== "island") return;
    let cancelled = false;
    const frame = requestAnimationFrame(() => {
      void warmActor(gl, scene, world, () => cancelled).catch(error =>
        console.warn("Sunny warm-up fell back to first draw", error));
    });
    return () => { cancelled = true; cancelAnimationFrame(frame); };
  }, [skyPhase, gl, scene, world]);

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

    const skypieaMode = journeyManager.skypieaAscent;
    const swappedToMerry =
      skypieaMode === "ascending" ||
      skypieaMode === "arrival" || skypieaMode === "island" || (skypieaMode === "descending" && (reducedMotion ? journeyManager.skypieaAscentProgress<.5 : returnTime(journeyManager.skypieaAscentProgress) < HANDOFF)) ||
      (skypieaMode === "swapping" && journeyManager.skypieaAscentProgress >= 0.50);

    shipRef.current.visible = shouldBeVisible && !fullyObscuredInPrologue && !swappedToMerry;

    if (spray.current) spray.current.visible = false;
    if (!shouldBeVisible) {
      currentPos.current.copy(SHIP_START_POS);
      lastShipPos.current.copy(SHIP_START_POS);
      entryProgress.current = 0;
      smoothedSailing.current = 0;
      return;
    }

    if (skypieaMode === "descending" || skypieaMode === "swapping") {
      smoothedSailing.current=sailingProgressRef?.current ?? journeyManager.sailingProgress;
      // Log Pose can advance the route while the hidden Sunny isn't publishing its position.
      const {position,rotationY}=getShipWorldTransform(smoothedSailing.current);
      if(skypieaMode==="swapping"){
        const advance=-6*(1-journeyManager.skypieaAscentProgress)**2;
        position.x+=Math.sin(rotationY)*advance;
        position.z+=Math.cos(rotationY)*advance;
      }
      if(skypieaMode==="descending" && !reducedMotion){
        const glide=returnOffset(returnTime(journeyManager.skypieaAscentProgress));
        position.x+=Math.sin(rotationY)*glide;
        position.z+=Math.cos(rotationY)*glide;
      }
      lastShipPos.current.copy(position);
      Object.assign(journeyManager.skypieaAnchor,{x:position.x,z:position.z,heading:rotationY});
      Object.assign(journeyManager.shipPosition,{x:position.x,y:position.y,z:position.z});
      journeyManager.shipHeading=rotationY;
    }
    if (fullyObscuredInPrologue || swappedToMerry) {
      if(contactRef.current)contactRef.current.visible=false;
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
    } else if (journeyManager.burstAge < 2.25) {
      smoothedSailing.current = journeyManager.flightPosition;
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
      currentPos.current.copy(skypieaMode==="swapping" || skypieaMode==="descending"?lastShipPos.current:transform.position);
      headingY = transform.rotationY;
      bankRoll = transform.bankRoll;
    }

    shipRef.current.position.copy(currentPos.current);
    shipRef.current.scale.setScalar(SHIP_SCALE);


    const dx = currentPos.current.x - lastShipPos.current.x;
    const dz = currentPos.current.z - lastShipPos.current.z;
    const speed = Math.sqrt(dx * dx + dz * dz) / Math.max(dt, 0.001);

    const { x, z } = currentPos.current;
    const sea = sampleSea(x, z, t);
    const c = Math.cos(headingY), s = Math.sin(headingY);

    const pitchScale = 1.0 + Math.min(speed * 0.025, 0.5);
    const heave = sea.height;
    const roll =
      (sea.dx * c - sea.dz * s) * .95 * motionMul;
    const pitch =
      -(sea.dx * s + sea.dz * c) * .68 * pitchScale * motionMul;

    // Seconds relative to discharge. The first 300 ms charge in place.
    const age = reducedMotion ? Infinity : journeyManager.burstAge;
    const charging=age<0;
    const charge=charging?THREE.MathUtils.smoothstep(age,-.3,0):0;
    const shudder=charging?charge*Math.sin(96*age):0;
    const flight = THREE.MathUtils.clamp(age/2,0,1);
    const lift = 38 * 4*flight*(1-flight);
    const splash = age>=2 && age<3.18 ? 1-(age-2)/1.18 : 0;
    journeyManager.burstLift=lift;
    shipRef.current.position.y += .12*shudder-.58*charge;
    shipRef.current.position.y += heave + lift;
    const sailing=skypieaMode==="descending" && !reducedMotion;
    const since=sailing?Math.max(0,returnTime(journeyManager.skypieaAscentProgress)-HANDOFF):0;
    const rebound=sailing?Math.sin(7*since)*Math.exp(-1.85*since):0;
    shipRef.current.position.y+=1.45*rebound;
    snap.current.value=sailing?Math.sin(10*since)*Math.exp(-2.4*since):0;
    pose.set(pitch + .088*rebound - .32*Math.sin(2*Math.PI*flight),headingY,
      roll + .027*shudder + bankRoll + .12*Math.sin(Math.PI*flight));
    shipRef.current.quaternion.setFromEuler(pose);
    if (jet.current) {
      jet.current.visible=!charging && age<.58 && shouldBeVisible && !fullyObscuredInPrologue;
      if(jet.current.visible){
        jet.current.position.copy(shipRef.current.position);
        jet.current.quaternion.copy(shipRef.current.quaternion);
        jet.current.translateZ(-10);
        jet.current.scale.setScalar(Math.sin(Math.PI*age/.58));
      }
    }
    if(blast.current && wakeFront.current) {
      const landing=splash>0;
      const localAge=landing?age-2:age;
      const active=(age<.86 || landing) && shouldBeVisible && !fullyObscuredInPrologue;
      const air=blast.current;
      const front=wakeFront.current;
      air.visible=active;
      front.visible=active && !charging && localAge<.9;
      if(active) {
        burstFx.age.value=localAge;
        burstFx.uSeaTime.value=t;
        burstFx.landed.value=landing;
        air.position.copy(shipRef.current.position);
        air.rotation.set(0,headingY,0);
        if(landing)air.position.y=sea.height-3;
        else air.quaternion.copy(shipRef.current.quaternion);
        // Two stationary impulses: one at the stern and one at touchdown.
        const impulse=journeyManager.burstAt+(landing?1:0);
        if(dischargeId.current!==impulse) {
          dischargeId.current=impulse;
          const offset=landing?0:-11;
          front.position.set(x+s*offset,-2.72,z+c*offset);
        }
      }
    }
    // Sync shared ship state for Ocean wake & Skypiea ascent
    journeyManager.shipPosition.x = currentPos.current.x;
    journeyManager.shipPosition.y = currentPos.current.y;
    journeyManager.shipPosition.z = currentPos.current.z;
    journeyManager.shipHeading = headingY;
    journeyManager.shipMoving = speed > 0.5;
    journeyManager.setSailingProgress(smoothedSailing.current, speed);

    // Ship-local +Z is forward, including when scrolling backwards or at rest.
    journeyManager.shipDirection.x = s;
    journeyManager.shipDirection.y = c;

    if (contactRef.current) {
      contactRef.current.visible = shouldBeVisible && !fullyObscuredInPrologue && lift < 12;
      if (contactRef.current.visible) {
        contactRef.current.position.set(x, -2.86 + sea.height, z);
        contactRef.current.rotation.set(-Math.PI / 2, 0, headingY);
      }
    }
    if (spray.current) {
      const power = !enableParticles || reducedMotion || lift>1 ? 0 : Math.max(splash,Math.min(1, speed / 12));
      spray.current.visible = power > .04;
      if (spray.current.visible) {
        const mesh = spray.current;
        mesh.position.set(x, -2.92 + sea.height, z);
        mesh.rotation.y = headingY;
        const n = sprayData.length;
        for (let i=0; i<n; i++) {
          const sd = sprayData[i];
          const u = (t * 1.55 + sd.seed) % 1;
          if (splash > 0) {
            const ang = i * 2.4;
            const r = 6 + (1 - splash) * 14 + Math.sin(i) * 2.2;
            sprayObj.position.set(Math.cos(ang)*r, 4*splash*(1-splash)*(2.8+4.5*Math.abs(Math.sin(i*3))), Math.sin(ang)*r);
            sprayObj.scale.set(1.2+sd.scatter, 3.6*splash*(0.5+sd.scatter), 1);
            sprayObj.rotation.set(0, -ang, 0);
          } else {
            // Stretched velocity-aligned wisps peeling off bow & midship waterline
            const spread = 2.0 + Math.sqrt(u) * (2.6 + sd.scatter * 5.2);
            const rise = power * (0.9 + sd.scatter * 2.4) * 4 * u * (1 - u);
            const aft = 10.6 - u * (9.5 + sd.scatter * 12.0);
            sprayObj.position.set(sd.side * spread, rise, aft);
            const fade = Math.sin(Math.PI * u) * power;
            sprayObj.scale.set((0.8 + sd.scatter * 1.4) * (0.5 + u), (1.8 + sd.scatter * 3.0) * fade, 1);
            sprayObj.rotation.set(-0.35 + u * 0.5, sd.side * 0.45, sd.side * (0.2 + u * 0.3));
          }
          sprayObj.updateMatrix();
          mesh.setMatrixAt(i, sprayObj.matrix);
        }
        mesh.instanceMatrix.needsUpdate = true;
      }
    }
    lastShipPos.current.copy(currentPos.current);
  }, -1); // Publish this frame's hull pose before camera and wake sampling.

  return (
    <group renderOrder={1000}>
      <mesh ref={wakeFront} visible={false} frustumCulled={false}>
        <ringGeometry args={[.65,1,enableParticles?96:48,4]} />
        <shaderMaterial uniforms={burstFx} transparent side={THREE.DoubleSide}
          forceSinglePass depthWrite={false} toneMapped={false}
          vertexShader={pressureVertex} fragmentShader={pressureFragment}/>
      </mesh>
      <instancedMesh ref={blast} args={[undefined,undefined,enableParticles?112:48]} frustumCulled={false} visible={false}>
        <planeGeometry args={[1,1]}/>
        <shaderMaterial uniforms={burstFx} transparent depthWrite={false} toneMapped={false}
          vertexShader={dischargeVertex} fragmentShader={dischargeFragment}/>
      </instancedMesh>
      <group ref={jet} visible={false}>
        {[1,.56].map((s,i)=><mesh key={i} rotation-x={-Math.PI/2} position={[0,2,-9*s]}>
          <cylinderGeometry args={[.2,3.8*s,18*s,16]}/>
          <meshBasicMaterial color={i?"#fffbd1":"#85eeff"} transparent opacity={i?.95:.56}
            blending={THREE.AdditiveBlending} depthWrite={false} toneMapped={false}/>
        </mesh>)}
      </group>
      {/* Grounded contact AO shadow hugging waterline beneath Thousand Sunny (#7) */}
      <mesh ref={contactRef} visible={false} renderOrder={2}>
        <planeGeometry args={[12.5, 23.5]} />
        <shaderMaterial
          transparent
          depthWrite={false}
          vertexShader={`varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`}
          fragmentShader={`varying vec2 vUv; void main(){
            vec2 p = (vUv - 0.5) * 2.0;
            float r = length(vec2(p.x * 1.05, p.y * 0.96));
            float a = (1.0 - smoothstep(0.18, 0.98, r)) * 0.56;
            gl_FragColor = vec4(0.015, 0.045, 0.085, a);
          }`}
        />
      </mesh>
      {enableParticles && (
      <instancedMesh ref={spray} args={[undefined, undefined, 96]} visible={false} frustumCulled={false} renderOrder={6}>
        <planeGeometry args={[1, 1]} />
        <shaderMaterial
          transparent
          depthWrite={false}
          side={THREE.DoubleSide}
          vertexShader={`varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.); }`}
          fragmentShader={`varying vec2 vUv;
            float h21(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
            float n2(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+1.),f.x),f.y); }
            void main(){
              vec2 q = (vUv - 0.5) * 2.0;
              float r = length(vec2(q.x * 1.15, q.y * 0.85));
              float f = n2(q * 3.1 + 1.7) * 0.65 + n2(q * 7.2) * 0.35;
              float a = smoothstep(0.32, 0.82, f + 0.18) * (1.0 - smoothstep(0.35, 1.0, r)) * 0.52;
              if (a < 0.015) discard;
              gl_FragColor = vec4(0.84, 0.91, 0.95, a);
            }`}
        />
      </instancedMesh>
      )}
      <group ref={shipRef}>
        <primitive object={scene} scale={1} />
      </group>
    </group>
  );
}
