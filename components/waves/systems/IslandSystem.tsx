"use client";

import React, { MutableRefObject, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useGLTF, useTexture } from "@react-three/drei";
import { daylight } from "./EnvironmentController";
import * as THREE from "three";
import { ports, homePort, geography } from "./WorldTrajectory";
import { useFrame } from "@react-three/fiber";
import type { QualityBudget } from "./GraphicsQuality";
import { PhaseInfo, WorldPhase, isPhaseAtLeast } from "./WorldPhase";
import { journeyManager } from "./JourneyManager";
import { FOOSHA_TREE_CROWNS } from "./fooshaTreesData";

export const FOOSHA_GLB_PATH = "/models/ports/foosha_island.glb";

// Build one lush Ghibli/BotW multi-layered leaf-cluster tree crown prototype (11 angled curved cards = 22 tris)
// with smooth spherical outward normals so lighting wraps softly like a painted crown while alpha-cutout
// leaves give crisp feathery silhouettes from every angle (zero blob spheres, zero flat X-cross cutouts!).
function buildPaintedCrownGeometry(): THREE.BufferGeometry {
  const positions: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];

  // UV sub-regions inside NewDH_FengCheCun_Plant_01-Alpha.webp (glTF flipY = false: v=0 top, v=1 bottom)
  const UV_DOME: [number, number, number, number] = [0.09, 0.01, 0.985, 0.56];
  const UV_BOUGH: [number, number, number, number] = [0.53, 0.64, 0.995, 0.995];
  const UV_TUFT: [number, number, number, number] = [0.015, 0.60, 0.25, 0.815];

  const tmpPos = new THREE.Vector3();
  const tmpNorm = new THREE.Vector3();
  const center = new THREE.Vector3(0, -0.35, 0);
  const euler = new THREE.Euler(0, 0, 0, "YXZ");
  const quat = new THREE.Quaternion();
  const corner = new THREE.Vector3();

  const addCard = (
    cx: number, cy: number, cz: number,
    w: number, h: number,
    yaw: number, pitch: number, roll: number,
    uvRect: [number, number, number, number]
  ) => {
    const base = positions.length / 3;
    euler.set(pitch, yaw, roll);
    quat.setFromEuler(euler);
    const localCorners: Array<[number, number, number, number]> = [
      [-0.5, -0.5, uvRect[0], uvRect[3]], // bottom-left
      [ 0.5, -0.5, uvRect[2], uvRect[3]], // bottom-right
      [ 0.5,  0.5, uvRect[2], uvRect[1]], // top-right
      [-0.5,  0.5, uvRect[0], uvRect[1]], // top-left
    ];
    for (const [lx, ly, u, v] of localCorners) {
      corner.set(lx * w, ly * h, 0).applyQuaternion(quat);
      tmpPos.set(cx + corner.x, cy + corner.y, cz + corner.z);
      positions.push(tmpPos.x, tmpPos.y, tmpPos.z);
      uvs.push(u, v);

      // Soft outward spherical normal blended slightly upward (unified sunlit Ghibli canopy shading)
      tmpNorm.subVectors(tmpPos, center).normalize();
      tmpNorm.y = tmpNorm.y * 0.72 + 0.38;
      tmpNorm.normalize();
      normals.push(tmpNorm.x, tmpNorm.y, tmpNorm.z);

      // Baked height + outer-tip AO gradient (warm sunlit spring top, lush forest shadow underside)
      const hT = THREE.MathUtils.clamp((tmpPos.y + 0.78) / 1.85, 0, 1);
      const rT = THREE.MathUtils.clamp(Math.hypot(tmpPos.x, tmpPos.z) / 1.15, 0, 1);
      const ao = THREE.MathUtils.lerp(0.68, 1.24, hT * 0.80 + rT * 0.20);
      colors.push(
        ao * THREE.MathUtils.lerp(0.84, 1.16, hT),
        ao * THREE.MathUtils.lerp(0.92, 1.14, hT),
        ao * THREE.MathUtils.lerp(0.76, 0.86, hT)
      );
    }
    indices.push(base, base + 1, base + 2, base, base + 2, base + 3);
  };

  // Lower/mid skirt ring (5 angled feathery boughs wrapping the full 360° silhouette)
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2 + 0.18;
    const r = 0.42 + (i % 2) * 0.08;
    addCard(
      Math.sin(a) * r, -0.04 + (i % 2) * 0.14, Math.cos(a) * r,
      1.62, 1.32,
      a, -0.34 - (i % 2) * 0.12, (i % 2 ? 0.16 : -0.16),
      i % 2 === 0 ? UV_BOUGH : UV_DOME
    );
  }
  // Upper layered boughs (3 taller rounded dome cards for fluffy oak/camphor silhouette)
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2 + 0.62;
    addCard(
      Math.sin(a) * 0.26, 0.50, Math.cos(a) * 0.26,
      1.48, 1.28,
      a, -0.58, (i === 1 ? 0.14 : -0.14),
      UV_DOME
    );
  }
  // Top apex rounded crown tufts (fluffy rounded crest, eliminates flat umbrella look)
  addCard(0.0, 0.82, 0.06, 1.32, 1.22, 0.35, -0.95, 0.12, UV_BOUGH);
  addCard(-0.08, 0.90, -0.08, 1.16, 1.12, 2.25, -1.08, -0.10, UV_TUFT);
  // Subtle lower shadow skirt so sea-level upward angles never see hollow underside
  addCard(0.0, -0.32, 0.0, 1.42, 1.30, 0.9, -1.46, 0.0, UV_BOUGH);

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute("normal", new THREE.Float32BufferAttribute(normals, 3));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  geo.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  geo.setIndex(indices);
  geo.computeBoundingSphere();
  return geo;
}

// Single InstancedMesh rendering all 320 Foosha tree crowns (7,040 tris total, 1 draw call!)
// reusing the original artist's hand-painted leaf atlas from foosha_island.glb.
function FooshaPaintedForest({
  leafTexture,
  still,
}: {
  leafTexture: THREE.Texture;
  still: boolean;
}) {
  const meshRef = useRef<THREE.InstancedMesh>(null);
  const windTime = useRef({ value: 0 });

  const { geometry, material } = useMemo(() => {
    const geo = buildPaintedCrownGeometry();
    const tex = leafTexture.clone();
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    tex.wrapS = THREE.ClampToEdgeWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
    tex.needsUpdate = true;

    const mat = new THREE.MeshStandardMaterial({
      map: tex,
      alphaTest: 0.40,
      transparent: false,
      side: THREE.DoubleSide,
      roughness: 0.76,
      metalness: 0.0,
      vertexColors: true,
      envMapIntensity: 0.56,
    });
    mat.onBeforeCompile = (shader: THREE.WebGLProgramParametersWithUniforms) => {
      shader.uniforms.uWindTime = windTime.current;
      shader.uniforms.uSunDir = daylight.direction;
      shader.vertexShader =
        "uniform float uWindTime;\nvarying vec3 vCanopyWPos;\n" +
        shader.vertexShader.replace(
          "#include <begin_vertex>",
          `#include <begin_vertex>
           float hMask = clamp((transformed.y + 0.35) * 0.75, 0.0, 1.0);
           vec4 instO = instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
           float gust = sin(uWindTime * 1.55 + instO.x * 0.23 + instO.z * 0.19);
           transformed.x += gust * 0.08 * hMask;
           transformed.z += cos(uWindTime * 1.2 + instO.x * 0.17) * 0.05 * hMask;
           vCanopyWPos = (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).xyz;`
        );
      shader.fragmentShader =
        "uniform vec3 uSunDir;\nvarying vec3 vCanopyWPos;\n" +
        shader.fragmentShader
          .replace(
            "#include <color_fragment>",
            `#include <color_fragment>
             float lfL = dot(diffuseColor.rgb, vec3(0.2126, 0.7152, 0.0722));
             // Keep lush sunlit coastal olive-emerald tones bright & alive without over-darkening texture
             diffuseColor.rgb = mix(vec3(lfL), diffuseColor.rgb, 0.88) * vec3(1.18, 1.22, 0.94);`
          )
          .replace(
            "#include <dithering_fragment>",
            `vec3 vVL = normalize(cameraPosition - vCanopyWPos);
             float bLit = pow(max(dot(vVL, -normalize(uSunDir)), 0.0), 3.5);
             gl_FragColor.rgb += vec3(0.20, 0.26, 0.06) * bLit * 0.55;
             #include <dithering_fragment>`
          );
    };
    return { geometry: geo, material: mat };
  }, [leafTexture]);

  useLayoutEffect(() => {
    const inst = meshRef.current;
    if (!inst) return;
    const dummy = new THREE.Object3D();
    const color = new THREE.Color();
    // Bright near-white tint multipliers preserve the artist's painted leaf colors (never double-darken!)
    const palette = ["#f4ffe0", "#e2f5c8", "#d4ecba", "#fff4cf", "#cde6be"];
    for (let i = 0; i < FOOSHA_TREE_CROWNS.length; i++) {
      const [cx, cy, cz, rx, ry, rz] = FOOSHA_TREE_CROWNS[i];
      const yaw = ((i * 2.39996) % (Math.PI * 2));
      const puff = 1.04 + ((i * 17) % 10) * 0.015;
      dummy.position.set(cx, cy + ry * 0.14, cz);
      dummy.rotation.set(0, yaw, 0);
      dummy.scale.set(rx * puff, ry * puff * 1.20, rz * puff);
      dummy.updateMatrix();
      inst.setMatrixAt(i, dummy.matrix);
      color.set(palette[i % palette.length]);
      inst.setColorAt(i, color);
    }
    inst.instanceMatrix.needsUpdate = true;
    if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
    inst.computeBoundingSphere();
  }, []);

  useFrame((_, delta) => {
    if (still) return;
    windTime.current.value += Math.min(delta, 0.1);
  });

  React.useEffect(() => {
    return () => {
      geometry.dispose();
      material.map?.dispose();
      material.dispose();
    };
  }, [geometry, material]);

  return (
    <instancedMesh
      ref={meshRef}
      args={[geometry, material, FOOSHA_TREE_CROWNS.length]}
      frustumCulled={false}
    />
  );
}

type Spot = { id: string; x: number; z: number; yaw: number };
const spots: Spot[] = [homePort, ...ports];
const cream = "#fff1cc", wood = "#985335", tile = "#dc4735", gold = "#ffbd42";
const roofs = [tile, "#319591", gold, "#295990"];
type Shape = "stream" | "block" | "cone" | "drum" | "round" | "hill" | "terrain" | "surf" | "neon";
type Part = { matrix: THREE.Matrix4; color: THREE.Color };

// One draw call per primitive family, including trees and buildings.
class Village {
  batches = new Map<Shape, Part[]>();
  constructor(readonly detailed: boolean, readonly scale=1) {}
  put(shape: Shape, color: string, x: number, y: number, z: number,
      w: number, h: number, d: number, yaw = 0, tilt = 0) {
    const matrix = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(0,yaw,tilt,"YXZ"));
    if (shape==="surf") matrix.makeRotationX(-Math.PI/2);
    matrix.scale(new THREE.Vector3(w,h,d)).setPosition(x,y,z);
    if (!this.batches.has(shape)) this.batches.set(shape,[]);
    this.batches.get(shape)!.push({matrix,color:new THREE.Color(color)});
  }
  beach(r: number) {

    this.put("terrain","#ffffff",0,0,0,r,1,r);
  }
  // Clustered, asymmetric outcrops break the circular shoreline silhouette.
  outcrop(x:number,z:number,height:number) {
    const rock = ["#966e55","#ae8a68","#665963"];
    const count = this.detailed ? 7 : 3;
    for(let i=0;i<count;i++) {
      const a=i*2.4, r=i===0?0:3+i*.46;
      const px=x+r*Math.sin(a), pz=z+r*Math.cos(a);
      const h=height*(i===0?1:.24+.32*Math.cos(a)**2);
      this.put("round",rock[i%3],px,.6,pz,4.6,h,4.3,a,.13*Math.sin(a));
      if(h>3.5) this.put("round","#6aab49",px,h*.77,pz,3.4,h*.32,3.3,a);
    }
  }
  palm(x:number,z:number,size:number) {
    const lean=.19*Math.sin(x);
    this.put("drum","#995632",x,2+size*3,z,.35*size,size*7,.35*size,0,lean);
    const crown=x-Math.sin(lean)*size*3.5;
    for(let i=0;i<8;i++) {
      const a=i*Math.PI/4, r=size*1.8, h=2+size*(6.45+(i%2)*.56);
      this.put("round",i%2?"#a2cb34":"#31864c",crown+r*Math.cos(a),h,z-r*Math.sin(a),
        size*2.55,size*.39,size*.78,a,i%2?.19:-.26);
    }
  }
  house(x:number, y:number, z:number, s:number, roof:string) {
    s*=Math.min(1,1.7/this.scale);
    const stucco = ["#fff0c7","#f9bc7b","#f4d8bd","#fef6e5"][Math.abs(Math.round(3*x+z))%4];
    this.put("block",stucco,x,y+1.65*s,z,4*s,3.3*s,3.6*s);
    this.put("cone",roof,x,y+4.3*s,z,3.65*s,2.5*s,3.5*s,Math.PI/4);
    if (!this.detailed) return;
    this.put("block","#803d29",x,y+3.16*s,z,4.7*s,.32*s,4.2*s);
    this.put("block","#bc8157",x,y+.24*s,z,4.1*s,.45*s,3.78*s);
    this.put("block",wood,x,y+s,z+1.82*s,s,2*s,.2);
    for (const side of [-1,1]) this.put("block","#255171",x+side*1.26*s,y+1.9*s,z+1.83*s,.76*s,s,.2);
    this.put("block",wood,x+s,y+4.2*s,z-.6*s,.6*s,2.2*s,.65*s);
  }
  tree(x:number,y:number,z:number,s:number) {
    s*=Math.min(1,1.92/this.scale);
    this.put("drum",wood,x,y+1.5*s,z,.35*s,3*s,.35*s);
    this.put("round",x>0?"#389153":"#4ca536",x,y+4*s,z,1.9*s,2.7*s,1.9*s);
    if (this.detailed) this.put("round","#95cd49",x+.1,y+5.5*s,z,1.4*s,1.6*s,1.4*s);
  }
}

function foosha(v:Village) {
  v.beach(22);
  v.outcrop(16,-11,11);
  v.outcrop(-19,1,5);
  if(v.detailed){
    v.palm(-11,13,1.04);
    v.palm(13,11,1.22);
    v.palm(16,8,.9);
    // Rope posts and mooring barrels at the pier.
    for(const z of [22,32,48]){
      v.put("drum",wood,5,3,z,.74,1.5,.74);
      v.put("drum","#594141",5,3.25,z,.77,.18,.77);
    }
  }
  v.put("hill","#408e47",3,1,-9,16,15,11);
  v.put("hill","#7eba40",-9,1,-5,10,7,10);
  for(let i=0;i<(v.detailed?34:12);i++){
    const a=i*2.4, r=Math.sqrt((i*13%37)/37);
    const x=14*r*Math.sin(a),z=9*r*Math.cos(a);
    v.tree(x+3,1+15*Math.sqrt(1-r*r),z-9,.62+.3*Math.sin(i));
  }
  for(let i=0;i<6;i++) v.house(-14+5.3*i,2.3,6+3*Math.sin(i*1.7),.94,roofs[i%4]);
  // Makino's waterfront tavern, striped canopy and barrel sign.
  v.house(-3,2.3,14,1.52,tile);
  for(let i=-3;i<=3;i++) v.put("block",i%2?cream:tile,i-3,5.6,17.6,1,.35,2);
  v.put("drum",wood,1.3,4,17,1,2.8,1);
  v.put("drum",gold,1.3,4,17,1.04,.42,1.04);
  for(const x of [-12,12]){
    v.put("drum",cream,x,7,0,2.4,11,2.4);
    v.put("cone",tile,x,14,0,4,4,4,Math.PI/4);
  }
  pier(v);
}

function pier(v:Village){
  for(let i=0;i<4;i++){
    v.put("block",i%2?"#d79457":"#efb36d",8,1.7,25+i*1.65,2,.36,1.62);
    if(i%2===1) for(const x of [7,9]) v.put("drum",wood,x,.2,25+i*1.65,.18,4.5,.18);
  }
}

function waterSeven(v:Village) {
  v.beach(32);
  for(let i=0;i<3;i++){
    const r=30-i*7, y=3+6*i;
    v.put("drum","#fff9e4",0,y,0,r,6,r);
    v.put("drum","#5cd5e2",0,y+3,0,r+.1,.7,r+.1);
    const n=(v.detailed?36:20)-i*(v.detailed?8:4);
    for(let k=0;k<n;k++){
      const a=k/n*Math.PI*2;
      if(k%(n/4)!==0) v.house((r-3)*Math.sin(a),y+3,(r-3)*Math.cos(a),1.12,roofs[k%4]);
    }
    for(const side of [-1,1]){
      v.put("stream","#48cbef",0,y,side*r,4,7,1);
      v.put("round","#ceffff",0,y-3,side*(r+.2),3,1,1.2);
      // Short arcades give each terrace a readable base.
      if(v.detailed) for(let j=1;j<12;j++){
        const a=j*Math.PI/12;
        if(j!==6) v.put("block","#42789a",side*r*Math.cos(a),y+.22,r*Math.sin(a),
          1.52,2.25,.38,side*(Math.PI/2-a));
      }
      v.put("stream","#48cbef",side*r,y,0,1,7,4);
    }
  }
  // The central fountain spills over a raised stone cup.
  v.put("drum",cream,0,23,0,3,11,3);
  v.put("drum",cream,0,28,0,8,2,8);
  for(let i=0;i<8;i++){
    const a=i*Math.PI/4;
    const segments=v.detailed?18:8;
    for(let j=0;j<segments;j++){
      const t=(j+.5)/segments;
      const r=13*t, h=29+30*t-38*t*t;
      const rise=30-76*t;
      v.put("stream","#69e4fc",r*Math.sin(a),h,r*Math.cos(a),
        Math.hypot(13,rise)/segments+.28,1.08,1.08,a-Math.PI/2,Math.atan2(rise,13));
    }
  }
  for(const side of [-1,1]){
    v.put("block",wood,side*23,10,17,2,21,2);
    v.put("block",gold,side*26,20,17,17,1.6,1.6,0,.28*side);
    v.put("block",wood,side*33,18,17,.4,9,.4);
  }
}

function scaffold(v:Village,z:number,base:number) {
  for(const x of [-5,5]) for(const dz of [-2,2]) {
    v.put("block",wood,x,base+6,z+dz,.9,12,.9);
    v.put("block",wood,x,base+4,z+dz,.55,11,.55,0,x*.13);
  }
  v.put("block","#663325",0,base+9,z,13,1,7);
  v.put("block",wood,0,base+13,z,12,.75,.75);
  for(const x of [-3,3]) v.put("block",gold,x,base+12,z,.25,2,.25);
}

function marineford(v:Village) {
  // Low breakwaters and the twin rows of ramparts frame an open crescent.
  for(let i=0;i<=40;i++){
    const a=(i/40-.5)*Math.PI*1.7;
    const x=31*Math.sin(a),z=-31*Math.cos(a);
    const h=4+5*Math.max(0,Math.cos(a));
    v.put("block","#9facbb",x,h/2-1,z,4.7,h+2,10,-a);
    v.put("block","#fff4dd",x,h,z,4.8,1,10.2,-a);
    for(const d of [26,36])v.put("block","#bcccd6",d*Math.sin(a),h+.65,-d*Math.cos(a),5.1,1.4,.65,-a);
    if(i%4===0){
      v.put("drum","#6a7d91",x,h,z,2.2,2,2.2);
      v.put("block","#34415a",x,h+1,z+2,.8,.8,4);
    }
  }
  v.put("block","#cbd8de",0,2,-11,52,8,38);
  v.put("block","#fff5de",0,6,-11,52,.65,38);
  for(const side of [-1,1]){
    for(let i=0;i<3;i++){
      const x=side*(28+i), z=-19+12*i,h=[27,22,15][i];
      v.put("hill","#927e70",x,6,z,6,h,8,0,-side*.07);
      for(let j=0;j<8;j++){
        const a=j*Math.PI/4;
        v.put("round",j%2?"#ab9281":"#c7ae97",x+4*Math.sin(a),2,z+4*Math.cos(a),3,h*(.41+.36*Math.cos(a)**2),4,a,.13);
      }
      v.put("round","#ccb491",x,6,z+2,5,h*.97,7);
      v.put("drum",cream,x,6+h,z,1.55,4,1.55);
      v.put("cone","#9e3537",x,9+h,z,2.2,2,2.2);
      v.put("drum",wood,x,11+h,z,.11,6,.11);
      v.put("block",cream,x+1.7,13+h,z,3.5,1.4,.15);
    }
    for(let i=0;i<12;i++){
      const x=(9+i%4*4.3)*side,z=-2+Math.floor(i/4)*3.9;
      v.house(x,6,z,.86+.25*Math.cos(i)**2,i%2?"#476665":"#9e3537");
      if(v.detailed)v.tree(x+.8,6,z+1.8,.52);
    }
    v.put("drum","#a2b6c9",side*21,7,8,4,12,4);
    v.put("drum",cream,side*21,13,8,4.3,1,4.3);
    for(let k=0;k<12;k++)v.put("block","#eef3ee",side*21+3.7*Math.cos(k*.524),14,8+3.7*Math.sin(k*.524),.96,1.3,1);
  }
  v.put("block","#c4d2de",0,15,-14,39,22,20);
  for(let k=0;k<6;k++)v.put("block","#e5e7dd",0,10+k*2.6,-14,45-k*1.2,2.63,20.1);
  for(let i=0;i<4;i++){
    const w=32-6*i,y=27+i*4.1;
    v.put("block",i===0?"#ba4141":cream,0,y,-14,w,4.5,14);
    for(let j=-4;j<=4;j++)v.put("block","#253651",j*w/10,y,-6.9,w*.06,2.6,.4);
    v.put("cone","#1f334d",0,y+4,-14,(w+6)*.71,5,13,Math.PI/4);
    for(const s of [-1,1])v.put("block","#20364e",s*(w/2+1.6),y+2.9,-11,5,1,14,0,s*.38);
  }
  scaffold(v,5,6);
  for(let i=0;i<6;i++)v.put("block","#879fb8",0,6-i,8+i,10,1,1.1);
}

function egghead(v:Village) {
  v.beach(31);
  v.put("drum","#768fa8",0,3,0,30,4,30);
  v.put("hill","#fffdf6",0,4,0,19,28,19);
  // Follow the curvature of the shell with an irregular split.
  for(let i=0;i<38;i++){
    const h=i*.69, x=2.4*Math.sin(i*.48)+.7*Math.sin(i*.86);
    const z=19*Math.sqrt(Math.max(0,1-(h/28)**2-(x/19)**2));
    v.put("block","#314265",x,4+h,z,1.65,1.4,1.1,0,-.62*Math.cos(i*.48));
  }
  for(let i=0;i<7;i++){
    const a=(i-3)*.72, h=30+8*Math.cos(i*3),x=24*Math.sin(a),z=-24*Math.cos(a);
    v.put("drum","#dae7f2",x,h/2,z,2.4,h,2.4);
    v.put("round","#e95f91",x,h,z,4,7,4);
    v.put("drum","#4857be",x,h-2,z,6,2,6);
    v.put("neon","#77ffff",x,h-.7,z,6.1,.85,6.1);
  }
  v.put("neon","#72ecff",0,5,0,30.2,1,30.2);
}

function loguetown(v:Village) {
  v.beach(32);
  v.outcrop(26,-12,16);
  v.outcrop(-27,-14,11);
  if(v.detailed) for(const s of [-1,1]){
    v.palm(s*21,15,1.5);
    v.palm(s*23,10,1.02);
    for(let i=0;i<5;i++){
      v.put("block",i%2?cream:tile,s*18,6,16+i*.9,6,.4,.9,0,.09);
    }
    for(const x of [15.3,20.7])v.put("block",wood,s*x,4,18,.3,4,.3);
  }
  v.put("block","#d7af84",0,2.4,0,40,.4,39);
  for(let i=-3;i<=3;i++){
    v.house(6*i,2.5,-15,1.3,roofs[i+3&3]);
    for(const s of [-1,1]) {
      if(Math.abs(i)<3) v.house(21*s,2.5,6*i,1.28,roofs[i+4&3]);
    }
  }
  for(const s of [-1,1]){
    v.put("block",wood,s*15,2,29,4,1.3,21);
    for(let j=0;j<5;j++) v.put("drum",wood,s*15+2,1,20+j*4,.55,5,.55);
    v.tree(s*11,2.5,11,1.9);
    v.put("block",cream,s*13,11,-14,6,17,6);
    v.put("cone","#357984",s*13,23,-14,5,10,5,Math.PI/4);
  }
  v.put("block","#9a6551",0,5,1,18,5,11);
  scaffold(v,1,7.5);
  for(let i=0;i<8;i++) v.put("block","#d59864",0,3+i*.6,14-i,6,1,1.25);
}

function skypiea(v:Village) {
  v.put("surf","#ceffff",0,1,0,16,16,1);
  v.put("neon","#43b9eb",0,17,0,5,35,5);
  for(let i=0;i<12;i++){
    const a=i*Math.PI/6;
    v.put("round","#b6edff",8*Math.sin(a),2,8*Math.cos(a),3,3,3);
    v.put("hill",i%2?"#fffdfa":"#d9edff",21*Math.sin(a),34+2*Math.cos(a*3),18*Math.cos(a),11,7,10);
    if(i%3===0)v.tree(19*Math.sin(a),38,18*Math.cos(a),1.65);
  }
  v.put("hill",cream,0,35,0,24,6,22);
  v.put("drum",cream,0,41,0,10,4,10);
  for(let i=0;i<6;i++){
    const a=i*Math.PI/3;
    v.put("drum",gold,8*Math.sin(a),47,8*Math.cos(a),1,11,1);
  }
  v.put("cone",gold,0,56,0,15,9,15,Math.PI/4);
}

function coral(v:Village) {
  for(let i=0;i<20;i++){
    const a=i*Math.PI/10, x=27*Math.sin(a), z=27*Math.cos(a);
    const h=8+5*Math.cos(a*5);
    const color=["#ff656d","#eb8cc1","#ffad51","#9747ad"][i%4];
    v.put("round","#4d7393",x,0,z,5,3,5);
    v.put("drum",color,x,h/2,z,1.2,h,1.2);
    for(const side of [-1,1]){
      v.put("drum",color,x+side*1.5,h*.58,z,1,5,1,0,-side*.8);
      v.put("drum",color,x+side*3,h*.58+3,z,.86,3,.86);
    }
    v.put("round",cream,x,h,z,1.3,1.5,1.3);
  }

}

function wreck(v:Village) {

  for(let i=0;i<15;i++){
    const a=i*2.4, h=6+5*Math.sin(i);
    v.put("round","#566479",21*Math.sin(a),1,18*Math.cos(a),5,h,5,a,.22);
  }
  v.put("block","#68362a",0,2,0,24,7,9,.1,.27);
  for(let i=-5;i<=5;i++)
    v.put("block",wood,i*2,5+i*.55,4,1,7,1,.1,.19);
  v.put("block",wood,3,12,0,1,26,1,0,-.42);
  v.put("block",wood,6,18,0,16,.8,.8,0,.25);
  for(let i=0;i<7;i++) v.put("block",cream,i+6,15+i*.51,1,.91,6-(i%3),.3,0,-.35);
  // Crooked question mark over the solitary gull.
  for(let i=0;i<9;i++)v.put("round",gold,9+Math.sin(i*.55)*1.6,20-Math.cos(i*.55)*1.7,7,.67,.67,.67);
  v.put("round",gold,9,16.5,7,.7,.7,.7);
}

// Revolve a beach profile; use real, unscaled slopes to tint the steep banks.
function shoreline(radius:number) {
  const verts:number[]=[], indices:number[]=[];
  const profile=[[1,-2],[1,.5],[.96,1.3],[.91,1.6],[.88,2.33],[.81,2.35],[0,2.35]];
  const n=72;
  profile.forEach(([r,y],row)=>{
    for(let i=0;i<n;i++){
      const a=2*Math.PI*i/n;
      const s=r*(1+.033*Math.sin(a*5)+.018*Math.cos(a*9));
      verts.push(s*Math.cos(a),y,s*Math.sin(a));
      if(row){
        const u=row*n+i, v=row*n+(i+1)%n;
        indices.push(u-n,u,v,v,v-n,u-n);
      }
    }
  });
  const geo=new THREE.BufferGeometry();
  geo.setAttribute("position",new THREE.Float32BufferAttribute(verts,3));
  geo.setIndex(indices);
  geo.scale(radius,1,radius);
  geo.computeVertexNormals();
  const {position,normal}=geo.attributes;
  const tint=new THREE.Color(), sand=new THREE.Color("#ffda88");
  const grass=new THREE.Color("#82c949"),rock=new THREE.Color("#967e65");
  const colors=[];
  for(let i=0;i<position.count;i++){
    const y=position.getY(i), slope=1-Math.abs(normal.getY(i));
    tint.copy(sand).lerp(grass,THREE.MathUtils.smoothstep(y,1.6,2.35))
      .lerp(rock,THREE.MathUtils.smoothstep(slope,.12,.78));
    colors.push(tint.r,tint.g,tint.b);
  }
  geo.setAttribute("color",new THREE.Float32BufferAttribute(colors,3));
  geo.scale(1/radius,1,1/radius);
  return geo;
}

function Batch({shape,parts,still,detailed}:{shape:Shape;parts:Part[];still:boolean;detailed:boolean}) {
  const terrain=useMemo(()=>shape==="terrain"?shoreline(parts[0].matrix.elements[0]):null,[shape,parts]);
  const ref=useRef<THREE.InstancedMesh>(null);
  const flow=useRef({value:0});
  useFrame((_,dt)=>{if(shape==="stream"&&!still)flow.current.value+=Math.min(dt,.1)});
  useLayoutEffect(()=>{
    const mesh=ref.current!;
    parts.forEach(({matrix,color},i)=>{mesh.setMatrixAt(i,matrix);mesh.setColorAt(i,color)});
    mesh.instanceMatrix.needsUpdate=true;
    if(mesh.instanceColor) mesh.instanceColor.needsUpdate=true;
    mesh.computeBoundingSphere();
    return ()=>terrain?.dispose();
  },[parts,terrain]);
  return <instancedMesh ref={ref} args={[undefined,undefined,parts.length]}>
    {terrain?<primitive object={terrain} attach="geometry"/>:shape==="block"||shape==="stream"?<boxGeometry/>:shape==="cone"?<coneGeometry args={[1,1,4]}/>:
      shape==="drum"||shape==="neon"?<cylinderGeometry args={[1,1,1,detailed?18:10]}/>:
      shape==="surf"?<ringGeometry args={[.89,1,40]} />:
      <icosahedronGeometry args={[1,shape==="hill"?(detailed?2:1):0]}/>}
    {shape==="stream" ? <meshBasicMaterial onBeforeCompile={shader=>{
      shader.uniforms.uFlow=flow.current;
      shader.vertexShader="varying vec3 vStream;\n"+shader.vertexShader.replace("#include <begin_vertex>",
        "#include <begin_vertex>\n vStream=(instanceMatrix * vec4(position,1.)).xyz;");
      shader.fragmentShader="uniform float uFlow; varying vec3 vStream;\n"+shader.fragmentShader.replace(
        "#include <color_fragment>", `#include <color_fragment>
          float lane=sin(5.*vStream.x+3.*vStream.z+.3*vStream.y);
          float ripple=lane*.58+.42*sin(.83*vStream.y+uFlow*5.+lane);
          diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.72,1.,1.),smoothstep(.42,.93,ripple)*.68);`);
    }}/> : <meshStandardMaterial vertexColors={!!terrain} emissive={shape==="neon"?"#53dffa":"#000000"} flatShading roughness={.92} side={shape==="surf"?THREE.DoubleSide:THREE.FrontSide}/>}
  </instancedMesh>;
}

function Windmill({x,still}:{x:number;still:boolean}) {
  const rotor=useRef<THREE.Group>(null);
  useFrame((_,dt)=>{if(rotor.current && !still) rotor.current.rotation.z+=dt*.48});
  return <group position={[x,11,2.8]} ref={rotor}>
    {[0,1,2,3].map(i=><group key={i} rotation-z={i*Math.PI/2}>
      <mesh position={[0,3,0]}><boxGeometry args={[.3,6,.35]}/><meshBasicMaterial color={wood}/></mesh>
      <mesh position={[.65,4,.2]}><boxGeometry args={[1.2,4,.1]}/><meshBasicMaterial color={cream}/></mesh>
    </group>)}
  </group>;
}

function NewsCooFlock({still,count=2,parentScale=1,baseHeight=42,radius=58}:{
  still:boolean; count?:number; parentScale?:number; baseHeight?:number; radius?:number;
}) {
  const {scene}=useGLTF("/models/ports/coo.glb","/draco/");
  const birdsRef=useRef<Array<THREE.Group | null>>([]);
  const time=useRef(0);
  const flapUniforms=useMemo(()=>Array.from({length:count},(_,i)=>({
    uFlapTime:{value:i*1.9},
  })),[count]);
  const birdModels=useMemo(()=>Array.from({length:count},(_,i)=>{
    const copy=scene.clone();
    const uFlap=flapUniforms[i].uFlapTime;
    copy.traverse(child=>{
      if(!(child instanceof THREE.Mesh))return;
      const mats=Array.isArray(child.material)?child.material:[child.material];
      const cloned=mats.map(raw=>{
        const mat=raw.clone();
        if(child.name.includes("Primary")){
          // Real GPU wing-flapping deformation around shoulder joints (±0.65 in local coo coords)
          mat.onBeforeCompile=(shader:THREE.WebGLProgramParametersWithUniforms)=>{
            shader.uniforms.uFlapTime=uFlap;
            shader.vertexShader="uniform float uFlapTime;\n"+shader.vertexShader.replace(
              "#include <begin_vertex>",
              `#include <begin_vertex>
               float wingSpan = abs(transformed.x);
               float hinge = clamp((wingSpan - 0.58) / 5.9, 0.0, 1.0);
               if (hinge > 0.0) {
                 float flap = sin(uFlapTime) - 0.24 * sin(2.0 * uFlapTime);
                 float angle = flap * (0.62 * hinge + 0.16 * hinge * hinge);
                 float dx = wingSpan - 0.58;
                 float s = sin(angle);
                 float c = cos(angle);
                 float rx = 0.58 + dx * c;
                 float ry = transformed.y + dx * s;
                 transformed.x = (transformed.x >= 0.0 ? rx : -rx);
                 transformed.y = ry;
                 transformed.z += flap * hinge * 0.22;
               }`
            );
          };
          mat.needsUpdate=true;
        }
        return mat;
      });
      child.material=Array.isArray(child.material)?cloned:cloned[0];
    });
    return copy;
  }),[scene,count,flapUniforms]);
  React.useEffect(()=>()=>{
    birdModels.forEach(m=>m.traverse(obj=>{
      if(!(obj instanceof THREE.Mesh))return;
      const mats=Array.isArray(obj.material)?obj.material:[obj.material];
      mats.forEach(mat=>mat.dispose());
    }));
  },[birdModels]);
  // Realistic courier gull wingspan (~3.6m world scale vs 45m lighthouse!)
  const worldScale=0.28/Math.max(0.5,parentScale);
  useFrame((_,dt)=>{
    if(still)return;
    const step=Math.min(0.08,dt);
    const t=(time.current+=step);
    for(let i=0;i<count;i++){
      const g=birdsRef.current[i];
      if(!g)continue;
      const speed=0.22+i*0.045;
      const a=t*speed+i*2.35;
      const r=(radius+i*14)/parentScale;
      const flapPhase=t*(6.2+i*0.7)+i*1.9;
      flapUniforms[i].uFlapTime.value=flapPhase;
      const flapLift=-Math.sin(flapPhase)*0.55;
      g.position.set(
        r*Math.sin(a),
        (baseHeight+i*7+Math.sin(a*2.4)*3.5+flapLift)/parentScale,
        (r*0.78)*Math.cos(a)
      );
      g.rotation.set(0.06*Math.cos(flapPhase),a+Math.PI/2,-0.14*Math.sin(a));
    }
  });
  return <>{birdModels.map((m,i)=>(
    <group key={i} ref={el=>{birdsRef.current[i]=el;}} scale={worldScale}>
      <primitive object={m} dispose={null}/>
    </group>
  ))}</>;
}

function scenery(v:Village,id:string){
  if(id==="home"){
    // Hero Foosha Island now uses FooshaIsland.glb (foosha_island.glb) with its own
    // village, north coast, lighthouse, cove jetty, foliage, and 10 animated windmills.
    return;
  }
  if(id==="water-7"){
    // Water 7 now uses the standalone Water7Cinematic GLB model (water7_cinematic.glb),
    // which includes its own seawall, buttresses, docks, canals, upper town, fountain,
    // Galley-La shipyards, Franky Family outskirts, shoals, and orchards.
    return;
  }
  if(id==="egghead"){
    v.beach(31);
    // Radiating sky rails and signal towers frame Punk Records.
    for(let i=0;i<7;i++){
      const a=(i-3)*.31;
      const x=23*Math.sin(a),z=-21*Math.cos(a);
      const h=12+4*Math.cos(i*4);
      v.put("drum","#3d5979",x,h*.5,z,.85,h,.85);
      v.put("drum","#f8f5db",x,h*.66,z,1.28,h*.48,1.28);
      v.put("neon","#45edff",x,h-.7,z,1.6,1,1.6);
      v.put("hill","#e5286c",x,h+1.8,z,1.8,3,1.8);
    }
    for(let i=0;i<64;i++){
      const a=i*Math.PI/32;
      v.put("neon","#3588dc",16*Math.cos(a),23.4,16*Math.sin(a),.4,.45,1.8,-a);
    }
    for(let i=0;i<54;i++){
      const a=i*2.4, r=22+i%6;
      v.tree(Math.cos(a)*r,2.2,Math.sin(a)*r,.46+i%4*.093);
    }
  }
  if(id==="loguetown"){
    v.beach(31);
    for(let j=0;j<3;j++){
      const x=j*12-11,h=[14,21,11][j];
      v.put("hill","#648850",x,.1,-21,10,h,9);
      for(let i=0;i<45;i++){
        const r=Math.sqrt(i/45),a=i*2.4;
        v.tree(x+9*r*Math.cos(a),h*Math.sqrt(1-r*r)-.6,-21+8*r*Math.sin(a),.8);
      }
    }
    v.put("block","#cd9760",0,1,25,10,6,6);
    const plaza=new Village(true);
    scaffold(plaza,0,0);
    const fit=new THREE.Matrix4().makeScale(.46,.46,.46).setPosition(0,4,25);
    for(const [shape,parts] of Array.from(plaza.batches.entries())){
      for(const part of parts)part.matrix.premultiply(fit);
      v.batches.set(shape,[...(v.batches.get(shape)??[]),...parts]);
    }
    for(const s of [-1,1]){
      v.put("block",wood,s*14,2,30,2,1.1,7);
      for(let j=0;j<3;j++)v.put("drum",wood,s*14+1,1,27+j*3,.22,5,.22);
    }
  }
  if(id==="fishman-island")coral(v);
  if(id==="skypiea")skyArchipelago(v);
}

function skyArchipelago(v:Village){
  // Angel Beach sits on its own low cloud beside the forest of Upper Yard.
  for(const [cx,cy,cz,r] of [[-8,29,-5,43],[31,23,10,22]]){
    v.put("hill","#eeeaff",cx,cy,cz,r,4,r*.85);
    for(let j=0;j<65;j++){
      const a=j*2.4,d=r*Math.sqrt(j/65),s=3+3*Math.cos(j)**2;
      v.put("hill",j%3?"#fffbf1":"#ddeaff",cx+d*Math.cos(a),cy-2+2*Math.sin(a),cz+d*.86*Math.sin(a),s*1.38,s,s*1.1);
    }
  }
  // Palm crowns break the white-on-white edge of Angel Beach.
  for(const x of [17,23,26]){
    const z=11+3*Math.cos(x);
    v.put("drum","#c59260",x,33,z,.33,7,.33);
    for(let j=0;j<7;j++){
      const a=j*Math.PI*2/7;
      v.put("hill",j%2?"#99ce58":"#358858",x+1.5*Math.cos(a),36.4,z-1.5*Math.sin(a),2.3,.38,.69,a,-.18);
    }
  }
  for(let i=0;i<3;i++){
    for(let j=0;j<=48;j++){
      const angle=i*Math.PI*2/3+j*.15;
      const x=-7+2.25*Math.sin(angle)+j*.1, z=-4+2.25*Math.cos(angle);
      v.put("hill",["#33814d","#76ad47","#a6c640"][i],x,32+.92*j,z,1.62-j*.018,1.8,1.62-j*.018,angle,-.25*Math.cos(angle));
      if(j%13===i+4)v.put("hill","#78ae47",x+3*Math.sin(angle),33+.92*j,z+3*Math.cos(angle),4,.57,1.63,angle-Math.PI/2,.44);
    }
  }
  // Pale stone stair pyramid rises above the dark jungle on the far ridge.
  for(let i=0;i<7;i++){
    const w=20-i*2.3;
    v.put("block",i%2?"#c89541":"#ffe6a4",-23,35+2*i,-10,w,2.4,w);
    v.put("block","#846036",-23,35.8+2*i,-10,w+.5,.28,w+.5);
  }
  v.put("block","#543842",-23,49,-7,3,5,3);
  v.put("cone",gold,-23,53,-9,6,4,6,Math.PI/4);
  for(let i=0;i<9;i++)v.put("hill",cream,5*Math.cos(i)-4,66,5*Math.sin(i)-4,4,2.4,4);
  v.put("drum",gold,-5,71,-4,1.8,4,1.8);
  v.put("drum",gold,-5,69,-4,2.5,1,2.5);
  for(let i=0;i<26;i++){
    const a=i*2.4,r=3+i%4;
    v.put("hill","#f2ffff",r*Math.cos(a),.8,r*Math.sin(a),3.1,1.3+i%3,3.1);
    for(let j=0;j<9;j++){
      const width=r*(.36+.006*(j-4)**2);
      v.put("hill",i%2?"#aff1ff":"#66ccf2",width*Math.cos(a+j*.22),2+j*3.1,width*Math.sin(a+j*.22),.94,3,.94,a,.18);
    }
  }
}

// Mesh copies share immutable geometry and textures from the loader cache.
// Keep the original painted lighting and tint it with the voyage's sun.
function PortModel({name,scale,position,turn=0,still=false}:{
  name:string; scale:number; position:[number,number,number]; turn?:number; still?:boolean;
}) {
  const {scene,animations}=useGLTF("/models/ports/"+name+".glb","/draco/");
  const flowTime=useRef(0);
  const foliageWind=useRef({value:0});
  const {model,mixer,animatedFlows,extraTex,fooshaLeafTex}=useMemo(()=>{
    const copy=scene.clone();
    const animatedFlows:Array<{mat:THREE.MeshStandardMaterial;tex:THREE.Texture;kind:"falls"|"foam"}>=[];
    const extraTex:THREE.Texture[]=[];
    let fooshaLeafTex: THREE.Texture | null = null;
    copy.traverse(child=>{
      if(!(child instanceof THREE.Mesh))return;
      // Only receive shadows on landmark meshes (never castShadow on 383K-tri islands -> huge FPS win!)
      child.receiveShadow = name === "foosha_island" || name === "water7_cinematic" || name === "marineford_upgraded";
      child.castShadow = false;
      const mats = Array.isArray(child.material) ? child.material : [child.material];
      const cloned = mats.map(raw => {
        const mat = raw.clone();
        if (mat.name && mat.name.includes("Aerial perspective")) {
          child.visible = false;
        }
        if (name === "foosha_island" && child.name === "Foosha_VolumetricCanopy") {
          // Hide the 102,400-tri smooth sphere blobs; replaced by 7,040-tri Ghibli leaf clusters
          child.visible = false;
        }
        if (name === "foosha_island" && mat.name && mat.name.includes("Plant_01-Alpha") && mat.map && !fooshaLeafTex) {
          fooshaLeafTex = mat.map;
        }
        if (mat.map) {
          mat.map.anisotropy = 4;
          if (mat.name && (mat.name.startsWith("W7_Stone") || mat.name.startsWith("W7_Roof") || mat.name.startsWith("W7_Wood") || mat.name.startsWith("W7_Falls") || mat.name.startsWith("W7_Foam"))) {
            mat.map.wrapS = THREE.RepeatWrapping;
            mat.map.wrapT = THREE.RepeatWrapping;
          }
        }
        if (mat.normalMap) {
          mat.normalMap.anisotropy = 4;
          mat.normalMap.wrapS = THREE.RepeatWrapping;
          mat.normalMap.wrapT = THREE.RepeatWrapping;
        }
        if (mat.isMeshStandardMaterial && name === "marineford_upgraded") {
          mat.envMapIntensity = 0.68;
          const mn = (mat.name || "").toLowerCase();
          if (mn.includes("leaves")) {
            mat.side = THREE.DoubleSide;
            mat.alphaTest = 0.35;
          }
          mat.needsUpdate = true;
          return mat;
        }
        if (mat.isMeshStandardMaterial && name === "foosha_island") {
          mat.envMapIntensity = 0.78;
          const mn = (mat.name || "").toLowerCase();
          const hasVcol = !!child.geometry.getAttribute("color");
          if (mn.includes("volumetricfoliage") || hasVcol) {
            mat.vertexColors = true;
            mat.roughness = 0.68;
            // Natural coastal olive-emerald tone grading (<60% saturation) + backlit leaf translucency
            // + height contact darkening + organic harbor-breeze wind sway
            mat.onBeforeCompile = (shader: THREE.WebGLProgramParametersWithUniforms) => {
              shader.uniforms.uWindTime = foliageWind.current;
              shader.uniforms.uSunDir = daylight.direction;
              shader.vertexShader =
                "uniform float uWindTime;\nvarying vec3 vLeafWorldPos;\n" +
                shader.vertexShader.replace(
                  "#include <begin_vertex>",
                  `#include <begin_vertex>
                   float hMask = clamp((transformed.y - 1.5) * 0.18, 0.0, 1.0);
                   float gust = sin(uWindTime * 1.45 + transformed.x * 0.22 + transformed.z * 0.18);
                   transformed.x += gust * 0.14 * hMask;
                   transformed.z += cos(uWindTime * 1.15 + transformed.x * 0.16) * 0.09 * hMask;
                   vLeafWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;`
                );
              shader.fragmentShader =
                "uniform vec3 uSunDir;\nvarying vec3 vLeafWorldPos;\n" +
                shader.fragmentShader
                  .replace(
                    "#include <color_fragment>",
                    `#include <color_fragment>
                     float lfLuma = dot(diffuseColor.rgb, vec3(0.2126, 0.7152, 0.0722));
                     // Pull candy green down into realistic sunlit coastal olive-emerald
                     diffuseColor.rgb = mix(vec3(lfLuma), diffuseColor.rgb, 0.72) * vec3(0.76, 0.80, 0.66);
                     // Subtle height-based contact darkening underneath trees
                     float baseAO = smoothstep(-2.5, 16.0, vLeafWorldPos.y);
                     diffuseColor.rgb *= mix(0.62, 1.04, baseAO);`
                  )
                  .replace(
                    "#include <dithering_fragment>",
                    `// Warm golden-green subsurface translucency when sun shines through leaves
                     vec3 vViewLeaf = normalize(cameraPosition - vLeafWorldPos);
                     float backLit = pow(max(dot(vViewLeaf, -normalize(uSunDir)), 0.0), 4.0);
                     gl_FragColor.rgb += vec3(0.22, 0.28, 0.07) * backLit * 0.55;
                     #include <dithering_fragment>`
                  );
            };
          } else if (mn.includes("-alpha") && !mn.includes("noalpha")) {
            mat.side = THREE.DoubleSide;
            mat.alphaTest = 0.5;
            mat.transparent = false;
            mat.roughness = 0.65;
          }
          mat.needsUpdate = true;
          return mat;
        }
        if (mat.isMeshStandardMaterial && name === "water7_cinematic") {
          mat.envMapIntensity = 0.68;
          const mn = mat.name || "";
          // Preserve vertex color attribute explicitly on trim ("2", "3", dark arches), stucco, and shoals
          const hasVcolAttr = !!child.geometry.getAttribute("color");
          if (hasVcolAttr && (mn.startsWith("W7_Trim") || mn.startsWith("W7_Stucco") || mn.startsWith("W7_Shore"))) {
            mat.vertexColors = true;
          } else {
            mat.vertexColors = false;
          }
          if (mn.startsWith("W7_Falls")) {
            mat.side = THREE.DoubleSide;
            mat.transparent = true;
            mat.opacity = 0.93;
            mat.depthWrite = false;
            mat.color.set("#9ce9ff");
            mat.emissive.set("#168ec4");
            mat.emissiveIntensity = 0.38;
            if (mat.map) {
              const flowTex = mat.map.clone();
              flowTex.wrapS = THREE.RepeatWrapping;
              flowTex.wrapT = THREE.RepeatWrapping;
              flowTex.anisotropy = 8;
              flowTex.needsUpdate = true;
              mat.map = flowTex;
              extraTex.push(flowTex);
              animatedFlows.push({mat, tex: flowTex, kind: "falls"});
            }
          } else if (mn.startsWith("W7_Foam")) {
            mat.side = THREE.DoubleSide;
            if (mat.map) {
              const foamTex = mat.map.clone();
              foamTex.wrapS = THREE.RepeatWrapping;
              foamTex.wrapT = THREE.RepeatWrapping;
              foamTex.anisotropy = 8;
              foamTex.needsUpdate = true;
              mat.map = foamTex;
              extraTex.push(foamTex);
              animatedFlows.push({mat, tex: foamTex, kind: "foam"});
            }
          } else if (mn.includes("-Alpha")) {
            mat.side = THREE.DoubleSide;
            mat.alphaTest = 0.42;
            mat.transparent = false;
          }
          mat.needsUpdate = true;
          return mat;
        }
        if(!mat.isMeshBasicMaterial)return mat;
        const colorGrade=name==="future"?1.32:name==="shandora"?1.2:1;
        mat.toneMapped=false;
        mat.onBeforeCompile=(shader:THREE.WebGLProgramParametersWithUniforms)=>{
          shader.uniforms.uEvening=daylight.sunset;
          shader.uniforms.uGrade={value:colorGrade};
          shader.fragmentShader="uniform float uGrade;uniform float uEvening;\n"+shader.fragmentShader.replace(
            "#include <color_fragment>", `#include <color_fragment>
          float ink=dot(diffuseColor.rgb,vec3(.2126,.7152,.0722));
          diffuseColor.rgb=max(vec3(0.),mix(vec3(ink),diffuseColor.rgb,uGrade)*uGrade-(uGrade-1.)*.14);
          diffuseColor.rgb *= mix(vec3(1.06,1.07,1.08),vec3(1.17,.87,.77),uEvening);`);
        };
        return mat;
      });
      child.material = Array.isArray(child.material) ? cloned : cloned[0];
    });
    let animMixer: THREE.AnimationMixer | null = null;
    if (animations && animations.length > 0) {
      animMixer = new THREE.AnimationMixer(copy);
      for (const clip of animations) {
        const action = animMixer.clipAction(clip);
        action.setLoop(THREE.LoopRepeat, Infinity);
        action.play();
      }
    }
    return {model: copy, mixer: animMixer, animatedFlows, extraTex, fooshaLeafTex};
  },[scene,animations,name]);
  useFrame((_,delta)=>{
    if(still)return;
    const dt=Math.min(delta,0.1);
    if(mixer) mixer.update(dt);
    if(name==="foosha_island") foliageWind.current.value+=dt;
    if(animatedFlows.length){
      const t=(flowTime.current+=dt);
      for(let i=0;i<animatedFlows.length;i++){
        const f=animatedFlows[i];
        if(f.kind==="falls"){
          // UV w = +Y (upwards); increasing offset.y scrolls water strictly downwards from fountain to sea
          f.tex.offset.y=(t*0.58)%1;
          f.tex.offset.x=Math.sin(t*0.85)*0.025;
          f.mat.emissiveIntensity=0.36+0.10*Math.sin(t*2.6);
        }else{
          f.tex.offset.x=Math.sin(t*0.72)*0.06;
          f.tex.offset.y=Math.cos(t*0.92)*0.06;
        }
      }
    }
  });
  React.useEffect(()=>{
    if(name==="foosha_island"){
      journeyManager.setFooshaReady(true,false);
    }
    return ()=>{
      if(mixer){mixer.stopAllAction();mixer.uncacheRoot(model);}
      extraTex.forEach(t=>t.dispose());
      model.traverse(m=>{
        if(!(m instanceof THREE.Mesh)) return;
        const mats = Array.isArray(m.material) ? m.material : [m.material];
        mats.forEach(mat => mat.dispose());
      });
    };
  },[model,mixer,extraTex,name]);
  return (
    <group scale={scale} position={position} rotation-y={turn}>
      <primitive object={model} dispose={null}/>
      {name==="foosha_island" && fooshaLeafTex && (
        <FooshaPaintedForest leafTexture={fooshaLeafTex} still={still}/>
      )}
    </group>
  );
}

class LocalFallback extends React.Component<{children:React.ReactNode;fallback:React.ReactNode;loadingFallback?:React.ReactNode;onError?:()=>void}> {
  state={failed:false};
  static getDerivedStateFromError(){return {failed:true}}
  componentDidCatch(error:Error){console.warn("Using the low-detail landmark",error.message);this.props.onError?.();}
  render(){
    return this.state.failed?this.props.fallback:
      <React.Suspense fallback={this.props.loadingFallback !== undefined ? this.props.loadingFallback : this.props.fallback}>{this.props.children}</React.Suspense>;
  }
}

function NewsCoo({still}:{still:boolean}) {
  const bird=useRef<THREE.Group>(null);
  const time=useRef(0);
  useFrame((_,dt)=>{
    if(!bird.current||still)return;
    const a=time.current+=Math.min(.1,dt)*.31;
    bird.current.position.set(18*Math.sin(a),13+2*Math.sin(a*3),19+10*Math.cos(a));
    bird.current.rotation.set(.08*Math.cos(3*a),a+Math.PI/2,-.22);
  });
  return <group ref={bird} position={[11,13,21]}>
    <PortModel name="coo" scale={.63} position={[0,0,0]}/>
  </group>;
}

// Backlit cloud puffs are drawn together in view space. They drift slowly
// across the foot of the ruins without obscuring the canopy or the bell.
function CloudShelf({still}:{still:boolean}){
  const ref=useRef<THREE.InstancedMesh>(null);
  const uniforms=useMemo(()=>({clockTime:{value:0},sunset:daylight.sunset}),[]);
  useFrame((_,dt)=>{if(!still)uniforms.clockTime.value+=Math.min(dt,.1)});
  useLayoutEffect(()=>{
    const mesh=ref.current!;
    const matrix=new THREE.Matrix4();
    for(let i=0;i<mesh.count;i++){
      const a=i*2.4, far=i<38, r=far?44:32;
      const w=11+10*Math.sin(1.73*i)**2;
      matrix.makeScale(w,w*.72,1).setPosition(r*Math.cos(a),far?19+3*Math.sin(7*a):26+4*Math.sin(3*a),r*.73*Math.sin(a));
      mesh.setMatrixAt(i,matrix);
    }
    mesh.instanceMatrix.needsUpdate=true;
    mesh.computeBoundingSphere();
  },[]);
  return <instancedMesh ref={ref} args={[undefined,undefined,74]}>
    <planeGeometry/>
    <shaderMaterial transparent depthWrite={false} uniforms={uniforms}
      vertexShader={`
        uniform float clockTime;
        varying vec2 p;
        void main(){
          vec4 center=modelViewMatrix*instanceMatrix[3];
          float seed=instanceMatrix[3].x;
          center.x+=2.*sin(clockTime*.23+seed);
          center.y+=.68*cos(clockTime*.31+seed);
          center.xy+=position.xy*vec2(instanceMatrix[0].x,instanceMatrix[1].y);
          gl_Position=projectionMatrix*center;
          p=uv*2.-1.;
        }`}
      fragmentShader={`
        uniform float sunset;
        varying vec2 p;
        void main(){
          float r=length(p)+.05*sin(9.*p.x+2.*sin(7.*p.y));
          float light=smoothstep(-.6,.92,p.y-.24*p.x+.21*r);
          vec3 blue=mix(vec3(.46,.66,.93),vec3(.52,.46,.65),sunset);
          vec3 rim=mix(vec3(1.2,1.3,1.5),vec3(1.8,1.32,.87),sunset);
          gl_FragColor=vec4(mix(blue,rim,light),.57*(1.-smoothstep(.36,1.,r)));
          #include <colorspace_fragment>
        }`}/>
  </instancedMesh>;
}

function PearlDome(){
  return <mesh position={[0,1,0]} scale={[29,26,29]}>
    <sphereGeometry args={[1,36,22,0,Math.PI*2,0,Math.PI*.55]}/>
    <shaderMaterial transparent depthWrite={false} vertexShader={`
      varying vec3 n,eye;
      void main(){
        vec4 v=modelViewMatrix*vec4(position,1.);
        eye=-v.xyz;
        n=normalMatrix*normal;
        gl_Position=projectionMatrix*v;
      }`}
      fragmentShader={`
        varying vec3 n,eye;
        void main(){
          vec3 normal=normalize(n);
          float rim=pow(1.-max(0.,dot(normal,normalize(eye))),2.6);
          float gleam=smoothstep(.95,.99,dot(normal,normalize(vec3(-.42,.62,.55))));
          vec3 hue=mix(vec3(.13,.88,1.),vec3(1.,.62,.94),.5+.5*sin(normal.y*11.));
          gl_FragColor=vec4(hue+gleam+rim,.09+.78*rim+.46*gleam);
          #include <colorspace_fragment>
        }`}/>
  </mesh>;
}

function HarborModels({id,still}:{id:string;still:boolean}){
  switch(id){
    case "home":return <PortModel name="foosha_island" scale={1.06} position={[0,.15,0]} turn={.20} still={still}/>;
    case "water-7":return <PortModel name="water7_cinematic" scale={.48} position={[0,0,0]} turn={0} still={still}/>;
    case "marineford":return <PortModel name="marineford_upgraded" scale={.19} position={[0,.25,0]} turn={0} still={still}/>;
    case "egghead":return <PortModel name="future" scale={.36} position={[0,.5,0]} still={still}/>;
    case "loguetown":return <PortModel name="logue" scale={.47} position={[-6,1.05,-5]} still={still}/>;
    case "skypiea":return <>
      <PortModel name="shandora" scale={.29} position={[-7,34,-5]} still={still}/>
      <PortModel name="angel" scale={.8} position={[30,30.4,10]} still={still}/>
    </>;
    case "fishman-island":return <PortModel name="coral" scale={.171} position={[0,-2.9,0]} still={still}/>;
    default:return null;
  }
}

function MarineSign() {
  const sign=useMemo(()=>{
    const canvas=document.createElement("canvas");
    canvas.width=512;canvas.height=176;
    const ctx=canvas.getContext("2d")!;
    ctx.font="bold 145px serif";ctx.textAlign="center";ctx.fillStyle="#14263f";
    ctx.fillText("\u6d77",98,137);ctx.fillText("\u8ecd",414,137);
    const texture=new THREE.CanvasTexture(canvas);
    texture.colorSpace=THREE.SRGBColorSpace;
    return texture;
  },[]);
  React.useEffect(()=>()=>sign.dispose(),[sign]);
  const logo=useTexture("/models/ports/marine.webp");
  logo.colorSpace=THREE.SRGBColorSpace;
  return <group position={[0,20,-3.8]}>
    <mesh><planeGeometry args={[31,11]}/><meshBasicMaterial map={sign} transparent depthWrite={false}/></mesh>
    <mesh position={[0,0,.1]}><planeGeometry args={[7,5]}/><meshBasicMaterial map={logo}/></mesh>
  </group>;
}

function Landmark({spot,close,still,painted=false}:{spot:Spot;close:boolean;still:boolean;painted?:boolean}) {
  const batches=useMemo(()=>{
    const v=new Village(close,geography[spot.id].scale);
    if(painted)scenery(v,spot.id);
    else if(spot.id==="home") foosha(v);
    else if(spot.id==="water-7") waterSeven(v);
    else if(spot.id==="marineford") marineford(v);
    else if(spot.id==="egghead") egghead(v);
    else if(spot.id==="loguetown") loguetown(v);
    else if(spot.id==="skypiea") skypiea(v);
    else if(spot.id==="fishman-island") coral(v);
    else if(spot.id==="lost-navigation") wreck(v);
    return Array.from(v.batches);
  },[spot,close,painted]);
  return <group position={[spot.x,-3,spot.z]} rotation-y={spot.yaw} scale={geography[spot.id].scale}>
    {painted && <HarborModels id={spot.id} still={still}/>}
    {painted && spot.id==="skypiea" && <CloudShelf still={still}/>}
    {painted && spot.id==="fishman-island" && <PearlDome/>}
    {!painted && spot.id==="marineford" && <LocalFallback fallback={null}><MarineSign/></LocalFallback>}
    {batches.length>0 && batches.map(([shape,parts])=><Batch key={shape} shape={shape} parts={parts} still={still} detailed={close}/>)}
    {close && spot.id==="water-7" &&
      <LocalFallback fallback={null}><NewsCooFlock count={3} still={still} parentScale={geography[spot.id].scale} baseHeight={118} radius={165}/></LocalFallback>}
    {close && spot.id==="marineford" &&
      <LocalFallback fallback={null}><NewsCooFlock count={2} still={still} parentScale={geography[spot.id].scale} baseHeight={135} radius={210}/></LocalFallback>}
    {close && spot.id==="loguetown" &&
      <LocalFallback fallback={null}><NewsCooFlock count={2} still={still} parentScale={geography[spot.id].scale} baseHeight={68} radius={95}/></LocalFallback>}
    {spot.id==="home" && <>
      {!painted && <Windmill x={-12} still={still}/>}
      {painted?<LocalFallback fallback={null}><NewsCooFlock count={3} still={still} parentScale={geography[spot.id].scale} baseHeight={58} radius={140}/></LocalFallback>:<Windmill x={12} still={still}/>}
    </>}
  </group>;
}

// A rapid Burst can cross the detail threshold in one frame. Warm just
// the next stop during the preceding encounter, without mounting its meshes.
const onward:Record<string,string[]> = {
  home:["water7_cinematic"], "lost-navigation":["water7_cinematic"], "water-7":["marineford_upgraded"],
  marineford:["future"], egghead:["logue"], loguetown:["shandora","angel"], skypiea:["coral"]
};

const PAINTED_IDS = new Set(["home","water-7","marineford","egghead","loguetown","skypiea","fishman-island"]);

function Nearby({spot,phase,quality,still}:{
  spot:Spot;phase:MutableRefObject<PhaseInfo>;quality:QualityBudget;still:boolean;
}) {
  const [lod,setLod]=useState(0);
  React.useEffect(()=>{
    if(lod<1)return;
    const connection=(navigator as Navigator & {connection?:{saveData?:boolean}}).connection;
    if(connection?.saveData)return;
    if(spot.id==="water-7")useTexture.preload("/models/ports/marine.webp");
    for(const file of onward[spot.id]??[]){
      useGLTF.preload("/models/ports/"+file+".glb","/draco/");
    }
  },[lod,spot]);
  useFrame(({camera})=>{
    const d=Math.hypot(camera.position.x-spot.x,camera.position.z-spot.z);
    const active=isPhaseAtLeast(phase.current.phase,WorldPhase.BREAKTHROUGH);
    const radius=geography[spot.id].radius;
    const detail=radius*3+(quality.tier==="low"?410:575);
    const next=!active||d>1210+radius*2?0:d<detail?2:1;
    if(next!==lod)setLod(next);
  });
  if(spot.id==="home"){
    // Always keep the hero island mounted once Tier 2 starts (hidden while still in Space)
    // so foosha_island.glb finishes decoding before MAIN_MENU opens — never an empty reef ring.
    const errorFallback=<Landmark spot={spot} close={true} still={still}/>;
    return (
      <group visible={lod>0}>
        <LocalFallback
          fallback={errorFallback}
          loadingFallback={null}
          onError={()=>journeyManager.setFooshaReady(true,true)}
        >
          <Landmark spot={spot} close={lod===2 || lod===0} still={still} painted/>
        </LocalFallback>
      </group>
    );
  }
  if(!lod)return null;
  // Render the single authoritative model at both mid and close range so approaching
  // an island never swaps out an old procedural city for a second model.
  if(PAINTED_IDS.has(spot.id)){
    const errorFallback=<Landmark spot={spot} close={lod===2} still={still}/>;
    return <LocalFallback fallback={errorFallback} loadingFallback={null}><Landmark spot={spot} close={lod===2} still={still} painted/></LocalFallback>;
  }
  return <Landmark spot={spot} close={lod===2} still={still}/>;
}

const ALL_PORT_PRELOADS = [
  "water7_cinematic",
  "marineford_upgraded",
  "future",
  "logue",
  "shandora",
  "angel",
  "coral",
];

let backgroundPreloadStarted = false;

export function IslandSystem(props:Omit<React.ComponentProps<typeof Nearby>,"spot">) {
  // Staggered background preload only after hero Foosha Island is ready so distant GLBs
  // never compete with the hero scene during startup.
  React.useEffect(()=>{
    const startBg = () => {
      if(backgroundPreloadStarted)return;
      const connection=(navigator as Navigator & {connection?:{saveData?:boolean}}).connection;
      if(connection?.saveData)return;
      backgroundPreloadStarted=true;
      ALL_PORT_PRELOADS.forEach((file,i)=>{
        timers.push(setTimeout(()=>{
          try{
            useGLTF.preload("/models/ports/"+file+".glb","/draco/");
          }catch{}
        },2600+i*2400));
      });
      timers.push(setTimeout(()=>{
        try{useTexture.preload("/models/ports/marine.webp");}catch{}
      },4200));
    };
    const timers:ReturnType<typeof setTimeout>[]=[];
    let unsub:(()=>void)|undefined;
    if(journeyManager.fooshaReady){
      startBg();
    }else{
      unsub=journeyManager.subscribeReadiness(s=>{
        if(s.fooshaReady){
          startBg();
          unsub?.();
          unsub=undefined;
        }
      });
    }
    return ()=>{
      unsub?.();
      timers.forEach(clearTimeout);
    };
  },[]);
  return <>{spots.map(spot=><Nearby key={spot.id} spot={spot} {...props}/>)}</>;
}
