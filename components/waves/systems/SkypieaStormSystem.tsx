"use client";
import { assetPath } from "@/lib/assetPath";

import React, { useMemo, useRef, useEffect } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import { useGLTF } from "@react-three/drei";
import * as THREE from "three";
import { daylight } from "./EnvironmentController";
import { WhiteSea, preloadSkyIsland, prepareSkyClouds } from "./WhiteSea";
import { journeyManager, useSkypieaAscent } from "./JourneyManager";
import { BalloonOctopus, preloadOctopus } from "./BalloonOctopus";
import { audioManager } from "@/lib/audio/AudioManager";
import { graphicsQuality } from "./GraphicsQuality";
import { ASCENT_SECONDS, FIRE, liftAt, streamPhase, streamBody } from "./Ascent";
import { DROP_SECONDS, returnTime, TOUCHDOWN, HANDOFF } from "./SkyReturn";
import { sampleSea } from "./Swell";

export const GOING_MERRY_GLB_PATH = assetPath("/models/going_merry.glb");

// Sunny length 5979.14 * .004, Merry length 3.386. Keep the existing
// descent rig in its authored units so the octopus sockets stay aligned.
const MERRY_SCALE=23.91656/3/3.386;
const RETURN_SCALE=18/3.39;

const RAIN_COUNT = 900;
const SPRAY_COUNT = 440;
const cues = [[-1.88,"sky-fill"],[-.78,"sky-catch"],[-.55,"sky-fall"],
  [1.42,"sky-catch"],[TOUCHDOWN,"sky-splash"]] as const;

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

// WhiteSea owns the render loop until cloud exit. Keep the sea moving on slow GLB loads.
function PendingOctopus(){
  useFrame(({gl,scene,camera})=>{
    if(journeyManager.skypieaAscent==="descending" && returnTime(journeyManager.skypieaAscentProgress)>=0)gl.render(scene,camera);
  },1);
  return null;
}

// Lens droplets only. OceanSystem raises the actual swell in world space.
const BREAKER=`
  varying vec2 v;
  uniform float sec;
  uniform bool reduced;
  float hash(vec2 p){return fract(sin(dot(p,vec2(41.2,77.6)))*4384.3);}
  float noise(vec2 p){
    vec2 a=floor(p),b=fract(p);b=b*b*(3.-2.*b);
    return mix(mix(hash(a),hash(a+vec2(1,0)),b.x),mix(hash(a+vec2(0,1)),hash(a+1.),b.x),b.y);
  }
  void main(){
    if(sec>=5.){
      float t=sec-5.;
      vec2 q=vec2(v.x*8.,v.y*3.+t*6.);
      float fluff=noise(q)*.58+noise(q*2.9)*.29+noise(q*6.3)*.13;
      float wall=smoothstep(.15,.52,abs(v.x-.5));
      float layer=smoothstep(.43,.8,fluff)*wall*smoothstep(0.,.75,t);
      gl_FragColor=vec4(mix(vec3(.44,.56,.67),vec3(.94,.88,.79),fluff),layer*.62);
      return;
    }
    if(sec>=3.){
      float age=sec-3.;
      vec2 uv=v*vec2(19.,11.);
      uv.y+=age*age*(2.+hash(floor(uv.xx))*6.);
      vec2 d=fract(uv)-.5;
      float seed=hash(floor(uv));
      float r=length(d*vec2(1.,.83));
      float bead=step(.73,seed)*(1.-smoothstep(.08,.16,r))*(1.-smoothstep(.15,1.,age));
      gl_FragColor=vec4(mix(vec3(.08,.19,.27),vec3(.9,.98,1.),smoothstep(.03,.09,d.y)),bead*.68);
      return;
    }
    float opacity=smoothstep(.85,1.23,sec)*(1.-smoothstep(1.53,1.94,sec));
    gl_FragColor=vec4(.04,.11,.17,reduced?opacity:0.);
  }`;

const GEYSER_VERT = `
  varying vec2 vUv;
  varying vec3 vNormal;
  varying vec3 vViewPos;
  uniform float uTime;
  uniform float uSurge;
  uniform float uHeight;
  void main() {
    vUv = uv;
    vec3 p = position;
    float angle=atan(p.z,p.x);
    float flow=uv.y*uHeight*.093-uTime*6.;
    float twist=sin(flow+angle*4.)+.54*sin(angle*11.-flow*1.9)+.27*sin(angle*21.+flow*2.1);
    float lip=smoothstep(.84,1.,uv.y);
    // Redistribute the last grid rows in physical units. A stretched
    // cylinder otherwise pulls the cap into a cone as altitude increases.
    float tip=clamp((1.-uv.y)/.08333,0.,1.);
    float cap=min(4.,uHeight*.08333);
    if(tip<1.){
      p.xz*=sqrt(max(0.,tip*(2.-tip)));
      float below=cap*tip*tip+(uHeight*.08333-cap)*pow(tip,7.);
      p.y=50.+(1.16-below+.74*twist*tip)*100./max(6.,uHeight);
    }else p.y+=lip*twist*min(.88,66./max(uHeight,1.));
    p.xz+=vec2(sin(flow*.44),cos(flow*.57))*sin(uv.y*3.14159)*2.4;
    float flare = 1.0 + 0.13 * twist + lip*.26 + 0.55 * pow(1.0 - uv.y, 2.5);
    p.x *= flare * mix(0.55, 1.0, uSurge);
    p.z *= flare * mix(0.55, 1.0, uSurge);
    vec4 mvPos = modelViewMatrix * vec4(p, 1.0);
    vViewPos = -mvPos.xyz;
    vNormal = normalize(normalMatrix * normal);
    gl_Position = projectionMatrix * mvPos;
  }
`;

const GEYSER_FRAG = `
  float hashFlow(vec2 p){
    vec3 q=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973));
    q+=dot(q,q.yzx+33.33);
    return fract((q.x+q.y)*q.z);
  }
  float foamNoise(vec2 p){
    vec2 i=floor(p), f=fract(p);
    f=f*f*(3.-2.*f);
    return mix(mix(hashFlow(i),hashFlow(i+vec2(1,0)),f.x),
      mix(hashFlow(i+vec2(0,1)),hashFlow(i+vec2(1,1)),f.x),f.y);
  }
  varying vec2 vUv;
  varying vec3 vNormal;
  varying vec3 vViewPos;
  uniform float uTime;
  uniform float uOpacity;
  void main() {
    vec3 N = normalize(vNormal);
    vec3 V = normalize(vViewPos);
    float fres = pow(1.0 - abs(dot(N, V)), 1.5);

    // Two advection speeds break up the foam front.
    float u = vUv.x * 6.283185;
    float v = vUv.y * 17.0 - uTime * 9.5;
    float sheet=foamNoise(vec2(u*9.,vUv.y*22.+uTime*6.));
    float mist=foamNoise(vec2(u*37.,vUv.y*47.-uTime*17.));
    v+=sheet*.78+mist*.32;
    float rib1 = sin(u * 14.0 + sin(v * 0.6 + u * 3.0) * 1.8);
    float rib2 = sin(u * 27.0 - v * 0.8 + sin(v * 1.2) * 0.9);
    float rush = sin(v * 1.9 + rib1 * 1.3) * 0.5 + 0.5;
    float filaments = smoothstep(0.05, 0.92, (rib1 * 0.38 + rib2 * 0.34 + 0.32) * (0.45 + 0.55 * rush));

    vec3 deep = vec3(0.02, 0.16, 0.34);
    vec3 mid = vec3(0.11, 0.48, 0.70);
    vec3 crest = vec3(0.84, 0.95, 1.0);
    vec3 col = mix(deep, mid, clamp(fres * 0.75 + rush * 0.35, 0.0, 1.0));
    col = mix(col, crest, clamp(filaments * 0.88 + fres * 0.32, 0.0, 1.0));

    float grain=foamNoise(vec2(32.*u+rib1*1.4,v*2.3))+
      .63*foamNoise(vec2(u*91.+rib2*3.,v*4.7+uTime))-.81;
    float spray=smoothstep(.03,.57,grain+.28*filaments);
    col=mix(col*vec3(.68,.84,.93),crest,spray*.64);
    float froth=(mist-.5)*.094+grain*.12+sin(u*23.+v)*.02;
    float edge=vUv.y+froth;
    col=mix(col,crest,smoothstep(.78,1.,edge)*.94+.05*filaments);
    float verticalFade=.97*(1.-smoothstep(.94,1.08,edge));
    float alpha=clamp((.8+.23*filaments+.17*fres)*verticalFade*uOpacity,0.,1.);
    alpha*=smoothstep(.025,.32,vUv.y+.13*grain);
    #ifdef CORE
      col=mix(crest,mid,.18+.2*grain);
      alpha=uOpacity*smoothstep(.01,.12,vUv.y);
    #endif
    #ifdef SHEETS
      float falling=foamNoise(vec2(u*11.+sin(vUv.y*9.),vUv.y*9.+uTime*5.));
      alpha*=smoothstep(.4,.79,falling+grain*.44)*.71;
      col=mix(mid,crest,falling);
    #endif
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
      // Three depth bands share one draw and one particle budget.
      const band=i%3;
      const angle=i*2.39996323;
      const radius=8+band*35+(i*.754878%1)*32;
      const rx=Math.cos(angle)*radius;
      const ry=(i*.618034%1)*145-35;
      const rz=Math.sin(angle)*radius;
      const speed=124-band*24+13*(i*.412215%1);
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
      geo.dispose(); // R3F owns the declarative rain material.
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
    const descending=journeyManager.skypieaAscent==="descending";
    const fallTime=returnTime(journeyManager.skypieaAscentProgress);
    const fallSpeed=descending ? Math.max(0,1-Math.abs(fallTime-1.36)/1.18) : 0;
    mesh.position.set(camera.position.x, camera.position.y - 10, camera.position.z);
    mat.opacity = Math.min(0.46, storm * 0.46) + daylight.lightning.value * 0.22;

    const attr = geo.getAttribute("position") as THREE.BufferAttribute;
    const arr = attr.array as Float32Array;
    for (let i = 0; i < RAIN_COUNT; i++) {
      const band=i%3;
      const speed=seeds[i*4+3];
      const shear=20-band*4;
      let x = seeds[i * 4]-shear*dt;
      let y = seeds[i * 4 + 1] - (speed-fallSpeed*66) * dt;
      const z = seeds[i * 4 + 2];
      if (y < -35) {
        y+=145;
        x+=145*shear/speed;
      }
      seeds[i * 4] = x;
      seeds[i * 4 + 1] = y;
      seeds[i * 4 + 2] = z;
      const o = i * 6;
      arr[o] = x;
      arr[o + 1] = y;
      arr[o + 2] = z;
      arr[o + 3] = x - (.94-.22*band);
      arr[o + 4] = y - (5.2-1.65*band+(i%7)*.19)*(1-1.75*fallSpeed);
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

function GoingMerryActor({ reduced }: { reduced: boolean }) {
  const phase = useSkypieaAscent();
  const hullReady=useRef<Promise<unknown>>(Promise.resolve());
  const start=React.useCallback(()=>{
    void hullReady.current.then(()=>{
      if(journeyManager.skypieaAscent==="preparing")journeyManager.setSkypieaAscent("swapping");
    });
  },[]);
  const { scene } = useGLTF(GOING_MERRY_GLB_PATH, "/draco/");
  const groupRef = useRef<THREE.Group>(null);
  const passenger=useRef<THREE.Group|null>(null);
  const breakerRef=useRef<THREE.Mesh>(null);
  const breaker=useMemo(()=>({value:0}),[]);
  const reveal=useMemo(()=>({value:new THREE.Vector2(1,0)}),[]);
  const waveUniforms=useMemo(()=>({sec:breaker,reduced:{value:reduced}}),[breaker,reduced]);
  const debris=useRef<THREE.InstancedMesh>(null);
  const chip=useMemo(()=>new THREE.Object3D(),[]);
  const geyserRef = useRef<THREE.Mesh>(null);
  const boilRef = useRef<THREE.Mesh>(null);

  const sprayMap=useMemo(()=>{
    const tex=makeSoftMistTexture();
    const canvas=tex.image as HTMLCanvasElement;
    const ctx=canvas.getContext("2d")!;
    ctx.clearRect(0,0,128,128);
    ctx.fillStyle="rgba(202,232,244,.72)";
    for(let i=0;i<76;i++){
      const radius=49*Math.sqrt(i/76);
      ctx.beginPath();
      ctx.ellipse(64+Math.cos(i*2.4)*radius*.72,64+Math.sin(i*2.4)*radius,1+5*(1-i/76),2+9*(1-i/76),.26,0,Math.PI*2);
      ctx.fill();
    }
    return tex;
  },[]);
  useEffect(()=>()=>sprayMap.dispose(),[sprayMap]);
  const mistTex = useMemo(() => makeSoftMistTexture(), []);
  useEffect(() => () => mistTex.dispose(), [mistTex]);

  const geyserUniforms = useMemo(
    () => ({
      uTime: { value: 0 },
      uSurge: { value: 0 },
      uHeight: {value:1},
      uOpacity: { value: 0 },
    }),
    []
  );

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

  const gust=useMemo(()=>({value:0}),[]);
  const merryClone = useMemo(() => {
    const c = scene.clone();
    c.traverse((obj) => {
      if (!(obj instanceof THREE.Mesh)) return;
      if(obj.material instanceof THREE.MeshStandardMaterial)obj.material=obj.material.clone();
      if(/^(Mainsail|Flags|Rigging)/.test(obj.name) && obj.material instanceof THREE.MeshStandardMaterial){
        const cloth=obj.material;
        cloth.onBeforeCompile=shader=>{
          shader.uniforms.gust=gust;
          shader.vertexShader="uniform float gust;\n"+shader.vertexShader.replace("#include <begin_vertex>",
            "#include <begin_vertex>\n transformed.z += .046*gust*smoothstep(.45,2.6,position.y)*sin(position.y*5.+position.x*2.);");
        };
        obj.material=cloth;
      }
      obj.castShadow = true;
      obj.receiveShadow = true;
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      for (const m of mats) {
        if (m instanceof THREE.MeshStandardMaterial) {
          const before=m.onBeforeCompile;
          const sail=/^(Mainsail|Flags|Rigging)/.test(obj.name);
          m.customProgramCacheKey=()=>sail?"sky-sail-reveal":"sky-hull-reveal";
          m.onBeforeCompile=(shader,renderer)=>{
            before.call(m,shader,renderer);
            shader.uniforms.showHull=reveal;
            shader.fragmentShader="uniform vec2 showHull;\n"+shader.fragmentShader.replace("#include <opaque_fragment>",`
              float rim=pow(1.-abs(dot(normal,normalize(vViewPosition))),2.);
              outgoingLight*=mix(.085,1.,showHull.x);
              outgoingLight+=vec3(.47,.75,1.)*rim*showHull.y*2.7;
              outgoingLight+=vec3(.27,.14,.043)*showHull.x*diffuseColor.rgb;
              #include <opaque_fragment>
            `);
          };
          m.envMapIntensity = 0.95;
          if (m.map && m.map.colorSpace !== THREE.SRGBColorSpace) {
            m.map.colorSpace = THREE.SRGBColorSpace;
            m.map.needsUpdate = true;
          }
        }
      }
    });
    return c;
  }, [scene,gust,reveal]);
  useEffect(()=>()=>merryClone.traverse(o=>{
    if(o instanceof THREE.Mesh && o.material instanceof THREE.MeshStandardMaterial)o.material.dispose();
  }),[merryClone]);

  const {gl,camera,scene:world}=useThree();
  useEffect(()=>{
    // Compile the ship with the voyage lighting before the swap reveals it.
    const preview=new THREE.Scene();
    preview.add(merryClone.clone(true));
    merryClone.traverse(o=>{if(o instanceof THREE.Mesh && o.material.map)gl.initTexture(o.material.map);});
    const passes=[preview,breakerRef.current,geyserRef.current,boilRef.current,sprayRefPoints.current];
    const compile=()=>Promise.allSettled(passes.map(o=>o && gl.compileAsync(o,camera,world)));
    // Water first sees the Merry shortly before touchdown. Prepare its
    // linear-output mirror variant too, then restore the canvas immediately.
    const mirror=new THREE.WebGLRenderTarget(1,1);
    const previous=gl.getRenderTarget();
    try{
      gl.setRenderTarget(mirror);
      hullReady.current=compile().then(compile);
    }finally{
      gl.setRenderTarget(previous);
      mirror.dispose();
    }
  },[gl,camera,world,merryClone]);
  const elapsedRef = useRef(0);
  const prevStateRef = useRef<string>("idle");

  useFrame(({ clock }, delta) => {
    const dt = Math.min(delta, 0.08);
    const state = journeyManager.skypieaAscent;
    gust.value=0;
    if(debris.current)debris.current.visible=false;

    if (state !== prevStateRef.current) {
      if (state === "swapping" || state === "descending") elapsedRef.current = 0;
      prevStateRef.current = state;
    }

    const g = groupRef.current;
    const curtain=breakerRef.current;
    const geyser = geyserRef.current;
    const boil = boilRef.current;
    const sprayPts = sprayRefPoints.current;
    if (!g || !curtain || !geyser || !boil || !sprayPts) return;

    if (state === "idle" || state === "preparing" || state === "arrival" || state === "island") {
      g.visible = false;
      curtain.visible=false;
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
      // Sunny publishes its pose at -1. Test the same clock before advancing.
      const previous=journeyManager.skypieaAscentProgress;
      const u = Math.min(1,t/(reduced?1:DROP_SECONDS));
      journeyManager.skypieaAscentProgress=u;
      const done=u>=1;
      if(reduced){
        g.visible=curtain.visible=geyser.visible=boil.visible=sprayPts.visible=false;
        if(done)journeyManager.resumeBlueSea();
        return;
      }
      const sec=returnTime(u);
      const ease=THREE.MathUtils.smoothstep;
      if(!done && !journeyManager.orientationPaused && !document.hidden){
        for(const [time,sound] of cues)if(sec-dt<time && sec>=time)audioManager.playSfx(sound);
      }
      // Continuous velocity at line tension and at the start of the final glide.
      // 0 -> 64 units/s, brake to 12, then carry the hull to the water.
      const fall=THREE.MathUtils.clamp(sec/1.5,0,1);
      const brake=THREE.MathUtils.clamp(sec-1.5,0,1);
      const glide=THREE.MathUtils.clamp((sec-2.5)/(TOUCHDOWN-2.5),0,1);
      const height=48*(1-fall*fall)+38-64*brake+26*brake*brake+
        12*(TOUCHDOWN-2.5)*(1-glide);
      const impact=Math.max(0,sec-TOUCHDOWN);
      const bounce=-2.25*Math.sin(impact*10)*Math.exp(-3.3*impact);
      const load=Math.sin(brake*Math.PI);
      const bank=Math.sin(glide*Math.PI);
      gust.value=(.25+.74*bank+.52*load)*Math.sin(sec*14)+bounce*.35;
      g.visible=!done && returnTime(previous)<HANDOFF;
      // The ocean mesh sits at -3. Settle the keel below the sampled wave
      // before transferring the load, even on the first rebound.
      const surface=sea.height-3;
      const draft=1.58*ease(sec,TOUCHDOWN-.075,TOUCHDOWN+.16);
      g.position.set(anchor.x,surface+.1*RETURN_SCALE+height+bounce-draft,anchor.z);
      g.scale.setScalar(RETURN_SCALE);
      g.rotation.set(.38*(1-fall)+.09*Math.sin(fall*Math.PI)-.125*load+.06*bank+bounce*.044,
        anchor.heading+.04*bank,.11*(1-fall)+.075*load+.05*Math.sin(glide*6.28)+bounce*.034,"YXZ");
      journeyManager.skypieaMerryY=g.position.y;
      geyser.visible=false;
      const splash=impact>0 && impact<1.76 && !done;
      boil.visible=splash;
      sprayPts.visible=splash;
      if(splash){
        const fade=1-ease(impact,.38,1.76);
        boil.position.set(anchor.x,surface+.42,anchor.z);
        boil.scale.set(13+impact*23,18+impact*23,1);
        (boil.material as THREE.MeshBasicMaterial).opacity=.44*fade;
        const mat=sprayPts.material as THREE.PointsMaterial;
        mat.blending=THREE.NormalBlending;
        mat.opacity=.53*fade;
        mat.size=5.2-impact*1.9;
        const attr=sprayGeo.getAttribute("position") as THREE.BufferAttribute;
        const c=Math.cos(anchor.heading),sn=Math.sin(anchor.heading);
        spraySeeds.forEach((seed,i)=>{
          const age=Math.max(0,impact-.19*seed.speed);
          const across=(i%2?1:-1)*(3+age*(seed.radius*.54));
          const along=Math.sin(seed.angle)*(8+age*7);
          const y=age*(14+seed.phase*28)-39*age*age;
          attr.setXYZ(i,anchor.x+c*across+sn*along,surface+y,anchor.z-sn*across+c*along);
        });
        attr.needsUpdate=true;
      }
      if(done)journeyManager.resumeBlueSea();
      return;
    }
    const sprayMaterial=sprayPts.material as THREE.PointsMaterial;
    sprayMaterial.blending=THREE.NormalBlending;
    sprayMaterial.size=4.5;
    sprayMaterial.opacity=.64;

    const SWAP_DUR=2.76;
    const ASCENT_DUR=reduced?1.9:ASCENT_SECONDS;
    if(t<SWAP_DUR){
      // Sunny publishes its pose at priority -1 with the preceding progress.
      // Read the same value here so exactly one hull is visible on every frame.
      g.visible=journeyManager.skypieaAscentProgress>=.5;
      journeyManager.skypieaAscentProgress=t/SWAP_DUR;
      breaker.value=reduced?t:3+Math.max(0,t-1.84);
      curtain.visible=reduced || t>1.84;
      if(t-dt<2.04 && t>=2.04)audioManager.playSfx("reveal");
      gust.value=reduced?0:Math.exp(-(((t-2.25)/.13)**2))*2.2;
      const light=THREE.MathUtils.smoothstep(t,1.78,2.42);
      const strike=reduced?0:Math.exp(-(((t-2.15)/.098)**2));
      reveal.value.set(light,strike);
      const y=-3+sea.height-.12;
      g.position.set(anchor.x,y,anchor.z);
      g.rotation.set(-sea.dx*.32,anchor.heading,sea.dz*.27,"YXZ");
      g.scale.setScalar(MERRY_SCALE);
      journeyManager.skypieaMerryY=y;
      geyser.visible=boil.visible=false;
      sprayPts.visible=!reduced && t>.46 && t<1.98;
      if(sprayPts.visible){
        const attr=sprayGeo.getAttribute("position") as THREE.BufferAttribute;
        const angle=anchor.heading+Math.PI+.15;
        const sn=Math.sin(angle),cs=Math.cos(angle);
        const fade=THREE.MathUtils.smoothstep(t,.46,.94)*(1-THREE.MathUtils.smoothstep(t,1.34,1.98));
        sprayMaterial.size=1.38;
        sprayMaterial.opacity=.56*fade;
        spraySeeds.forEach((s,i)=>{
          const age=(t*1.24+s.phase)%1;
          const x=Math.cos(s.angle)*s.radius*.55,z=30+age*16;
          attr.setXYZ(i,anchor.x+cs*x+sn*z,-3+fade*age*(1-age)*76,anchor.z-sn*x+cs*z);
        });
        attr.needsUpdate=true;
      }
      return;
    }
    curtain.visible=!reduced && t-SWAP_DUR>=FIRE;
    breaker.value=t-SWAP_DUR>2 ? 5+t-SWAP_DUR-2 : 3+Math.min(1.2,Math.max(0,t-SWAP_DUR-FIRE));
    reveal.value.set(1,0);
    // Stage 2: Knock Up Stream erupts & shoots Going Merry straight up through the storm!
    const progress = Math.min(1, (t - SWAP_DUR) / ASCENT_DUR);
    const sec = progress*ASCENT_SECONDS;
    const au = streamPhase(progress);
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
      audioManager.playSfx("timber");
    }
    journeyManager.skypieaAscentProgress = progress;
    const smooth=THREE.MathUtils.smoothstep;
    const calm=smooth(sec,0,.58);
    const kick=smooth(sec,FIRE,.82);
    streamBody.advance(sec);
    const baseY=-3.12+sea.height*(1-calm);
    const shipY=baseY+(reduced?liftAt(sec)-1.65*calm:streamBody.y);
    const crestY=baseY+(reduced?shipY-baseY:streamBody.water);
    if(t-dt<SWAP_DUR+FIRE && sec>=FIRE)audioManager.playSfx("stream-rise");
    if(t-dt<SWAP_DUR+3.24 && sec>=3.24)audioManager.playSfx("stream-spray");
    const pitchUp=reduced?-.19*kick:streamBody.pitch;
    const roll=reduced?0:streamBody.roll;
    gust.value=reduced?0:kick*(.48+.32*Math.sin(sec*21)+streamBody.load);
    g.visible = true;
    const edgeAngle=anchor.heading+Math.PI+.15+2.57-1.39*smooth(sec,.68,1.5)+.83*smooth(sec,3.1,5.5);
    const edge=6.4*smooth(sec,.66,1.07);
    g.position.set(anchor.x+Math.sin(edgeAngle)*edge,shipY+.65*kick,anchor.z+Math.cos(edgeAngle)*edge);
    g.rotation.set(pitchUp, anchor.heading + Math.sin(au * Math.PI * 1.6) * 0.22, roll,"YXZ");
    g.scale.setScalar(MERRY_SCALE);
    journeyManager.skypieaMerryY = shipY;

    // Driftwood thrown from the lip falls behind the accelerating hull.
    if(debris.current && !reduced && sec>1 && sec<6.7){
      const bits=debris.current;
      bits.visible=true;
      for(let i=0;i<bits.count;i++){
        const s=spraySeeds[i],age=(sec*.81+s.phase)%1;
        const r=7.4+age*s.radius*.22;
        chip.position.set(anchor.x+Math.sin(s.angle)*r,crestY+age*7-52*age*age,anchor.z+Math.cos(s.angle)*r);
        chip.rotation.set(5*age,s.angle,age*9);
        const size=Math.sin(Math.PI*age)*.13;
        chip.scale.set(size,size*4,size*.6);
        chip.updateMatrix();
        bits.setMatrixAt(i,chip.matrix);
      }
      bits.instanceMatrix.needsUpdate=true;
    }

    // Towering churning water column (Knock Up Stream)
    const surge = smooth(sec,FIRE,.88);
    geyserUniforms.uTime.value = t;
    geyserUniforms.uSurge.value = surge;
    geyserUniforms.uOpacity.value = Math.min(1, surge * 1.15);
    const colHeight = Math.max(.2,crestY+10.1);
    geyserUniforms.uHeight.value=colHeight;
    geyser.visible = surge>0;
    geyser.position.set(anchor.x, colHeight * 0.5 - 10, anchor.z);
    geyser.scale.set(.67, colHeight / 100, .67);

    // Wide churning eruption ring at ocean surface
    boil.visible = au>.21;
    boil.position.set(anchor.x, -2.55+sea.height, anchor.z);
    boil.scale.setScalar(24 + surge * 39 + Math.sin(t * 7.5) * 4);
    boil.rotation.z = t * 1.4;
    (boil.material as THREE.MeshBasicMaterial).opacity = smooth(au,.21,.32)*.36 * (1 - THREE.MathUtils.smoothstep(au, 0.72, 1.0));

    // Ballistic spray breaks over the lip while entrained foam races up the shaft.
    sprayPts.visible = au>.18 && au < .99;
    sprayMaterial.size=1.45+1.35*surge;
    sprayMaterial.opacity=.6*smooth(au,.18,.32);
    const attr=sprayGeo.getAttribute("position") as THREE.BufferAttribute;
    spraySeeds.forEach((sd,i)=>{
      const layer=i%3;
      const life=(sd.phase+t*(.6+layer*.5+sd.speed*.37))%1;
      const base=i%4===0 || sec<.75;
      if(!base && i%5===1){
        const band=Math.floor(i/45);
        const h=(band*29+12)%241;
        const radius=13+sd.radius*.18;
        attr.setXYZ(i,anchor.x+Math.cos(sd.angle)*radius,h+sd.phase*3,anchor.z+Math.sin(sd.angle)*radius);
        return;
      }
      const a=sd.angle+life*.76+t*.49;
      const r=base?11+life*(4+sd.radius*.18):6+life*(7+sd.radius*.17);
      if(!base && i%4===2){
        const side=i%8===2?1:-1;
        const dx=side*(1.17+life*(1.5+streamBody.spray*4)),dz=Math.sin(sd.angle)*3.28;
        const s=Math.sin(anchor.heading),c=Math.cos(anchor.heading);
        attr.setXYZ(i,g.position.x+dx*c+dz*s,crestY+life*(6+streamBody.spray*15)-life*life*24,g.position.z+dz*c-dx*s);
        return;
      }
      const y=base?-3+life*(1-life)*(3+surge*48):crestY+life*(6+sd.radius*.13)-life*life*69;
      attr.setXYZ(i,anchor.x+Math.cos(a)*r,y,anchor.z+Math.sin(a)*r);
    });
    attr.needsUpdate=true;
  });

  return (
    <>
      {phase!=="idle" && <React.Suspense fallback={<PendingOctopus />}>
        <WhiteSea passenger={passenger} source={scene} reduced={reduced} onReady={start} />
        {!reduced && <BalloonOctopus merry={groupRef} passenger={passenger} />}
      </React.Suspense>}
      <group ref={groupRef} visible={false}>
        <primitive object={merryClone} dispose={null} />

      </group>

      <mesh ref={breakerRef} visible={false} frustumCulled={false} renderOrder={9999}>
        <planeGeometry args={[2,2]}/>
        <shaderMaterial transparent depthTest={false} depthWrite={false} uniforms={waveUniforms}
          vertexShader="varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}"
          fragmentShader={BREAKER}/>
      </mesh>
      <instancedMesh ref={debris} args={[undefined,undefined,graphicsQuality.assetTier==="lite"?8:22]} visible={false} frustumCulled={false}>
        <boxGeometry/><meshBasicMaterial color="#694432" />
      </instancedMesh>
      {/* Knock Up Stream Water Column */}
      <mesh ref={geyserRef} visible={false} frustumCulled={false}>
        <cylinderGeometry args={[10, 19, 100, 96, 84, true]} />
        <shaderMaterial
          transparent
          depthWrite={false}
          side={THREE.DoubleSide}
          uniforms={geyserUniforms}
          vertexShader={GEYSER_VERT}
          fragmentShader={GEYSER_FRAG}
        />
        <mesh renderOrder={-2}>
          <cylinderGeometry args={[7,14,100,40,46,true]}/>
          <shaderMaterial transparent depthWrite={false} uniforms={geyserUniforms} defines={{CORE:1}}
            vertexShader={GEYSER_VERT} fragmentShader={GEYSER_FRAG}/>
        </mesh>
        <mesh renderOrder={2}>
          <cylinderGeometry args={[12,21,100,52,56,true]}/>
          <shaderMaterial transparent depthWrite={false} uniforms={geyserUniforms} defines={{SHEETS:1}}
            vertexShader={GEYSER_VERT} fragmentShader={GEYSER_FRAG}/>
        </mesh>
      </mesh>

      {/* Boiling ocean base */}
      <mesh ref={boilRef} rotation={[-Math.PI / 2, 0, 0]} visible={false}>
        <planeGeometry args={[2.2, 2.2]} />
        <meshBasicMaterial map={mistTex} color="#d8f4ff" transparent opacity={0} side={THREE.DoubleSide} depthWrite={false} />
      </mesh>

      {/* Soft Upward-Shooting Mist & Spray Plume */}
      <points ref={sprayRefPoints} geometry={sprayGeo} visible={false} frustumCulled={false}>
        <pointsMaterial
          map={sprayMap}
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
  const active=useSkypieaAscent()!=="idle";
  useEffect(()=>{
    if(!active)return;
    graphicsQuality.beginBusy("skypiea");
    return ()=>graphicsQuality.endBusy("skypiea");
  },[active]);
  const queued=useRef(false);

  useEffect(()=>{
    return ()=>audioManager.setVoyageLayer("sea");
  },[]);
  useFrame(() => {
    const phase=journeyManager.skypieaAscent;
    const flight=journeyManager.skypieaAscentProgress*ASCENT_SECONDS;
    audioManager.setVoyageLayer(phase==="ascending" ? (flight<FIRE || flight>6.18?"hush":"launch") :
      phase==="arrival" || phase==="island" ? phase :
      phase==="descending" ? "return" :
      phase==="swapping" || daylight.storm.value>.16 ? "storm" : "sea");
    const progress=journeyManager.sailingProgress;
    if (!queued.current && ((progress>.715 && progress<.855) || phase!=="idle")) {
      queued.current=true;
      const prepare=()=>{
        useGLTF.preload(GOING_MERRY_GLB_PATH,"/draco/");
        void preloadSkyIsland();
        if(!reducedMotion)preloadOctopus();
        audioManager.prepareSkyAudio();
        prepareSkyClouds();
        setMerryNeeded(true);
      };
      if(window.requestIdleCallback)window.requestIdleCallback(prepare,{timeout:450});
      else window.setTimeout(prepare,20);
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
