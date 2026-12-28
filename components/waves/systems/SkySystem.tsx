"use client";

import React, { useRef, useMemo, useEffect, MutableRefObject } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { PhaseInfo, WorldPhase, isPhaseAtLeast } from "./WorldPhase";

import { journeyManager } from "./JourneyManager";
import { ports } from "./WorldTrajectory";
import { daylight } from "./EnvironmentController";

// Bake two bands of billows once. The red channel holds light and alpha holds
// coverage, so a change of sun angle never requires rebuilding the panorama.
function cloudBank() {
  const canvas = document.createElement("canvas");
  canvas.width = 4096;
  canvas.height = 160;
  const ctx = canvas.getContext("2d")!;
  let state = 704;
  const random = () => ((state = Math.imul(1664525,state)+1013904223 >>> 0) / 4294967296);
  for (let band = 0; band < 2; band++) {
    for (let i = 0; i < 34; i++) {
      const x = (i+random())*canvas.width/34;
      const base = 154 - band*8 - random()*13;
      const size = (band ? 16 : 9) + random()**2 * (band ? 59 : 30);
      for (let j = -4; j <= 4; j++) {
        const radius = size * (.36+random()*.48) * (1-Math.abs(j)*.14);
        const y = base - radius*(.58+random()*.44) - 3*random();
        const width = (1.28+random()*.35)*radius;
        for (const wrap of [-canvas.width,0,canvas.width]) {
          const cx = x + j*size*.44 + wrap;
          if (cx < -2*radius || cx>canvas.width+2*radius) continue;
          const gradient = ctx.createLinearGradient(cx,y-radius,cx,base);
          gradient.addColorStop(0,"#ffffff");
          gradient.addColorStop(.15,"#dcdcdc");
          gradient.addColorStop(.65,"#999999");
          gradient.addColorStop(1,"#474747");
          ctx.fillStyle = gradient;
          ctx.beginPath();
          ctx.ellipse(cx,y,width,radius,0,0,2*Math.PI);
          ctx.fill();
        }
      }
    }
  }
  const bank = new THREE.CanvasTexture(canvas);
  bank.wrapS = THREE.RepeatWrapping;
  // Prevent mipmap selection seam where atan(view.z, view.x) wraps across -PI/+PI
  bank.generateMipmaps = false;
  bank.minFilter = THREE.LinearFilter;
  bank.magFilter = THREE.LinearFilter;
  return bank;
}

const SKY_VERT = `
  varying vec3 vDirection;
  varying vec2 vUv;
  void main() {
    vDirection = position;
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

// Calibrated for ACESFilmicToneMapping + sRGB output:
// rich daytime maritime sky that gives water Fresnel clean azure/cobalt tones.
const SKY_FRAG = `
  varying vec2 vUv;
  varying vec3 vDirection;
  uniform vec3 uSun, uHorizon;
  uniform float uSunset, uShafts, uDrift;
  uniform sampler2D uBank;
  uniform float uOpacity;
  void main() {
    vec3 horizon = uHorizon;
    vec3 mid     = vec3(0.09, 0.45, 0.85);
    vec3 zenith  = vec3(0.02, 0.21, 0.58);

    float h = abs(vUv.y - 0.5) * 2.0;

    mid = mix(mid,vec3(.51,.27,.34),uSunset);
    zenith = mix(zenith,vec3(.095,.09,.26),uSunset);
    vec3 col = mix(horizon, mid, smoothstep(0.0, 0.068, h));
    col = mix(col, zenith, smoothstep(0.068, 0.52, h));

    vec3 view = normalize(vDirection);
    float d = length(view-uSun);
    if(view.y>0. && view.y<.25){
      vec2 uv = vec2(atan(view.z,view.x)/6.2831853+uDrift,view.y*4.);
      vec4 bank = texture2D(uBank,uv);
      // A smaller, faster moving layer lights the gaps between the larger banks.
      vec4 wisps = texture2D(uBank,uv*vec2(2.,1.49)+vec2(.31+uDrift,-.08));
      bank.rgb=mix(bank.rgb,wisps.rgb,.52*wisps.a);
      bank.a=max(bank.a,wisps.a*.78);
      float cover = bank.a * smoothstep(.002,.023,view.y) * (1.-smoothstep(.19,.25,view.y));
      vec3 shade = mix(vec3(.24,.44,.72),vec3(.30,.15,.26),uSunset);
      vec3 trim = mix(vec3(1.28,1.33,1.24),vec3(1.68,.94,.48),uSunset);
      float edge = max(0.,bank.a-texture2D(uBank,uv+vec2(.00045,.022)).a);
      vec3 cloud = mix(shade,trim,bank.r) + trim*.54*edge + exp(-5.*d)*vec3(.76,.32,.09);
      col = mix(col,cloud,cover*.95);
    }
    float sun = 1.-smoothstep(.021,.024,d);
    col += uSunset * vec3(1.,.6,.22)*(3.*sun + .68*exp(-12.*d));

    // A soft shaft fans out below each break in the cloud cover.
    if (uShafts > .001 && d < .52) {
      float x = dot(view, normalize(cross(uSun,vec3(0.,1.,0.))));
      float y = view.y-uSun.y;
      float shafts = exp(-550.*pow(abs(x+.14-.54*y),2.))
        + .65*exp(-850.*pow(abs(x+.055-.32*y),2.))
        + .8*exp(-490.*pow(abs(x-.12+.55*y),2.));
      col += vec3(.26,.18,.08)*shafts*uShafts*(1.-smoothstep(.04,.32,d));
    }

    gl_FragColor = vec4(col, uOpacity);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

function DaySky({ phaseInfoRef, rays, still }: { still:boolean; phaseInfoRef: MutableRefObject<PhaseInfo>; rays:boolean }) {
  const meshRef = useRef<THREE.Mesh>(null);
  const matRef = useRef<THREE.ShaderMaterial>(null);
  const uniforms = useMemo(() => ({ uBank: {value: cloudBank()}, uDrift:{value:0}, uOpacity: { value: 0 }, uSun: daylight.direction, uHorizon: daylight.horizon, uSunset: daylight.sunset, uShafts: { value: 0 } }), []);
  const { camera } = useThree();

  useEffect(() => {
    const mesh = meshRef.current;
    return () => {
      uniforms.uBank.value.dispose();
      mesh?.geometry?.dispose();
      matRef.current?.dispose();
    };
  }, []);

  useFrame((_, delta) => {
    if (!matRef.current || !meshRef.current) return;
    const dt = Math.min(delta, 0.1);
    const { phase, phaseProgress } = phaseInfoRef.current;

    const progress = THREE.MathUtils.euclideanModulo(journeyManager.sailingProgress,1);
    if(!still) uniforms.uDrift.value += dt * .00065;
    const nearPort = rays && ports.some(p => Math.abs(p.mid-progress)<.056);
    uniforms.uShafts.value = rays ? THREE.MathUtils.damp(uniforms.uShafts.value,
      nearPort ? THREE.MathUtils.smoothstep(daylight.sunset.value,.82,1) : 0,4,dt) : 0;
    let targetOpacity = 0;
    if (phase === WorldPhase.WHITEOUT) {
      if (phaseProgress > 0.5) {
        targetOpacity = (phaseProgress - 0.5) * 2;
      }
    } else if (isPhaseAtLeast(phase, WorldPhase.BREAKTHROUGH)) {
      targetOpacity = 1;
    }

    uniforms.uOpacity.value = THREE.MathUtils.damp(uniforms.uOpacity.value, targetOpacity, 5.0, dt);
    const isVis = uniforms.uOpacity.value > 0.01;
    meshRef.current.visible = isVis;

    if (isVis) {
      meshRef.current.position.copy(camera.position);
      meshRef.current.scale.setScalar((camera as THREE.PerspectiveCamera).far * .85);
    }
  });

  return (
    <mesh ref={meshRef} scale={5000} renderOrder={-1} frustumCulled={false}>
      <sphereGeometry args={[1, 24, 24]} />
      <shaderMaterial
        ref={matRef}
        vertexShader={SKY_VERT}
        fragmentShader={SKY_FRAG}
        uniforms={uniforms}
        side={THREE.BackSide}
        transparent
        depthWrite={false}
      />
    </mesh>
  );
}

function StarField({
  phaseInfoRef,
  count = 2800,
}: {
  phaseInfoRef: MutableRefObject<PhaseInfo>;
  count?: number;
}) {
  const pointsRef = useRef<THREE.Points>(null);
  const matRef = useRef<THREE.PointsMaterial>(null);

  const geo = useMemo(() => {
    const g = new THREE.BufferGeometry();
    const pos = new Float32Array(count * 3);
    for (let i = 0; i < count * 3; i += 3) {
      const phi = Math.random() * 2 * Math.PI;
      const theta = Math.acos(2 * Math.random() - 1);
      const r = 200 + Math.random() * 100;
      pos[i] = r * Math.sin(theta) * Math.cos(phi);
      pos[i + 1] = r * Math.sin(theta) * Math.sin(phi);
      pos[i + 2] = r * Math.cos(theta);
    }
    g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    return g;
  }, [count]);

  useEffect(() => {
    return () => {
      geo.dispose();
      matRef.current?.dispose();
    };
  }, [geo]);

  useFrame((_, delta) => {
    if (!matRef.current || !pointsRef.current) return;
    pointsRef.current.rotation.y += delta * .004;
    const dt = Math.min(delta, 0.1);
    const { phase, phaseProgress } = phaseInfoRef.current;

    if (phase === WorldPhase.SPACE) {
      pointsRef.current.visible = true;
      matRef.current.opacity = THREE.MathUtils.damp(matRef.current.opacity, 1, 3.0, dt);
    } else if (phase === WorldPhase.HIGH_ATMOSPHERE) {
      pointsRef.current.visible = true;
      const target = 1 - phaseProgress;
      matRef.current.opacity = THREE.MathUtils.damp(matRef.current.opacity, target, 3.0, dt);
    } else {
      pointsRef.current.visible = false;
      matRef.current.opacity = 0;
    }
  });

  return (
    <points ref={pointsRef} geometry={geo}>
      <pointsMaterial
        ref={matRef}
        size={0.65}
        color="white"
        sizeAttenuation
        transparent
        opacity={1}
      />
    </points>
  );
}

export function SkySystem({
  phaseInfoRef,
  still, rays, starsCount = 2800,
}: {
  phaseInfoRef: MutableRefObject<PhaseInfo>;
  rays:boolean;
  still:boolean;
  starsCount?: number;
}) {
  return (
    <>
      <StarField phaseInfoRef={phaseInfoRef} count={starsCount} />
      <DaySky still={still} rays={rays} phaseInfoRef={phaseInfoRef} />
    </>
  );
}
