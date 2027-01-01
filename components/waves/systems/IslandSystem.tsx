"use client";

import React, { MutableRefObject, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useGLTF, useTexture } from "@react-three/drei";
import { daylight } from "./EnvironmentController";
import * as THREE from "three";
import { ports, homePort, geography } from "./WorldTrajectory";
import { useFrame, useThree } from "@react-three/fiber";
import { graphicsQuality, type QualityBudget } from "./GraphicsQuality";
import { PhaseInfo, WorldPhase, isPhaseAtLeast } from "./WorldPhase";
import { journeyManager } from "./JourneyManager";
import { getSharedGLTFLoader } from "@/lib/three/gltfLoader";

export const FOOSHA_GLB_PATH = "/models/ports/foosha_botanical.glb";
export const FOOSHA_LITE_GLB_PATH = "/models/ports/foosha_botanical-lite.glb";
export const EGGHEAD_GLB_PATH = "/models/ports/egghead_botanical.glb";

const LITE_AVAILABLE = new Set([
  "foosha_botanical",
  "egghead_botanical",
  "water7_cinematic",
  "marineford_upgraded",
  "logue",
]);

function resolvePortGlbName(baseName: string, tier?: string): string {
  return tier === "lite" && LITE_AVAILABLE.has(baseName) ? `${baseName}-lite` : baseName;
}

export function resolvePortUrl(baseName: string, assetTier?: string): string {
  return `/models/ports/${resolvePortGlbName(baseName, assetTier)}.glb`;
}

// Single shared cache of parsed & material-patched GLTF port assets so warmGltfOnGpu + PortModel
// NEVER double-parse, duplicate GPU textures, or trigger shader recompiles on mount.
type PortFlow = { mat: THREE.MeshStandardMaterial; tex: THREE.Texture; kind: "falls" | "foam" };
type PortGltfAsset = {
  scene: THREE.Object3D;
  animations: THREE.AnimationClip[];
  animatedFlows: PortFlow[];
  extraTex: THREE.Texture[];
  patched: boolean;
};
const portGltfCache = new Map<string, PortGltfAsset>();
const portGltfInflight = new Map<string, Promise<PortGltfAsset>>();
const warmedPortUrls = new Set<string>();

function patchPortAssetOnce(asset: PortGltfAsset, baseName: string): void {
  if (asset.patched) return;
  asset.patched = true;
  const isFooshaBot = baseName.startsWith("foosha_botanical");
  const isEggheadBot = baseName.startsWith("egghead_botanical");
  const isWater7 = baseName.startsWith("water7_cinematic");
  const isMarineford = baseName.startsWith("marineford_upgraded");
  const skipRe = isFooshaBot ? FOOSHA_SKIP_MESH_RE : isEggheadBot ? EGGHEAD_SKIP_MESH_RE : undefined;

  asset.scene.traverse((child) => {
    if (!(child instanceof THREE.Mesh)) return;
    if (skipRe && skipRe.test(child.name || "")) {
      child.visible = false;
      return;
    }
    const childName = child.name || "";
    const isFoliageOrClutter =
      /canopy|leaves|palm|grass|fern|plant|bush|flower|dais|butter|cornflower|cloud/i.test(childName);
    if (/wild grasses|fern banks|plant0[123]/i.test(childName)) {
      child.userData.skipMirror = true;
    }
    child.receiveShadow =
      !isFoliageOrClutter && (isFooshaBot || isEggheadBot || isWater7 || isMarineford);
    child.castShadow = false;

    const mats = Array.isArray(child.material) ? child.material : [child.material];
    for (const mat of mats) {
      const mn = (mat.name || "").toLowerCase();
      if (mat.name && mat.name.includes("Aerial perspective")) {
        child.visible = false;
      }
      if (
        isFooshaBot &&
        /jiaban03_sky|yrd_ykt_water|3v3_skybox|skybox_sun|fresh shoots|daisies|buttercups|cornflowers/i.test(
          mn
        )
      ) {
        child.visible = false;
      }
      if (isEggheadBot && /stg_22_bs_sunny_alpha/i.test(mn)) {
        child.visible = false;
      }
      if (mat.map) {
        mat.map.anisotropy = 4;
        if (
          mat.name &&
          (mat.name.startsWith("W7_Stone") ||
            mat.name.startsWith("W7_Roof") ||
            mat.name.startsWith("W7_Wood") ||
            mat.name.startsWith("W7_Falls") ||
            mat.name.startsWith("W7_Foam"))
        ) {
          mat.map.wrapS = THREE.RepeatWrapping;
          mat.map.wrapT = THREE.RepeatWrapping;
        }
      }
      if (mat.normalMap) {
        mat.normalMap.anisotropy = 4;
        mat.normalMap.wrapS = THREE.RepeatWrapping;
        mat.normalMap.wrapT = THREE.RepeatWrapping;
      }
      if (mat.isMeshStandardMaterial && isMarineford) {
        // Tone down over-bright limestone/plaza PBR response under strong afternoon sun
        mat.envMapIntensity = 0.24;
        if (mn.includes("leaves")) {
          mat.side = THREE.DoubleSide;
          mat.alphaTest = 0.35;
          mat.color.setRGB(0.84, 0.88, 0.80);
        } else if (/lime|ashlar|quay|court/i.test(mn)) {
          mat.roughness = Math.max(mat.roughness, 0.90);
          mat.color.setRGB(0.64, 0.61, 0.57);
        } else if (/marine|justice/i.test(mn)) {
          mat.roughness = Math.max(mat.roughness, 0.86);
          mat.color.setRGB(0.76, 0.74, 0.71);
        } else {
          mat.color.multiplyScalar(0.84);
        }
        mat.needsUpdate = true;
        continue;
      }
      if (mat.isMeshStandardMaterial && (isFooshaBot || isEggheadBot)) {
        mat.envMapIntensity = isEggheadBot ? 0.72 : 0.68;
        const isMask =
          mat.alphaTest > 0 ||
          mn.includes("alpha") ||
          mn.includes("leaves") ||
          mn.includes("grass") ||
          mn.includes("bracken") ||
          mn.includes("dais") ||
          mn.includes("butter") ||
          mn.includes("cornflower") ||
          mn.includes("canopy") ||
          mn.includes("palm");
        const isBlendGlass =
          mn.includes("ion glass") ||
          mn.includes("glassdome") ||
          mn.includes("tube") ||
          mn.includes("5_glass");
        if (isMask && !isBlendGlass && !mn.includes("noalpha")) {
          mat.side = THREE.DoubleSide;
          mat.alphaTest = 0.42;
          mat.transparent = false;
          mat.roughness = THREE.MathUtils.clamp(mat.roughness, 0.58, 0.88);
        } else if (isBlendGlass) {
          mat.transparent = true;
          mat.depthWrite = false;
          mat.side = THREE.DoubleSide;
        }
        mat.needsUpdate = true;
        continue;
      }
      if (mat.isMeshStandardMaterial && isWater7) {
        mat.envMapIntensity = 0.68;
        const mraw = mat.name || "";
        const hasVcolAttr = !!child.geometry.getAttribute("color");
        if (
          hasVcolAttr &&
          (mraw.startsWith("W7_Trim") || mraw.startsWith("W7_Stucco") || mraw.startsWith("W7_Shore"))
        ) {
          mat.vertexColors = true;
        } else {
          mat.vertexColors = false;
        }
        if (mraw.startsWith("W7_Falls")) {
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
            flowTex.anisotropy = 4;
            flowTex.needsUpdate = true;
            mat.map = flowTex;
            asset.extraTex.push(flowTex);
            asset.animatedFlows.push({ mat, tex: flowTex, kind: "falls" });
          }
        } else if (mraw.startsWith("W7_Foam")) {
          mat.side = THREE.DoubleSide;
          if (mat.map) {
            const foamTex = mat.map.clone();
            foamTex.wrapS = THREE.RepeatWrapping;
            foamTex.wrapT = THREE.RepeatWrapping;
            foamTex.anisotropy = 4;
            foamTex.needsUpdate = true;
            mat.map = foamTex;
            asset.extraTex.push(foamTex);
            asset.animatedFlows.push({ mat, tex: foamTex, kind: "foam" });
          }
        } else if (mraw.includes("-Alpha")) {
          mat.side = THREE.DoubleSide;
          mat.alphaTest = 0.42;
          mat.transparent = false;
        }
        mat.needsUpdate = true;
        continue;
      }
      if (mat.isMeshBasicMaterial) {
        const colorGrade = baseName === "shandora" ? 1.2 : 1;
        mat.toneMapped = false;
        mat.onBeforeCompile = (shader: THREE.WebGLProgramParametersWithUniforms) => {
          shader.uniforms.uEvening = daylight.sunset;
          shader.uniforms.uGrade = { value: colorGrade };
          shader.fragmentShader =
            "uniform float uGrade;uniform float uEvening;\n" +
            shader.fragmentShader.replace(
              "#include <color_fragment>",
              `#include <color_fragment>
          float ink=dot(diffuseColor.rgb,vec3(.2126,.7152,.0722));
          diffuseColor.rgb=max(vec3(0.),mix(vec3(ink),diffuseColor.rgb,uGrade)*uGrade-(uGrade-1.)*.14);
          diffuseColor.rgb *= mix(vec3(1.06,1.07,1.08),vec3(1.17,.87,.77),uEvening);`
            );
        };
      }
    }
  });
}

function baseNameFromUrl(url: string): string {
  const file = url.split("/").pop() || "";
  return file.replace(/\.glb$/i, "");
}

export function preloadPortGltf(url: string): void {
  void loadPortGltfOnce(url).catch(() => {
    // Handled by fallback timeout or component mount retry
  });
}

function loadPortGltfOnce(url: string): Promise<PortGltfAsset> {
  const hit = portGltfCache.get(url);
  if (hit) return Promise.resolve(hit);
  const pending = portGltfInflight.get(url);
  if (pending) return pending;

  const baseName = baseNameFromUrl(url);
  const p = getSharedGLTFLoader()
    .then(
      (loader) =>
        new Promise<PortGltfAsset>((resolve, reject) => {
          loader.load(
            url,
            (gltf) => {
              const asset: PortGltfAsset = {
                scene: gltf.scene,
                animations: gltf.animations || [],
                animatedFlows: [],
                extraTex: [],
                patched: false,
              };
              patchPortAssetOnce(asset, baseName);
              portGltfCache.set(url, asset);
              portGltfInflight.delete(url);
              resolve(asset);
            },
            undefined,
            (err) => {
              portGltfInflight.delete(url);
              reject(err);
            }
          );
        })
    )
    .catch((err) => {
      portGltfInflight.delete(url);
      throw err;
    });
  portGltfInflight.set(url, p);
  return p;
}

async function warmGltfOnGpu(
  url: string,
  gl: THREE.WebGLRenderer,
  scene: THREE.Scene,
  camera: THREE.Camera,
  label: string
): Promise<void> {
  if (warmedPortUrls.has(url)) return;
  warmedPortUrls.add(url);
  graphicsQuality.beginBusy(label);
  let attached = false;
  let objRef: THREE.Object3D | null = null;
  try {
    const gltf = await loadPortGltfOnce(url);
    objRef = gltf.scene;
    const initTex = (gl as unknown as { initTexture?: (t: THREE.Texture) => void }).initTexture;
    const seen = new Set<THREE.Texture>();
    gltf.scene.traverse((obj) => {
      if (!(obj instanceof THREE.Mesh) || !obj.visible) return;
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      for (const m of mats) {
        const rec = m as unknown as Record<string, unknown>;
        for (const k of ["map", "normalMap", "roughnessMap", "metalnessMap", "emissiveMap", "aoMap"]) {
          const tex = rec[k];
          if (tex instanceof THREE.Texture && !seen.has(tex)) {
            seen.add(tex);
            if (typeof initTex === "function") {
              try {
                initTex.call(gl, tex);
              } catch {
                // Older driver guard
              }
            }
          }
        }
      }
    });
    // Temporarily attach patched scene far off-screen inside the REAL scene so
    // compileAsync compiles EXACT shader variants (lights, fog, IBL, shadows, toneMapping).
    const prevParent = gltf.scene.parent;
    if (!prevParent) {
      gltf.scene.position.set(0, -50000, 0);
      gltf.scene.visible = true;
      scene.add(gltf.scene);
      attached = true;
    }
    const compileAsync = (
      gl as unknown as { compileAsync?: (s: THREE.Scene, c: THREE.Camera) => Promise<void> }
    ).compileAsync;
    if (typeof compileAsync === "function") {
      try {
        await compileAsync.call(gl, scene, camera);
      } catch {
        gl.compile(scene, camera);
      }
    } else {
      gl.compile(scene, camera);
    }
  } catch {
    // Allow fallback/on-demand load if warm fails
    warmedPortUrls.delete(url);
  } finally {
    if (attached && objRef) {
      scene.remove(objRef);
      objRef.position.set(0, 0, 0);
    }
    graphicsQuality.endBusy(label);
  }
}

function usePortGltf(url: string): PortGltfAsset | null {
  const [asset, setAsset] = useState<PortGltfAsset | null>(() => portGltfCache.get(url) ?? null);
  React.useEffect(() => {
    const hit = portGltfCache.get(url);
    if (hit) {
      setAsset(hit);
      return;
    }
    let cancelled = false;
    graphicsQuality.beginBusy(`load:${url.split("/").pop() || "port"}`);
    loadPortGltfOnce(url)
      .then((loaded) => {
        if (!cancelled) setAsset(loaded);
      })
      .catch((err) => {
        console.warn("Port GLB failed to load:", url, err);
      })
      .finally(() => {
        graphicsQuality.endBusy(`load:${url.split("/").pop() || "port"}`);
      });
    return () => {
      cancelled = true;
    };
  }, [url]);
  return asset;
}

const PAINTED_IDS = new Set(["home","water-7","marineford","egghead","loguetown","fishman-island"]);

// Exclude baked dome/sea/sky helper meshes from rendering AND Box3 land normalization.
// Also cull sub-pixel wildflower/blade-of-grass scatter on Foosha from afar (~44K tris × 2 passes!).
const FOOSHA_SKIP_MESH_RE = /(?:^|_)(?:sea|sky|clouds?)(?:_|$)|skybox|aerial|bent blades|daisies|buttercups|cornflowers/i;
const EGGHEAD_SKIP_MESH_RE = /sunny_stg_22|skybox|aerial/i;

function computeLandBounds(root: THREE.Object3D, skipRe?: RegExp): THREE.Box3 {
  root.updateMatrixWorld(true);
  const box = new THREE.Box3();
  const childBox = new THREE.Box3();
  root.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh) || !obj.visible) return;
    const nm = obj.name || "";
    if (skipRe && skipRe.test(nm)) return;
    if (/sea of clouds/i.test(nm)) return;
    obj.geometry.computeBoundingBox();
    if (!obj.geometry.boundingBox) return;
    childBox.copy(obj.geometry.boundingBox).applyMatrix4(obj.matrixWorld);
    box.union(childBox);
  });
  if (box.isEmpty()) {
    box.setFromObject(root);
  }
  return box;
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
    // Hero Foosha Island now uses Foosha_Botanical.glb (foosha_botanical.glb), normalized to 15× Sunny length.
    return;
  }
  if(id==="water-7"){
    // Water 7 uses water7_cinematic.glb, normalized to 70× Sunny length.
    return;
  }
  if(id==="egghead"){
    // Egghead Island now uses Egghead_Botanical.glb (egghead_botanical.glb), normalized to 140× Sunny length.
    return;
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

// Reuse the already material-patched scene directly from portGltfCache
// (zero mat.clone(), zero needsUpdate=true, zero shader recompile on mount!).
function PortModel({name,scale=1,targetWidth,position,turn=0,still=false}:{
  name:string; scale?:number; targetWidth?:number; position:[number,number,number]; turn?:number; still?:boolean;
}) {
  const url = "/models/ports/" + name + ".glb";
  const gltf = usePortGltf(url);
  const flowTime=useRef(0);
  const {model,mixer,animatedFlows,normScale,offsetX,offsetZ}=useMemo(()=>{
    if (!gltf) {
      return {
        model: null as THREE.Object3D | null,
        mixer: null as THREE.AnimationMixer | null,
        animatedFlows: [] as PortFlow[],
        normScale: scale,
        offsetX: 0,
        offsetZ: 0,
      };
    }
    patchPortAssetOnce(gltf, name);
    const copy = gltf.scene;
    const isFooshaBot = name.startsWith("foosha_botanical");
    const isEggheadBot = name.startsWith("egghead_botanical");
    const skipRe = isFooshaBot ? FOOSHA_SKIP_MESH_RE : isEggheadBot ? EGGHEAD_SKIP_MESH_RE : undefined;

    // Bounding-Box Normalization Pipeline: scale uniformly to targetWidth (× Sunny length) and center XZ
    let normScale = scale;
    let offsetX = 0;
    let offsetZ = 0;
    if (targetWidth && targetWidth > 0) {
      const box = computeLandBounds(copy, skipRe);
      const size = new THREE.Vector3();
      const center = new THREE.Vector3();
      box.getSize(size);
      box.getCenter(center);
      const maxDim = Math.max(size.x, size.z);
      if (maxDim > 0.001) {
        normScale = targetWidth / maxDim;
        offsetX = -center.x * normScale;
        offsetZ = -center.z * normScale;
      }
    }

    let animMixer: THREE.AnimationMixer | null = null;
    if (gltf.animations && gltf.animations.length > 0) {
      animMixer = new THREE.AnimationMixer(copy);
      for (const clip of gltf.animations) {
        const action = animMixer.clipAction(clip);
        action.setLoop(THREE.LoopRepeat, Infinity);
        action.play();
      }
    }
    return {
      model: copy,
      mixer: animMixer,
      animatedFlows: gltf.animatedFlows,
      normScale,
      offsetX,
      offsetZ,
    };
  },[gltf,name,scale,targetWidth]);
  useFrame((_,delta)=>{
    if(still)return;
    const dt=Math.min(delta,0.1);
    if(mixer) mixer.update(dt);
    if(animatedFlows.length){
      const t=(flowTime.current+=dt);
      for(let i=0;i<animatedFlows.length;i++){
        const f=animatedFlows[i];
        if(f.kind==="falls"){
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
    if(model && (name==="foosha_botanical" || name==="foosha_botanical-lite")){
      journeyManager.setFooshaReady(true,false);
    }
    return ()=>{
      // Keep shared materials/textures warm in portGltfCache; only stop animation mixer
      if(model && mixer){mixer.stopAllAction();mixer.uncacheRoot(model);}
    };
  },[model,mixer,name]);
  if (!model) return null;
  return (
    <group position={[position[0] + offsetX, position[1], position[2] + offsetZ]} rotation-y={turn} scale={normScale}>
      <primitive object={model} dispose={null}/>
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
    return ()=>{
      mesh.geometry.dispose();
      (mesh.material as THREE.Material).dispose();
    };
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
  const meshRef=useRef<THREE.Mesh>(null);
  React.useEffect(()=>()=>{
    const m=meshRef.current;
    if(!m)return;
    m.geometry.dispose();
    (m.material as THREE.Material).dispose();
  },[]);
  return <mesh ref={meshRef} position={[0,1,0]} scale={[29,26,29]}>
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

function HarborModels({id,still,tier}:{id:string;still:boolean;tier?:string}){
  const targetWidth = geography[id]?.targetWidth;
  switch(id){
    case "home":return <PortModel name={resolvePortGlbName("foosha_botanical", tier)} targetWidth={targetWidth} position={[0,0,0]} turn={.20} still={still}/>;
    case "water-7":return <PortModel name={resolvePortGlbName("water7_cinematic", tier)} targetWidth={targetWidth} position={[0,0,0]} turn={0} still={still}/>;
    case "marineford":return <PortModel name={resolvePortGlbName("marineford_upgraded", tier)} targetWidth={targetWidth} position={[0,0,0]} turn={0} still={still}/>;
    case "egghead":return <PortModel name={resolvePortGlbName("egghead_botanical", tier)} targetWidth={targetWidth} position={[0,0,0]} turn={0} still={still}/>;
    case "loguetown":return <PortModel name={resolvePortGlbName("logue", tier)} targetWidth={targetWidth} position={[0,0,0]} turn={0} still={still}/>;
    case "fishman-island":return <PortModel name="coral" scale={0.62} position={[0,-2.9,0]} still={still}/>;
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

function Landmark({spot,close,still,painted=false,tier,particles=true}:{spot:Spot;close:boolean;still:boolean;painted?:boolean;tier?:string;particles?:boolean}) {
  const batches=useMemo(()=>{
    const v=new Village(close,geography[spot.id].scale);
    if(painted)scenery(v,spot.id);
    else if(spot.id==="home") foosha(v);
    else if(spot.id==="water-7") waterSeven(v);
    else if(spot.id==="marineford") marineford(v);
    else if(spot.id==="egghead") egghead(v);
    else if(spot.id==="loguetown") loguetown(v);
    else if(spot.id==="fishman-island") coral(v);
    else if(spot.id==="lost-navigation") wreck(v);
    return Array.from(v.batches);
  },[spot,close,painted]);
  const g = geography[spot.id];
  return <group position={[spot.x,-3,spot.z]} rotation-y={spot.yaw} scale={painted ? 1 : g.scale} userData={{isIslandRoot:true}}>
    {painted && <HarborModels id={spot.id} still={still} tier={tier}/>}
    {painted && spot.id==="fishman-island" && <PearlDome/>}
    {!painted && spot.id==="marineford" && <LocalFallback fallback={null}><MarineSign/></LocalFallback>}
    {!painted && batches.length>0 && batches.map(([shape,parts])=><Batch key={shape} shape={shape} parts={parts} still={still} detailed={close}/>)}
    {particles && close && spot.id==="water-7" &&
      <LocalFallback fallback={null}><NewsCooFlock count={3} still={still} parentScale={1} baseHeight={g.height*0.88} radius={g.radius*0.82}/></LocalFallback>}
    {particles && close && spot.id==="marineford" &&
      <LocalFallback fallback={null}><NewsCooFlock count={2} still={still} parentScale={1} baseHeight={g.height*0.92} radius={g.radius*0.85}/></LocalFallback>}
    {particles && close && spot.id==="loguetown" &&
      <LocalFallback fallback={null}><NewsCooFlock count={2} still={still} parentScale={1} baseHeight={g.height*1.15} radius={g.radius*0.78}/></LocalFallback>}
    {spot.id==="home" && <>
      {!painted && <Windmill x={-12} still={still}/>}
      {painted?(particles?<LocalFallback fallback={null}><NewsCooFlock count={3} still={still} parentScale={1} baseHeight={g.height*0.95} radius={g.radius*0.82}/></LocalFallback>:null):<Windmill x={12} still={still}/>}
    </>}
  </group>;
}

// Serial port preload order (first port Water 7 warms behind the loading screen;
// remaining surface ports stream strictly ONE AT A TIME during idle time).
// Skypiea's sky island is NOT mounted on the blue sea; it opens via Knock Up Stream.
const SERIAL_PORT_QUEUE = [
  "marineford_upgraded",
  "egghead_botanical",
  "logue",
  "coral",
];

function Nearby({spot,phase,quality,still,assetTier}:{
  spot:Spot;phase:MutableRefObject<PhaseInfo>;quality:QualityBudget;still:boolean;assetTier:string;
}) {
  const [lod,setLod]=useState(0);

  useFrame(({camera})=>{
    // Never load intermediate ports on a Log Pose jump or behind the White Sea.
    const sky=journeyManager.skypieaAscent;
    if(sky!=="idle" && sky!=="descending"){
      if(lod!==0)setLod(0);
      return;
    }
    const d=Math.hypot(camera.position.x-spot.x,camera.position.z-spot.z);
    const active=isPhaseAtLeast(phase.current.phase,WorldPhase.BREAKTHROUGH);
    const radius=geography[spot.id].radius;
    const detail=radius*3.8+(assetTier==="low"||assetTier==="lite"?350:650);
    // Keep only the active nearby island mounted so multi-island scenes stay lean
    const farVis=spot.id==="egghead"?radius*5.4+900:radius*3.4+750;
    const next=!active||d>farVis?0:d<detail?2:1;
    if(next!==lod)setLod(next);
  });

  // Skypiea surface domain is open stormy ocean with the Knock Up Stream (no floating island here).
  if(spot.id==="skypiea")return null;
  // Always use the startup-locked `assetTier` for model filenames — NEVER swap GLBs mid-voyage!
  if(spot.id==="home"){
    const errorFallback=<Landmark spot={spot} close={true} still={still} tier={assetTier} particles={quality.particles}/>;
    return (
      <group visible={lod>0}>
        <LocalFallback
          fallback={errorFallback}
          loadingFallback={null}
          onError={()=>journeyManager.setFooshaReady(true,true)}
        >
          <Landmark spot={spot} close={lod===2 || lod===0} still={still} painted tier={assetTier} particles={quality.particles}/>
        </LocalFallback>
      </group>
    );
  }
  if(!lod)return null;
  if(PAINTED_IDS.has(spot.id)){
    const errorFallback=<Landmark spot={spot} close={lod===2} still={still} tier={assetTier} particles={quality.particles}/>;
    return <LocalFallback fallback={errorFallback} loadingFallback={null}><Landmark spot={spot} close={lod===2} still={still} painted tier={assetTier} particles={quality.particles}/></LocalFallback>;
  }
  return <Landmark spot={spot} close={lod===2} still={still} tier={assetTier} particles={quality.particles}/>;
}

export function IslandSystem(props:Omit<React.ComponentProps<typeof Nearby>,"spot"|"assetTier">) {
  const { gl, scene, camera } = useThree();
  // Lock asset tier ONCE at startup so runtime auto-tier changes NEVER swap GLBs mid-voyage
  const lockedAssetTierRef = useRef<string>(graphicsQuality.assetTier);
  const assetTier = lockedAssetTierRef.current;

  // 1) Behind the loading screen: load & GPU-warm the first port (Water 7) once via shared cache
  React.useEffect(() => {
    let cancelled = false;
    const url = resolvePortUrl("water7_cinematic", assetTier);
    const run = async () => {
      await warmGltfOnGpu(url, gl, scene, camera, "prewarm:water7");
      if (!cancelled) {
        journeyManager.setWater7Ready(true);
      }
    };
    void run();
    return () => {
      cancelled = true;
    };
  }, [gl, scene, camera, assetTier]);

  // 2) After hero + Water 7 are ready: stream remaining ports strictly ONE AT A TIME during idle time
  //    (single shared load + initTexture + compileAsync before visible; skipped on Lite / low / saveData)
  React.useEffect(() => {
    if (assetTier === "lite" || assetTier === "low") return;
    const connection = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection;
    if (connection?.saveData) return;

    let cancelled = false;
    let started = false;
    let idleId: number | null = null;
    let timerId: number | null = null;
    const w = window as Window & {
      requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
      cancelIdleCallback?: (id: number) => void;
    };

    const waitIdle = () =>
      new Promise<void>((resolve) => {
        if (typeof w.requestIdleCallback === "function") {
          idleId = w.requestIdleCallback(() => resolve(), { timeout: 2500 });
        } else {
          timerId = window.setTimeout(resolve, 1200);
        }
      });

    const startQueue = async () => {
      if (started || cancelled) return;
      started = true;
      for (const baseName of SERIAL_PORT_QUEUE) {
        if (cancelled) return;
        await new Promise<void>((r) => {
          timerId = window.setTimeout(r, 2200);
        });
        if (cancelled) return;
        await waitIdle();
        if (cancelled) return;
        const url = resolvePortUrl(baseName, assetTier);
        // Leave the GPU upload queue free for the storm and the return.
        while (!cancelled && journeyManager.skypieaAscent !== "idle") {
          await new Promise<void>(resolve => { timerId = window.setTimeout(resolve, 750); });
        }
        if (cancelled) return;
        await warmGltfOnGpu(url, gl, scene, camera, `prewarm:${baseName}`);
      }
    };

    const unsub = journeyManager.subscribeReadiness((s) => {
      if (s.heroAssetsReady) {
        void startQueue();
        unsub();
      }
    });
    if (journeyManager.heroAssetsReady) {
      void startQueue();
      unsub();
    }

    return () => {
      cancelled = true;
      unsub();
      if (idleId !== null && typeof w.cancelIdleCallback === "function") {
        w.cancelIdleCallback(idleId);
      }
      if (timerId !== null) window.clearTimeout(timerId);
    };
  }, [gl, camera, assetTier]);

  return <>{spots.map(spot=><Nearby key={spot.id} spot={spot} assetTier={assetTier} {...props}/>)}</>;
}
