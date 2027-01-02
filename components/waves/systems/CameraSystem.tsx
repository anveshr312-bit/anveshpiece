"use client";

import { MutableRefObject, useRef, useMemo } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { ASCENT_SECONDS, FIRE, liftAt, streamBody } from "./Ascent";
import { returnTime, TOUCHDOWN, HANDOFF, CLEAR } from "./SkyReturn";
import { useInputSystem } from "./InputSystem";
import { PhaseInfo, WorldPhase } from "./WorldPhase";
import { getShipWorldTransform, getCameraWorldTransform } from "./WorldTrajectory";
import { journeyManager, JourneyPhase } from "./JourneyManager";

const BASE_FOV = 25;
const MAX_DYNAMIC_FOV = 65;
const FOV_VELOCITY_SCALE = 36;
const REF_ASPECT = 16 / 9;

export const FINAL_CAMERA_HEIGHT = 100;
export const FINAL_CAMERA_Z = -90;
export const FINAL_LOOK_AT_HEIGHT = 50;
const BREAKTHROUGH_HEIGHT = 400;

const TURBULENCE_PHASES = new Set([WorldPhase.HIGH_ATMOSPHERE, WorldPhase.WHITEOUT]);
const MAX_TURBULENCE = 0.08;

function scrollToDesiredT(scrollProgress: number): number {
  const segments = [
    { scrollEnd: 0.15, tStart: 0.0, tEnd: 0.25 },
    { scrollEnd: 0.35, tStart: 0.25, tEnd: 0.5 },
    { scrollEnd: 0.4, tStart: 0.5, tEnd: 0.6 },
    { scrollEnd: 1.0, tStart: 0.6, tEnd: 1.0 },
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

function createSpaceCameraSpline(): THREE.CatmullRomCurve3 {
  return new THREE.CatmullRomCurve3(
    [
      new THREE.Vector3(0, 15, 120),
      new THREE.Vector3(0, 12, 60),
      new THREE.Vector3(0, 7.3, 0),
    ],
    false,
    "catmullrom",
    0.5
  );
}

function createOceanCameraSpline(): THREE.CatmullRomCurve3 {
  return new THREE.CatmullRomCurve3(
    [
      new THREE.Vector3(0, BREAKTHROUGH_HEIGHT, 0),
      new THREE.Vector3(
        0,
        THREE.MathUtils.lerp(BREAKTHROUGH_HEIGHT, FINAL_CAMERA_HEIGHT, 0.57),
        FINAL_CAMERA_Z / 2
      ),
      new THREE.Vector3(0, FINAL_CAMERA_HEIGHT, FINAL_CAMERA_Z),
    ],
    false,
    "catmullrom",
    0.5
  );
}

function createSpaceLookAtSpline(): THREE.CatmullRomCurve3 {
  return new THREE.CatmullRomCurve3(
    [
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(0, -20, -10),
    ],
    false,
    "catmullrom",
    0.5
  );
}

function createOceanLookAtSpline(): THREE.CatmullRomCurve3 {
  return new THREE.CatmullRomCurve3(
    [
      new THREE.Vector3(0, -20, -10),
      new THREE.Vector3(0, FINAL_LOOK_AT_HEIGHT - 4, FINAL_CAMERA_Z - 52),
      new THREE.Vector3(0, FINAL_LOOK_AT_HEIGHT, FINAL_CAMERA_Z - 60),
    ],
    false,
    "catmullrom",
    0.5
  );
}

function computeResponsiveHeroFov(aspect: number): number {
  if (aspect >= REF_ASPECT) return BASE_FOV;
  const refHalfTan = Math.tan(THREE.MathUtils.degToRad(BASE_FOV / 2)) * REF_ASPECT;
  const targetVRad = 2 * Math.atan(refHalfTan / Math.max(aspect, 0.42));
  return THREE.MathUtils.clamp(THREE.MathUtils.radToDeg(targetVRad), BASE_FOV, 50);
}

export function CameraSystem({
  progressRef,
  sailingProgressRef,
  isFreeRoam,
  descentDistanceRef,
  velocityRef,
  phaseInfoRef,
  reducedMotion = false,
}: {
  progressRef: MutableRefObject<number>;
  sailingProgressRef?: MutableRefObject<number>;
  isFreeRoam: boolean;
  descentDistanceRef: MutableRefObject<number>;
  velocityRef: MutableRefObject<number>;
  phaseInfoRef: MutableRefObject<PhaseInfo>;
  reducedMotion?: boolean;
}) {
  const { camera, size } = useThree();
  const { keys, rot } = useInputSystem(isFreeRoam);
  const freeroamPos = useRef({ x: 0, h: 5, y: 4 });

  const springState = useRef({
    currentT: 0,
    velocity: 0,
  });
  const smoothedSailingCam = useRef(0);
  const breathTimeRef = useRef(0);
  const turbulenceOffset = useRef(new THREE.Vector3());
  const turbulenceSeed = useRef(Math.random() * 1000);

  const spaceCamSpline = useMemo(() => createSpaceCameraSpline(), []);
  const oceanCamSpline = useMemo(() => createOceanCameraSpline(), []);
  const spaceLookSpline = useMemo(() => createSpaceLookAtSpline(), []);
  const oceanLookSpline = useMemo(() => createOceanLookAtSpline(), []);

  const _pos = useMemo(() => new THREE.Vector3(), []);
  const orientation = useRef<THREE.Quaternion | null>(null);
  const _lookAt = useMemo(() => new THREE.Vector3(), []);
  const _portraitCam = useMemo(() => new THREE.Vector3(10, 168, 12), []);
  const _portraitLook = useMemo(() => new THREE.Vector3(8, -32, -235), []);
  const harborEye=useMemo(()=>new THREE.Vector3(43,45,-81),[]);
  const harborFocus=useMemo(()=>new THREE.Vector3(-51,-7,-337),[]);
  const phoneEye=useMemo(()=>new THREE.Vector3(42,112,75),[]);
  const phoneFocus=useMemo(()=>new THREE.Vector3(-25,8,-308),[]);
  const _shipScratch = useMemo(() => new THREE.Vector3(), []);

  useFrame((state, delta) => {
    const dt = Math.min(delta, 0.1);
    const aspect = size.width / Math.max(size.height, 1);
    const heroFov = computeResponsiveHeroFov(aspect);
    let portraitVoyage = 0;
    const portraitWeight = aspect < 1.0 ? THREE.MathUtils.clamp((1.0 - aspect) / 0.35, 0, 1) : 0;

    if (!isFreeRoam) {
      const desiredT = scrollToDesiredT(progressRef.current);

      const spring = springState.current;
      const previousT = spring.currentT;
      spring.currentT = THREE.MathUtils.damp(spring.currentT, desiredT, 4.2, dt);
      spring.velocity = (spring.currentT - previousT) / Math.max(dt, 0.001);

      const t = spring.currentT;
      if (t < 0.5) {
        const localT = t * 2.0;
        spaceCamSpline.getPoint(localT, _pos);
        spaceLookSpline.getPoint(localT, _lookAt);
      } else {
        const localT = (t - 0.5) * 2.0;
        oceanCamSpline.getPoint(localT, _pos);
        oceanLookSpline.getPoint(localT, _lookAt);

        // Apply responsive portrait offset as camera settles into Hero ocean framing
        if (portraitWeight > 0.001) {
          const settleWeight = THREE.MathUtils.smoothstep(localT, 0.45, 1.0);
          const pw = portraitWeight * settleWeight;
          _pos.lerp(_portraitCam, pw);
          _lookAt.lerp(_portraitLook, pw);
        }

        // Subtle, centered idle ocean breathing (never pushes Sunny off-screen)
        const motionMul = reducedMotion ? 0.2 : 1.0;
        breathTimeRef.current += dt * motionMul;
        const driftIntensity = Math.max(0, (localT - 0.9) * 10.0);
        if (driftIntensity > 0) {
          const bt = breathTimeRef.current;
          const swayY = Math.sin(bt * 0.42) * 0.38 * driftIntensity * motionMul;
          const swayZ = Math.cos(bt * 0.31) * 0.32 * driftIntensity * motionMul;
          _pos.y += swayY;
          _pos.z += swayZ;
        }

        // Follow Thousand Sunny seamlessly during DEPARTURE, MIST, EXPLORING & ENCOUNTERS
        const jPhase = journeyManager.phase;
        if (jPhase === JourneyPhase.PROLOGUE && journeyManager.mistIntensity >= 0.95) {
          return;
        }

        const targetSailing = sailingProgressRef ? sailingProgressRef.current : 0;
        if(journeyManager.skypieaAscent==="swapping")smoothedSailingCam.current=targetSailing;
        else if (journeyManager.burstAge < 2.25) {
          smoothedSailingCam.current = journeyManager.flightPosition;
        } else if (jPhase === JourneyPhase.LEAVING_MIST) {
          // Ensure camera starts mist-exit synced directly to the ship's departure coordinates
          smoothedSailingCam.current = targetSailing;
        } else {
          const isReturning =
            jPhase === JourneyPhase.MAIN_MENU &&
            Math.abs(smoothedSailingCam.current) > 0.001;
          smoothedSailingCam.current = THREE.MathUtils.damp(
            smoothedSailingCam.current,
            targetSailing,
            isReturning ? 6.5 : jPhase === JourneyPhase.DESTINATION_ENCOUNTER ? 2.2 : 2.8,
            dt
          );
        }

        if (Math.abs(smoothedSailingCam.current) > 0.0001) {
          const shipTransform = getShipWorldTransform(smoothedSailingCam.current);
          _shipScratch.set(
            journeyManager.shipPosition.x,
            journeyManager.shipPosition.y,
            journeyManager.shipPosition.z
          );
          const camTransform = getCameraWorldTransform(
            _shipScratch,
            smoothedSailingCam.current,
            shipTransform.tangent,
            aspect
          );

          // Blend smoothly out of portrait hero framing if on portrait screen
          const normT = ((smoothedSailingCam.current % 1.0) + 1.0) % 1.0;
          const distFromHero = Math.min(normT, 1.0 - normT);
          const heroWeight = Math.max(0, 1.0 - distFromHero * 7.5);
          const wHero = heroWeight * heroWeight * (3 - 2 * heroWeight);

          _pos.copy(camTransform.position);
          _lookAt.copy(camTransform.lookAt);

          // Keep the ship and the outer quay together on narrow phones.
          portraitVoyage = (1-wHero) * (1-THREE.MathUtils.smoothstep(aspect,.44,.72));


          if (portraitWeight > 0.001 && wHero > 0.001) {
            _pos.lerp(_portraitCam, portraitWeight * wHero);
            _lookAt.lerp(_portraitLook, portraitWeight * wHero);
          }
        }
      }

      const lap=THREE.MathUtils.euclideanModulo(smoothedSailingCam.current,1);
      const homeBlend=THREE.MathUtils.smoothstep(t,.83,1)*
        (1-THREE.MathUtils.smoothstep(Math.min(lap,1-lap),.003,.061));
      // Use the same view for both the intro landing and the loop return.
      if(homeBlend>0){
        _pos.lerp(_shipScratch.copy(harborEye).lerp(phoneEye,portraitWeight),homeBlend);
        _lookAt.lerp(_shipScratch.copy(harborFocus).lerp(phoneFocus,portraitWeight),homeBlend);
      }

      const phase = phaseInfoRef.current.phase;
      if (phase === WorldPhase.WHITEOUT || phase === WorldPhase.HIGH_ATMOSPHERE) {
        _pos.x += Math.sin(t * Math.PI * 3) * 0.25;
      }

      if (TURBULENCE_PHASES.has(phase) && !reducedMotion) {
        const speed = Math.abs(spring.velocity);
        const intensity = Math.min(speed * speed * 2, MAX_TURBULENCE);
        const time = state.clock.elapsedTime + turbulenceSeed.current;
        turbulenceOffset.current.set(
          Math.sin(time * 13.7) * intensity,
          Math.sin(time * 17.3) * intensity * 0.7,
          Math.sin(time * 11.1) * intensity * 0.5
        );
        _pos.add(turbulenceOffset.current);
      }

      // A fixed harbor focus loses the Sunny as she leaves port. Keep the
      // stern centered through discharge, then hand framing back to the quay.
      const age=journeyManager.burstAge;
      if(journeyManager.phase===JourneyPhase.EXPLORING && journeyManager.skypieaAscent==="idle"){
        const departure=1-THREE.MathUtils.smoothstep(Math.min(lap,1-lap),.05,.08);
        const follow=Math.max(departure,1-THREE.MathUtils.smoothstep(age,2.48,3.38));
        const hull=journeyManager.shipPosition;
        const dx=_pos.x-hull.x,dz=_pos.z-hull.z;
        const from=Math.atan2(dx,dz);
        const turn=journeyManager.shipHeading+Math.PI+.31-from;
        const angle=from+follow*Math.atan2(Math.sin(turn),Math.cos(turn));
        const radius=THREE.MathUtils.lerp(Math.hypot(dx,dz),88+portraitWeight*38,follow);
        _pos.x=hull.x+Math.sin(angle)*radius;
        _pos.z=hull.z+Math.cos(angle)*radius;
        _pos.y=THREE.MathUtils.lerp(_pos.y,hull.y+21,follow);
        _lookAt.lerp(_shipScratch.set(hull.x,hull.y+8,hull.z),follow);
      }
      _lookAt.y += journeyManager.burstLift * .8;
      _pos.y += journeyManager.burstLift * .34;
      const burstTime=journeyManager.burstAge;
      const kick=reducedMotion || burstTime<0 || burstTime>.65
        ? 0 : Math.exp(-7*burstTime);
      if(kick>0) {
        _pos.y+=kick*2.5*Math.cos(30*burstTime);
        _lookAt.y-=kick*1.6;
      }

      // Cinematic Skypiea sequence: stern tracking through a breaking wave -> dramatic upward Knock Up Stream tracking
      const skyState = journeyManager.skypieaAscent;
      if (skyState === "descending" && !reducedMotion) {
        const anchor=journeyManager.skypieaAnchor;
        const u=journeyManager.skypieaAscentProgress;
        const sec=returnTime(u);
        const ease=THREE.MathUtils.smoothstep;
        const catchView=ease(sec,0,1.94);
        const landing=ease(sec,CLEAR+1.13,HANDOFF+.08);
        const resume=ease(sec,HANDOFF+.56,10.96);
        const lock=1-resume;
        // Orbit onto the wake, never interpolate through the hull to the chase camera.
        const azimuth=anchor.heading+2.08+.15*catchView+.66*landing;
        const dx=_pos.x-anchor.x,dz=_pos.z-anchor.z;
        const deltaAngle=Math.atan2(dx,dz)-azimuth;
        const angle=azimuth+resume*Math.atan2(Math.sin(deltaAngle),Math.cos(deltaAngle));
        const distance=THREE.MathUtils.lerp(108+16*catchView-47*landing,Math.hypot(dx,dz),resume);
        const height=journeyManager.skypieaMerryY;
        const lag=-2*ease(sec,2.65,TOUCHDOWN)*(1-ease(sec,TOUCHDOWN+.5,CLEAR))
          +8*ease(sec,CLEAR-.48,CLEAR+.22)*(1-ease(sec,CLEAR+.45,CLEAR+1.42));
        const impact=Math.max(0,sec-TOUCHDOWN);
        const kick=Math.sin(impact*21)*Math.exp(-5*impact)*2.4;
        _pos.x=anchor.x+Math.sin(angle)*distance;
        _pos.z=anchor.z+Math.cos(angle)*distance;
        _pos.y+=lock*(height+60-39*catchView+7*landing+kick-_pos.y);
        _lookAt.x+=lock*(anchor.x-_lookAt.x);
        _lookAt.y+=lock*(height+20+2*catchView+lag-14*landing+kick*.25-_lookAt.y);
        _lookAt.z+=lock*(anchor.z-_lookAt.z);
      }
      if (skyState === "swapping" || skyState === "ascending") {
        const anchor = journeyManager.skypieaAnchor;
        const u = journeyManager.skypieaAscentProgress;
        if (skyState === "swapping") {
          const ease=THREE.MathUtils.smoothstep;
          const drop=reducedMotion?1:ease(u,0,.37);
          const cut=reducedMotion?ease(u,.4,.6):ease(u,.415,.595);
          const push=reducedMotion?0:ease(u,.78,1);
          const ang=anchor.heading+Math.PI+.15+(reducedMotion?0:cut*(1.95+push*.62));
          const dist=77-19*drop-31*cut-9*push;
          _pos.set(anchor.x+Math.sin(ang)*dist,10-7*drop-2.1*cut,anchor.z+Math.cos(ang)*dist);
          _lookAt.set(anchor.x+Math.sin(anchor.heading)*push*2,5-.65*cut-4.15*push,anchor.z+Math.cos(anchor.heading)*push*2);
        } else {
          const ease=THREE.MathUtils.smoothstep;
          const sec=u*ASCENT_SECONDS;
          const chase=ease(sec,.68,1.5), side=ease(sec,3.1,5.5);
          const coast=ease(sec,5.5,6.8);
          const angle=anchor.heading+Math.PI+.15+(reducedMotion?0:2.57-1.39*chase+.83*side);
          const dist=18-2*ease(sec,0,.58)+13*chase-7*side+portraitWeight*9;
          // Critically damped step response. Track the previous position while
          // looking ahead of the camera, then catch the bow on the side pass.
          const age=Math.max(0,sec-FIRE);
          streamBody.advance(sec);
          const response=1-(1+age*19)*Math.exp(-age*19);
          const shake=reducedMotion?0:Math.sin(age*83)*1.08*Math.exp(-age*5);
          const y=.9+(reducedMotion?liftAt(sec):streamBody.eye)-4*chase+5*side+1.2*coast;
          const aim=(reducedMotion?liftAt(sec):streamBody.y-.046*streamBody.v)*response+2*side+2*chase*(1-side);
          _pos.set(anchor.x+Math.sin(angle)*dist+shake,y+shake,anchor.z+Math.cos(angle)*dist-shake);
          _lookAt.set(anchor.x+2*(1-chase)*Math.sin(anchor.heading),aim+shake*.3,
            anchor.z+2*(1-chase)*Math.cos(anchor.heading));
        }
      }

      camera.position.copy(_pos);
      camera.lookAt(_lookAt);
      if (!reducedMotion) {
        // Subtle handheld maritime camera breathing (~0.1 deg, zero sickness)
        const bt = (breathTimeRef.current += dt);
        camera.rotateX(Math.sin(bt * 0.72) * 0.0014);
        camera.rotateY(Math.cos(bt * 0.54) * 0.0016);
        camera.rotateZ(Math.sin(t * Math.PI * 2) * Math.min(.047, Math.abs(spring.velocity) * .12) + Math.sin(bt * 0.95) * 0.0012);
        if (!orientation.current) orientation.current = camera.quaternion.clone();
        camera.quaternion.copy(orientation.current.slerp(camera.quaternion, 1 - Math.exp(-18 * dt)));
      } else orientation.current = null;

      const cam = camera as THREE.PerspectiveCamera;
      const speed = Math.abs(spring.velocity);
      const velocityFov = reducedMotion ? 0 : speed * FOV_VELOCITY_SCALE;
      const targetBaseFov =
        spring.currentT >= 0.5
          ? THREE.MathUtils.lerp(
              BASE_FOV,
              heroFov,
              THREE.MathUtils.smoothstep((spring.currentT - 0.5) * 2.0, 0.2, 0.95)
            )
          : BASE_FOV;
      const burstFov = reducedMotion ? 0 : journeyManager.burstLift*.42+kick*10;
      const skyFov = skyState === "descending" && !reducedMotion ? 9*(1-THREE.MathUtils.smoothstep(journeyManager.skypieaAscentProgress,.8,1)) : skyState === "ascending" ? 14 * journeyManager.skypieaAscentProgress + 4 : skyState === "swapping" ? 5 : 0;
      const targetFOV = THREE.MathUtils.clamp(THREE.MathUtils.lerp(targetBaseFov,48+16*portraitWeight,homeBlend) + portraitVoyage*12 + velocityFov + burstFov + skyFov, BASE_FOV, MAX_DYNAMIC_FOV);

      const sec=journeyManager.skypieaAscentProgress*ASCENT_SECONDS;
      const chaseFov=40+28*THREE.MathUtils.smoothstep(sec,.65,3.15)-22*THREE.MathUtils.smoothstep(sec,3.2,6);
      const nextFov = THREE.MathUtils.damp(cam.fov, skyState==="ascending" && !reducedMotion ? chaseFov : targetFOV, 4.5, dt);
      if (Math.abs(nextFov - cam.fov) > 0.001) {
        cam.fov = nextFov;
        cam.updateProjectionMatrix();
      }

      descentDistanceRef.current = camera.position.length();
      velocityRef.current = spring.velocity;
    } else {
      const speed = 20.0 * dt;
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
      orientation.current = null;
      camera.rotation.order = "YXZ";
      camera.rotation.y = yaw;
      camera.rotation.x = pitch;

      descentDistanceRef.current = camera.position.length();
      velocityRef.current = 0;
    }
  });

  return null;
}
