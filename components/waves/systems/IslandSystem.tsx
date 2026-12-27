"use client";

import React, { MutableRefObject, useLayoutEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { ports } from "./WorldTrajectory";
import { useFrame } from "@react-three/fiber";
import type { QualityBudget } from "./GraphicsQuality";
import { PhaseInfo, WorldPhase, isPhaseAtLeast } from "./WorldPhase";

type Spot = { id: string; x: number; z: number; yaw: number };
const spots: Spot[] = [{ id: "home", x: 51, z: -252, yaw: 0 },
  ...ports];
const cream = "#fff1cc", wood = "#985335", tile = "#dc4735", gold = "#ffbd42";
const roofs = [tile, "#319591", gold, "#295990"];
type Shape = "block" | "cone" | "drum" | "round" | "hill" | "terrain" | "surf" | "neon";
type Part = { matrix: THREE.Matrix4; color: THREE.Color };

// One draw call per primitive family, including trees and buildings.
class Village {
  batches = new Map<Shape, Part[]>();
  constructor(readonly detailed: boolean) {}
  put(shape: Shape, color: string, x: number, y: number, z: number,
      w: number, h: number, d: number, yaw = 0, tilt = 0) {
    const matrix = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(0,yaw,tilt,"YXZ"));
    if (shape==="surf") matrix.makeRotationX(-Math.PI/2);
    matrix.scale(new THREE.Vector3(w,h,d)).setPosition(x,y,z);
    if (!this.batches.has(shape)) this.batches.set(shape,[]);
    this.batches.get(shape)!.push({matrix,color:new THREE.Color(color)});
  }
  beach(r: number) {
    this.put("surf","#d6ffff",0,.5,0,r+2,r+2,1);
    this.put("terrain","#ffffff",0,0,0,r,1,r);
  }
  house(x:number, y:number, z:number, s:number, roof:string) {
    this.put("block",cream,x,y+1.65*s,z,4*s,3.3*s,3.6*s);
    this.put("cone",roof,x,y+4.3*s,z,3.65*s,2.5*s,3.5*s,Math.PI/4);
    if (!this.detailed) return;
    this.put("block",wood,x,y+s,z+1.82*s,s,2*s,.2);
    for (const side of [-1,1]) this.put("block","#255171",x+side*1.26*s,y+1.9*s,z+1.83*s,.76*s,s,.2);
    this.put("block",wood,x+s,y+4.2*s,z-.6*s,.6*s,2.2*s,.65*s);
  }
  tree(x:number,y:number,z:number,s:number) {
    this.put("drum",wood,x,y+1.5*s,z,.35*s,3*s,.35*s);
    this.put("round",x>0?"#389153":"#4ca536",x,y+4*s,z,1.9*s,2.7*s,1.9*s);
    if (this.detailed) this.put("round","#95cd49",x+.1,y+5.5*s,z,1.4*s,1.6*s,1.4*s);
  }
}

function foosha(v:Village) {
  v.beach(22);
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
  for(let i=0;i<20;i++){
    v.put("block",i%2?"#d79457":"#efb36d",6,2,19+i*1.75,4,.5,1.65);
    if(i%4===0) for(const x of [4,8]) v.put("drum",wood,x,.4,19+i*1.75,.36,6,.36);
  }
}

function waterSeven(v:Village) {
  v.beach(32);
  for(let i=0;i<3;i++){
    const r=30-i*7, y=3+6*i;
    v.put("drum","#fff9e4",0,y,0,r,6,r);
    v.put("drum","#5cd5e2",0,y+3,0,r+.1,.7,r+.1);
    const n=20-i*4;
    for(let k=0;k<n;k++){
      const a=k/n*Math.PI*2;
      if(k%(n/4)!==0) v.house((r-3)*Math.sin(a),y+3,(r-3)*Math.cos(a),1.12,roofs[k%4]);
    }
    for(const side of [-1,1]){
      v.put("block","#48cbef",0,y,side*r,4,7,1);
      v.put("block","#48cbef",side*r,y,0,1,7,4);
    }
  }
  // The central fountain spills over a raised stone cup.
  v.put("drum",cream,0,23,0,3,11,3);
  v.put("drum",cream,0,28,0,8,2,8);
  for(let i=0;i<8;i++){
    const a=i*Math.PI/4;
    for(let j=0;j<9;j++){
      const r=j*1.5;
      v.put("round","#72eaff",r*Math.sin(a),29+9*Math.sin(j*.5),r*Math.cos(a),1.2,2.7,1.2);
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
  // Two arms of a fortified harbour leave the centre open to the sea.
  for(let i=0;i<=24;i++){
    const a=(i/24-.5)*Math.PI*1.47;
    const x=Math.sin(a)*31,z=-Math.cos(a)*31;
    v.put("drum","#bafaff",x,0,z,8,1.4,8);
    v.put("block","#9baec3",x,4,z,6.6,14,12,-a);
    v.put("block",cream,x,11,z,6.8,1.5,12.4,-a);
    v.put("block","#718ca9",x,13,z,3,3,11,-a);
    if(i%4===0) {
      v.put("drum","#d9e4ef",x,7,z,7,19,7);
      v.put("cone","#244577",x,19,z,10,6,10,Math.PI/4);
    }
  }
  v.put("block","#b8cdda",0,5,-14,48,15,30);
  for(let i=0;i<3;i++){
    const w=42-10*i, y=16+9*i;
    v.put("block","#fff7e6",0,y,-13,w,9,16);
    for(let j=-2;j<=2;j++) v.put("block","#182e4d",j*w/6,y,-4.8,2,4,.5);
    v.put("cone","#19385d",0,y+7,-13,w*.89,9,19,Math.PI/4);
    for(const sign of [-1,1]) v.put("block","#234467",sign*w*.52,y+4,-5,8,1.6,12,0,sign*.38);
  }
  scaffold(v,4,5);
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
  v.put("surf","#97fff6",0,.5,0,31,31,1);
}

function wreck(v:Village) {
  v.put("surf","#deffff",0,.9,0,27,27,1);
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
  const n=40;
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

function Batch({shape,parts}:{shape:Shape;parts:Part[]}) {
  const terrain=useMemo(()=>shape==="terrain"?shoreline(parts[0].matrix.elements[0]):null,[shape,parts]);
  const ref=useRef<THREE.InstancedMesh>(null);
  useLayoutEffect(()=>{
    const mesh=ref.current!;
    parts.forEach(({matrix,color},i)=>{mesh.setMatrixAt(i,matrix);mesh.setColorAt(i,color)});
    mesh.instanceMatrix.needsUpdate=true;
    if(mesh.instanceColor) mesh.instanceColor.needsUpdate=true;
    mesh.computeBoundingSphere();
    return ()=>terrain?.dispose();
  },[parts,terrain]);
  return <instancedMesh ref={ref} args={[undefined,undefined,parts.length]}>
    {terrain?<primitive object={terrain} attach="geometry"/>:shape==="block"?<boxGeometry/>:shape==="cone"?<coneGeometry args={[1,1,4]}/>:
      shape==="drum"||shape==="neon"?<cylinderGeometry args={[1,1,1,20]}/>:
      shape==="surf"?<ringGeometry args={[.89,1,40]} />:
      <icosahedronGeometry args={[1,shape==="hill"?2:0]}/>}
    <meshStandardMaterial vertexColors={!!terrain} emissive={shape==="neon"?"#53dffa":"#000000"} flatShading roughness={.92} side={shape==="surf"?THREE.DoubleSide:THREE.FrontSide}/>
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

function Gulls({still,count}:{still:boolean;count:number}) {
  const flock=useRef<THREE.Group>(null);
  useFrame((_,dt)=>{if(flock.current&&!still) flock.current.rotation.y+=dt*.33});
  return <group ref={flock} position={[0,13,8]}>
    {Array.from({length:count},(_,i)=><group key={i} position={[9-i*4,i*1.5,7+i*3]}>
      {[-1,1].map(s=><mesh key={s} rotation-z={s*.42} position={[s*.62,0,0]}>
        <boxGeometry args={[1.45,.19,.44]}/><meshBasicMaterial color="white"/>
      </mesh>)}
    </group>)}
  </group>;
}

function Landmark({spot,close,still}:{spot:Spot;close:boolean;still:boolean}) {
  const batches=useMemo(()=>{
    const v=new Village(close);
    if(spot.id==="home") foosha(v);
    if(spot.id==="water-7") waterSeven(v);
    if(spot.id==="marineford") marineford(v);
    if(spot.id==="egghead") egghead(v);
    if(spot.id==="loguetown") loguetown(v);
    if(spot.id==="skypiea") skypiea(v);
    if(spot.id==="fishman-island") coral(v);
    if(spot.id==="lost-navigation") wreck(v);
    return Array.from(v.batches);
  },[spot,close]);
  return <group position={[spot.x,-3,spot.z]} rotation-y={spot.yaw}>
    {batches.map(([shape,parts])=><Batch key={shape} shape={shape} parts={parts}/>)}
    {spot.id==="lost-navigation" && <Gulls count={1} still/>}
    {spot.id==="home" && <>
      <Windmill x={-12} still={still}/><Windmill x={12} still={still}/>
      {close && <Gulls still={still} count={3}/>}
    </>}
  </group>;
}

function Nearby({spot,phase,quality,still}:{
  spot:Spot;phase:MutableRefObject<PhaseInfo>;quality:QualityBudget;still:boolean;
}) {
  const [lod,setLod]=useState(0);
  useFrame(({camera})=>{
    const d=Math.hypot(camera.position.x-spot.x,camera.position.z-spot.z);
    const active=isPhaseAtLeast(phase.current.phase,WorldPhase.BREAKTHROUGH);
    const next=!active||d>1050?0:d<(quality.tier==="low"?260:440)?2:1;
    if(next!==lod)setLod(next);
  });
  return lod?<Landmark spot={spot} close={lod===2} still={still}/>:null;
}

export function IslandSystem(props:Omit<React.ComponentProps<typeof Nearby>,"spot">) {
  return <>{spots.map(spot=><Nearby key={spot.id} spot={spot} {...props}/>)}</>;
}
