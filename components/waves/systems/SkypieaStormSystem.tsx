"use client";

import React, { useMemo, useRef, useEffect } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import { useGLTF } from "@react-three/drei";
import * as THREE from "three";
import { daylight } from "./EnvironmentController";
import { WhiteSea, preloadSkyIsland } from "./WhiteSea";
import { journeyManager, useSkypieaAscent } from "./JourneyManager";
import { sampleSea } from "./Swell";

export const GOING_MERRY_GLB_PATH = "/models/going_merry.glb";

// Going Merry raw length is 3.39 (+Z bow, min.y=-0.10). Scale to ~18.0 world units (~0.86× Sunny).
const MERRY_SCALE = 18.0 / 3.39;
const MERRY_Y_OFFSET = 0.10 * MERRY_SCALE;

const RAIN_COUNT = 900;
const SPRAY_COUNT = 160;

function makeSoftMistTexture(): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext("2d")!;
  const g = ctx.createRadialGradient(64, 64, 2, 64, 64, 62);
  g.addColorStop(0.0, "rgba(255,255,255,0.95)");
  g.addColorStop(0.35, "rgba(215,244,255,0.55)");
  g.addColorStop(0.75, "rgba(150,215,245,0.14)");
  g.addColorStop(1.0, "rgba(150,215,245,0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

const AURA_VERT = `
  varying vec3 vN;
  varying vec3 vV;
  void main() {
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    vV = normalize(-mv.xyz);
    vN = normalize(normalMatrix * normal);
    gl_Position = projectionMatrix * mv;
  }
`;

const AURA_FRAG = `
  varying vec3 vN;
  varying vec3 vV;
  uniform float uOpacity;
  void main() {
    // Pure soft radial glow that fades smoothly to 0 at silhouette edge (zero hard ring)
    float ndv = max(0.0, dot(normalize(vN), normalize(vV)));
    float core = pow(ndv, 3.6);
    float inner = pow(ndv, 1.8) * smoothstep(0.0, 0.55, ndv);
    vec3 col = mix(vec3(0.42, 0.90, 1.0), vec3(1.0, 0.92, 0.65), core);
    float alpha = (core * 0.58 + inner * 0.16) * uOpacity;
    gl_FragColor = vec4(col, alpha);
  }
`;

const RING_FRAG = `
  varying vec2 vUv;
  uniform float uOpacity;
  uniform float uTime;
  void main() {
    vec2 p = vUv * 2.0 - 1.0;
    float r = length(p);
    float ang = atan(p.y, p.x);
    float band = exp(-pow((r - 0.72) / 0.14, 2.0));
    float shimmer = 0.65 + 0.35 * sin(ang * 10.0 - uTime * 8.0);
    vec3 col = mix(vec3(0.32, 0.88, 1.0), vec3(1.0, 0.92, 0.65), shimmer * 0.55);
    gl_FragColor = vec4(col, band * shimmer * uOpacity);
  }
`;

const GEYSER_VERT = `
  varying vec2 vUv;
  varying vec3 vNormal;
  varying vec3 vViewPos;
  uniform float uTime;
  uniform float uSurge;
  void main() {
    vUv = uv;
    vec3 p = position;
    float twist = sin(p.y * 0.05 - uTime * 10.0 + atan(p.z, p.x) * 4.0);
    float flare = 1.0 + 0.11 * twist + 0.55 * pow(1.0 - uv.y, 2.5);
    p.x *= flare * mix(0.55, 1.0, uSurge);
    p.z *= flare * mix(0.55, 1.0, uSurge);
    vec4 mvPos = modelViewMatrix * vec4(p, 1.0);
    vViewPos = -mvPos.xyz;
    vNormal = normalize(normalMatrix * normal);
    gl_Position = projectionMatrix * mvPos;
  }
`;

const GEYSER_FRAG = `
  varying vec2 vUv;
  varying vec3 vNormal;
  varying vec3 vViewPos;
  uniform float uTime;
  uniform float uOpacity;
  void main() {
    vec3 N = normalize(vNormal);
    vec3 V = normalize(vViewPos);
    float fres = pow(1.0 - abs(dot(N, V)), 1.5);

    // Fine vertical rushing water filaments & churning foam (no flat horizontal bands)
    float u = vUv.x * 6.283185;
    float v = vUv.y * 14.0 - uTime * 11.5;
    float rib1 = sin(u * 14.0 + sin(v * 0.6 + u * 3.0) * 1.8);
    float rib2 = sin(u * 27.0 - v * 0.8 + sin(v * 1.2) * 0.9);
    float rush = sin(v * 1.9 + rib1 * 1.3) * 0.5 + 0.5;
    float filaments = smoothstep(0.05, 0.92, (rib1 * 0.38 + rib2 * 0.34 + 0.32) * (0.45 + 0.55 * rush));

    vec3 deep = vec3(0.02, 0.16, 0.34);
    vec3 mid = vec3(0.11, 0.48, 0.70);
    vec3 crest = vec3(0.84, 0.95, 1.0);
    vec3 col = mix(deep, mid, clamp(fres * 0.75 + rush * 0.35, 0.0, 1.0));
    col = mix(col, crest, clamp(filaments * 0.88 + fres * 0.32, 0.0, 1.0));

    float verticalFade = smoothstep(0.0, 0.06, vUv.y) * (1.0 - smoothstep(0.84, 1.0, vUv.y));
    float alpha = clamp((0.46 + 0.48 * filaments + 0.24 * fres) * verticalFade * uOpacity, 0.0, 0.90);
    gl_FragColor = vec4(col, alpha);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

function StormRain({ reducedMotion }: { reducedMotion: boolean }) {
  const { camera } = useThree();
  const ref = useRef<THREE.LineSegments>(null);
  const matRef = useRef<THREE.LineBasicMaterial>(null);

  const { geo, seeds } = useMemo(() => {
    const pos = new Float32Array(RAIN_COUNT * 2 * 3);
    const data = new Float32Array(RAIN_COUNT * 4);
    for (let i = 0; i < RAIN_COUNT; i++) {
      const rx = (Math.random() - 0.5) * 190;
      const ry = Math.random() * 120 - 15;
      const rz = (Math.random() - 0.5) * 190;
      const speed = 75 + Math.random() * 45;
      data[i * 4] = rx;
      data[i * 4 + 1] = ry;
      data[i * 4 + 2] = rz;
      data[i * 4 + 3] = speed;
      const o = i * 6;
      pos[o] = rx;
      pos[o + 1] = ry;
      pos[o + 2] = rz;
      pos[o + 3] = rx - 0.9;
      pos[o + 4] = ry - 6.5;
      pos[o + 5] = rz - 0.4;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    return { geo: g, seeds: data };
  }, []);

  useEffect(() => {
    return () => {
      geo.dispose();
      matRef.current?.dispose();
    };
  }, [geo]);

  useFrame((_, delta) => {
    const mesh = ref.current;
    const mat = matRef.current;
    if (!mesh || !mat) return;
    const storm = daylight.storm.value;
    const active = storm > 0.04 && journeyManager.skypieaAscent !== "island";
    mesh.visible = active;
    if (!active) return;

    const dt = Math.min(delta, 0.08) * (reducedMotion ? 0.35 : 1);
    mesh.position.set(camera.position.x, camera.position.y - 10, camera.position.z);
    mat.opacity = Math.min(0.46, storm * 0.46) + daylight.lightning.value * 0.22;

    const attr = geo.getAttribute("position") as THREE.BufferAttribute;
    const arr = attr.array as Float32Array;
    for (let i = 0; i < RAIN_COUNT; i++) {
      let x = seeds[i * 4];
      let y = seeds[i * 4 + 1] - seeds[i * 4 + 3] * dt;
      let z = seeds[i * 4 + 2];
      x -= 14 * dt;
      if (y < -35) {
        y = 85 + Math.random() * 25;
        x = (Math.random() - 0.5) * 190;
        z = (Math.random() - 0.5) * 190;
      }
      seeds[i * 4] = x;
      seeds[i * 4 + 1] = y;
      seeds[i * 4 + 2] = z;
      const o = i * 6;
      arr[o] = x;
      arr[o + 1] = y;
      arr[o + 2] = z;
      arr[o + 3] = x - 0.8;
      arr[o + 4] = y - 4.8;
      arr[o + 5] = z - 0.3;
    }
    attr.needsUpdate = true;
  });

  return (
    <lineSegments ref={ref} geometry={geo} frustumCulled={false} visible={false}>
      <lineBasicMaterial
        ref={matRef}
        color="#c6d8ea"
        transparent
        opacity={0}
        depthWrite={false}
      />
    </lineSegments>
  );
}

// Eight gathered panels open above the mast. The lines remain attached
// to the gunwales as the canopy fills and the ship rocks underneath it.
function ReturnCanopy(){
  const lines=useMemo(()=>Array.from({length:8},(_,i)=>{
    const angle=i*Math.PI/4;
    const point=(r:number,y:number)=>new THREE.Vector3(Math.cos(angle)*r,y,Math.sin(angle)*r+.2);
    return new THREE.CatmullRomCurve3([point(2.18,4.12),point(2.12,3.55),point(1.45,2.55),point(.69,.65)]);
  }),[]);
  return (
    <group>
      {lines.map((curve,i)=>(
        <group key={i}>
          <mesh position={[0,4.1,.2]} scale={[1,.84,1]}>
            <sphereGeometry args={[2.2,12,16,i*Math.PI/4,Math.PI/4,0,Math.PI/2]} />
            <meshStandardMaterial color={i%2?"#fb6944":"#ffb260"} emissive="#cc451a" emissiveIntensity={.38} side={THREE.DoubleSide} />
          </mesh>
          <mesh>
            <tubeGeometry args={[curve,22,.035,6,false]} />
            <meshStandardMaterial color="#ff9951" emissive="#c05a22" emissiveIntensity={.4} />
          </mesh>
        </group>
      ))}
      <mesh position={[0,4.11,.2]} rotation={[Math.PI/2,0,0]}>
        <torusGeometry args={[2.18,.065,8,56]} />
        <meshStandardMaterial color="#fff2cc" />
      </mesh>
    </group>
  );
}

function GoingMerryActor({ reduced }: { reduced: boolean }) {
  const phase = useSkypieaAscent();
  useEffect(() => { preloadSkyIsland(); }, []);
  const { scene } = useGLTF(GOING_MERRY_GLB_PATH, "/draco/");
  const groupRef = useRef<THREE.Group>(null);
  const canopyRef = useRef<THREE.Group>(null);
  const magicRef = useRef<THREE.Group>(null);
  const ringRef = useRef<THREE.Mesh>(null);
  const haloRef = useRef<THREE.Mesh>(null);
  const geyserRef = useRef<THREE.Mesh>(null);
  const boilRef = useRef<THREE.Mesh>(null);

  const mistTex = useMemo(() => makeSoftMistTexture(), []);
  useEffect(() => () => mistTex.dispose(), [mistTex]);

  const geyserUniforms = useMemo(
    () => ({
      uTime: { value: 0 },
      uSurge: { value: 0 },
      uOpacity: { value: 0 },
    }),
    []
  );
  const auraUniforms = useMemo(() => ({ uOpacity: { value: 0 } }), []);
  const ringUniforms = useMemo(() => ({ uOpacity: { value: 0 }, uTime: { value: 0 } }), []);

  const sprayRefPoints = useRef<THREE.Points>(null);
  const sprayGeo = useMemo(() => {
    const pos = new Float32Array(SPRAY_COUNT * 3);
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    return g;
  }, []);
  useEffect(() => () => sprayGeo.dispose(), [sprayGeo]);
  const spraySeeds = useMemo(
    () =>
      Array.from({ length: SPRAY_COUNT }, (_, i) => {
        const h1 = Math.sin(i * 127.1 + 311.7) * 43758.5453;
        const h2 = Math.sin(i * 269.5 + 183.3) * 43758.5453;
        const h3 = Math.sin(i * 419.2 + 71.9) * 43758.5453;
        const r1 = h1 - Math.floor(h1);
        const r2 = h2 - Math.floor(h2);
        const r3 = h3 - Math.floor(h3);
        return {
          angle: r1 * Math.PI * 2,
          radius: 14 + r2 * 38,
          phase: r3,
          speed: 0.36 + (i % 9) * 0.08,
        };
      }),
    []
  );

  const merryClone = useMemo(() => {
    const c = scene.clone();
    c.traverse((obj) => {
      if (!(obj instanceof THREE.Mesh)) return;
      obj.castShadow = true;
      obj.receiveShadow = true;
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      for (const m of mats) {
        if (m instanceof THREE.MeshStandardMaterial) {
          m.envMapIntensity = 0.95;
          if (m.map && m.map.colorSpace !== THREE.SRGBColorSpace) {
            m.map.colorSpace = THREE.SRGBColorSpace;
            m.map.needsUpdate = true;
          }
        }
      }
    });
    return c;
  }, [scene]);

  const elapsedRef = useRef(0);
  const prevStateRef = useRef<string>("idle");

  useFrame(({ clock }, delta) => {
    const dt = Math.min(delta, 0.08);
    const state = journeyManager.skypieaAscent;

    if (state !== prevStateRef.current) {
      if (state === "swapping" || state === "descending") elapsedRef.current = 0;
      prevStateRef.current = state;
    }

    const g = groupRef.current;
    const magic = magicRef.current;
    const geyser = geyserRef.current;
    const boil = boilRef.current;
    const sprayPts = sprayRefPoints.current;
    if (!g || !magic || !geyser || !boil || !sprayPts) return;

    if (state === "idle" || state === "arrival" || state === "island") {
      g.visible = false;
      magic.visible = false;
      geyser.visible = false;
      boil.visible = false;
      sprayPts.visible = false;
      journeyManager.skypieaSwapFlash = 0;
      return;
    }

    // Advance cinematic timeline cleanly while unpaused
    if (!journeyManager.orientationPaused && !document.hidden) {
      elapsedRef.current += dt;
    }
    const t = elapsedRef.current;
    const anchor = journeyManager.skypieaAnchor;
    const sea = sampleSea(anchor.x, anchor.z, clock.elapsedTime);

    if (state === "descending") {
      const u = Math.min(1,t/6);
      journeyManager.skypieaAscentProgress=u;
      const canopy=canopyRef.current;
      const done=reduced || u>=1;
      const fall=Math.min(1,u/.31);
      const glide=THREE.MathUtils.clamp((u-.31)/.44,0,1);
      // Free fall, canopy braking, short drop after release, then a damped rebound.
      const height=150-88*fall*fall-62*(glide+.38*glide*(1-glide)*(1-glide));
      const impact=Math.max(0,t-4.5);
      const bounce=-2.6*Math.sin(impact*10)*Math.exp(-3.7*impact);
      const open=THREE.MathUtils.smoothstep(u,.22,.34)*(1-THREE.MathUtils.smoothstep(u,.61,.72));
      g.visible=!done && u<.9;
      g.position.set(anchor.x,-1+sea.height+MERRY_Y_OFFSET+height+bounce,anchor.z);
      g.scale.setScalar(MERRY_SCALE);
      g.rotation.set(-.53*Math.sin(fall*Math.PI)+.13*Math.sin(t*5)*open,anchor.heading,
        .14*Math.sin(t*3)*(1-glide)+bounce*.055);
      journeyManager.skypieaMerryY=g.position.y;
      if(canopy){
        canopy.visible=open>.01;
        canopy.scale.set(open,.64+.36*open,open);
      }
      geyser.visible=false;
      magic.visible=false;
      const splash=u>.75 && u<.96 && !done;
      boil.visible=splash;
      sprayPts.visible=splash;
      if(splash){
        const fade=Math.max(0,1-impact/1.24);
        boil.position.set(anchor.x,sea.height+.65,anchor.z);
        boil.scale.setScalar(12+impact*34);
        (boil.material as THREE.MeshBasicMaterial).opacity=.88*fade;
        const mat=sprayPts.material as THREE.PointsMaterial;
        mat.blending=THREE.NormalBlending;
        mat.opacity=.8*fade;
        mat.size=3.5+impact*4;
        const attr=sprayGeo.getAttribute("position") as THREE.BufferAttribute;
        spraySeeds.forEach((seed,i)=>{
          const radius=5+impact*(8+seed.radius*.53);
          const y=impact*(19+seed.phase*19)-36*impact*impact;
          attr.setXYZ(i,anchor.x+Math.cos(seed.angle)*radius,sea.height+y,anchor.z+Math.sin(seed.angle)*radius);
        });
        attr.needsUpdate=true;
      }
      if(done)journeyManager.resumeBlueSea();
      return;
    }
    if(canopyRef.current)canopyRef.current.visible=false;
    const sprayMaterial=sprayPts.material as THREE.PointsMaterial;
    sprayMaterial.blending=THREE.AdditiveBlending;
    sprayMaterial.size=30;
    sprayMaterial.opacity=.28;

    // Stage 1: 0.0s -> 1.8s — Magic Sunny -> Going Merry transformation
    const SWAP_DUR = 1.8;
    // Stage 2: 1.8s -> 6.6s — Knock Up Stream eruption & vertical ascent into clouds
    const ASCENT_DUR = 4.8;

    if (t < SWAP_DUR) {
      if (journeyManager.skypieaAscent !== "swapping") {
        journeyManager.setSkypieaAscent("swapping");
      }
      const u = t / SWAP_DUR;
      journeyManager.skypieaAscentProgress = u;
      // Sharp radiant peak at u = 0.50 where Sunny vanishes and Going Merry materializes
      const flash = Math.sin(u * Math.PI);
      const sharpFlash = Math.pow(flash, 1.35);
      journeyManager.skypieaSwapFlash = sharpFlash;

      // Going Merry emerges cleanly right at peak u >= 0.45
      const reveal = THREE.MathUtils.smoothstep(u, 0.42, 0.85);
      g.visible = reveal > 0.01;
      g.position.set(anchor.x, -1 + sea.height + MERRY_Y_OFFSET, anchor.z);
      g.rotation.set(sea.dx * 0.4, anchor.heading, sea.dz * 0.4);
      g.scale.setScalar(MERRY_SCALE * (0.15 + 0.85 * reveal));

      // Magic golden-cyan swirling ring & soft luminous Fresnel aura (zero hard sphere edge!)
      magic.visible = true;
      magic.position.set(anchor.x, 8 + sea.height, anchor.z);
      auraUniforms.uOpacity.value = sharpFlash * 0.95;
      ringUniforms.uOpacity.value = sharpFlash * 0.90;
      ringUniforms.uTime.value = t;
      if (haloRef.current) {
        const s = 12 + sharpFlash * 16;
        haloRef.current.scale.setScalar(s);
      }
      if (ringRef.current) {
        ringRef.current.rotation.z = t * 3.8;
        ringRef.current.scale.setScalar(1.0 + u * 1.45);
      }

      // Subtle pre-eruption bubbling boil starts building beneath Going Merry
      const preBoil = THREE.MathUtils.smoothstep(u, 0.55, 1.0);
      geyser.visible = false;
      boil.visible = preBoil > 0.01;
      boil.position.set(anchor.x, -2.4, anchor.z);
      boil.scale.setScalar(16 + preBoil * 28);
      (boil.material as THREE.MeshBasicMaterial).opacity = preBoil * 0.65;
      sprayPts.visible = false;
      return;
    }

    // Stage 2: Knock Up Stream erupts & shoots Going Merry straight up through the storm!
    const au = Math.min(1, (t - SWAP_DUR) / ASCENT_DUR);
    if (au >= 1) {
      geyser.visible = false;
      boil.visible = false;
      sprayPts.visible = false;
      journeyManager.skypieaAscentProgress = 0;
      journeyManager.setSkypieaAscent("arrival");
      return;
    }
    if (journeyManager.skypieaAscent !== "ascending") {
      journeyManager.setSkypieaAscent("ascending");
    }
    journeyManager.skypieaAscentProgress = au;
    journeyManager.skypieaSwapFlash = Math.max(0, 1 - (t - SWAP_DUR) * 2.5) * 0.35;
    magic.visible = false;

    // Dramatic accelerating vertical surge (0 -> 270 world units)
    const ease = au < 0.12
      ? (au / 0.12) * (au / 0.12) * 0.03
      : 0.03 + Math.pow((au - 0.12) / 0.88, 1.55) * 0.97;
    const shipY = -1 + sea.height + MERRY_Y_OFFSET + ease * 270;
    const pitchUp = -THREE.MathUtils.smoothstep(au, 0.02, 0.35) * 0.68
      + Math.sin(au * Math.PI * 3.0) * 0.06;
    const roll = Math.sin(au * Math.PI * 4.5) * 0.11;

    g.visible = true;
    g.position.set(anchor.x, shipY, anchor.z);
    g.rotation.set(pitchUp, anchor.heading + Math.sin(au * Math.PI * 1.6) * 0.35, roll);
    g.scale.setScalar(MERRY_SCALE);
    journeyManager.skypieaMerryY = shipY;

    // Towering churning water column (Knock Up Stream)
    const surge = THREE.MathUtils.smoothstep(au, 0.0, 0.16);
    geyserUniforms.uTime.value = t;
    geyserUniforms.uSurge.value = surge;
    geyserUniforms.uOpacity.value = Math.min(1, surge * 1.15);
    const colHeight = Math.max(40, shipY + 12);
    geyser.visible = true;
    geyser.position.set(anchor.x, colHeight * 0.5 - 3, anchor.z);
    geyser.scale.set(1, colHeight / 100, 1);

    // Wide churning eruption ring at ocean surface
    boil.visible = true;
    boil.position.set(anchor.x, -2.2, anchor.z);
    boil.scale.setScalar(34 + surge * 52 + Math.sin(t * 7.5) * 5);
    boil.rotation.z = t * 1.4;
    (boil.material as THREE.MeshBasicMaterial).opacity = 0.78 * (1 - THREE.MathUtils.smoothstep(au, 0.72, 1.0));

    // Soft luminous mist sprites spiraling upward alongside the Knock Up Stream (zero angular polygons!)
    sprayPts.visible = au < 0.96;
    const pAttr = sprayGeo.getAttribute("position") as THREE.BufferAttribute;
    const pArr = pAttr.array as Float32Array;
    for (let i = 0; i < SPRAY_COUNT; i++) {
      const sd = spraySeeds[i];
      const frac = (sd.phase + t * sd.speed) % 1;
      const a = sd.angle + frac * 5.6 + t * 1.1;
      const r = (sd.radius + frac * 24) * (0.62 + 0.55 * surge);
      const py = -2 + frac * (shipY + 48);
      pArr[i * 3] = anchor.x + Math.cos(a) * r;
      pArr[i * 3 + 1] = py;
      pArr[i * 3 + 2] = anchor.z + Math.sin(a) * r;
    }
    pAttr.needsUpdate = true;
  });

  return (
    <>
      {(phase === "arrival" || phase === "island") && <WhiteSea source={scene} reduced={reduced} />}
      <group ref={groupRef} visible={false}>
        <primitive object={merryClone} dispose={null} />
        <group ref={canopyRef} visible={false}><ReturnCanopy /></group>
      </group>

      {/* Soft Luminous Magic Transformation Aura (Thousand Sunny -> Going Merry) */}
      <group ref={magicRef} visible={false}>
        <mesh ref={haloRef}>
          <sphereGeometry args={[1, 28, 18]} />
          <shaderMaterial
            transparent
            depthWrite={false}
            blending={THREE.AdditiveBlending}
            uniforms={auraUniforms}
            vertexShader={AURA_VERT}
            fragmentShader={AURA_FRAG}
          />
        </mesh>
        <mesh ref={ringRef} rotation={[-Math.PI / 2, 0, 0]}>
          <planeGeometry args={[28, 28]} />
          <shaderMaterial
            transparent
            side={THREE.DoubleSide}
            depthWrite={false}
            blending={THREE.AdditiveBlending}
            uniforms={ringUniforms}
            vertexShader={`varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }`}
            fragmentShader={RING_FRAG}
          />
        </mesh>
      </group>

      {/* Knock Up Stream Water Column */}
      <mesh ref={geyserRef} visible={false} frustumCulled={false}>
        <cylinderGeometry args={[14, 30, 100, 40, 28, true]} />
        <shaderMaterial
          transparent
          depthWrite={false}
          side={THREE.DoubleSide}
          uniforms={geyserUniforms}
          vertexShader={GEYSER_VERT}
          fragmentShader={GEYSER_FRAG}
        />
      </mesh>

      {/* Soft Boiling Ocean Base Ring */}
      <mesh ref={boilRef} rotation={[-Math.PI / 2, 0, 0]} visible={false}>
        <planeGeometry args={[2.2, 2.2]} />
        <meshBasicMaterial map={mistTex} color="#d8f4ff" transparent opacity={0} side={THREE.DoubleSide} depthWrite={false} />
      </mesh>

      {/* Soft Upward-Shooting Mist & Spray Plume */}
      <points ref={sprayRefPoints} geometry={sprayGeo} visible={false} frustumCulled={false}>
        <pointsMaterial
          map={mistTex}
          size={30}
          sizeAttenuation
          transparent
          opacity={0.28}
          depthWrite={false}
          blending={THREE.AdditiveBlending}
          color="#dff6ff"
        />
      </points>
    </>
  );
}

/**
 * SkypieaStormSystem — Localized storm rain ONLY inside the Skypiea zone,
 * plus the lazy Going Merry swap + Knock Up Stream ascent sequence.
 */
export function SkypieaStormSystem({ reducedMotion = false }: { reducedMotion?: boolean }) {
  const [merryNeeded, setMerryNeeded] = React.useState(false);

  useFrame(() => {
    if (!merryNeeded && (daylight.storm.value > 0.15 || journeyManager.skypieaAscent !== "idle")) {
      setMerryNeeded(true);
    }
  });

  return (
    <>
      <StormRain reducedMotion={reducedMotion} />
      {merryNeeded && (
        <React.Suspense fallback={null}>
          <GoingMerryActor reduced={reducedMotion} />
        </React.Suspense>
      )}
    </>
  );
}
