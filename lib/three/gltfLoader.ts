"use client";

import * as THREE from "three";
import { GLTFLoader, DRACOLoader } from "three-stdlib";

let sharedDraco: DRACOLoader | null = null;
let sharedLoader: GLTFLoader | null = null;
let meshoptInitialized = false;

/**
 * Shared singleton GLTFLoader wired with local `/draco/` decoder (no external CDN fetch)
 * and lazy MeshoptDecoder support when available.
 */
export async function getSharedGLTFLoader(): Promise<GLTFLoader> {
  if (!sharedLoader) {
    sharedLoader = new GLTFLoader();
    sharedDraco = new DRACOLoader();
    sharedDraco.setDecoderPath("/draco/");
    sharedDraco.preload();
    sharedLoader.setDRACOLoader(sharedDraco);
  }
  if (!meshoptInitialized) {
    meshoptInitialized = true;
    try {
      const mod = await import("three/examples/jsm/libs/meshopt_decoder.module.js");
      const decoder = mod.MeshoptDecoder;
      if (decoder) {
        if (decoder.ready) await decoder.ready;
        sharedLoader.setMeshoptDecoder(decoder);
      }
    } catch {
      // Optional Meshopt decoder unavailable; Draco/uncompressed GLBs still load cleanly.
    }
  }
  return sharedLoader;
}

const TEXTURE_KEYS = [
  "map",
  "normalMap",
  "roughnessMap",
  "metalnessMap",
  "emissiveMap",
  "aoMap",
  "bumpMap",
  "alphaMap",
] as const;

/**
 * Recursively disposes geometries, materials, and texture maps on an Object3D subtree
 * so repeated zone/island mounts never leak GPU memory.
 */
export function disposeObject3D(root: THREE.Object3D, disposeTextures = true): void {
  const seenGeos = new Set<THREE.BufferGeometry>();
  const seenMats = new Set<THREE.Material>();
  const seenTex = new Set<THREE.Texture>();

  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (mesh.geometry && !seenGeos.has(mesh.geometry)) {
      seenGeos.add(mesh.geometry);
      mesh.geometry.dispose();
    }
    const mats = Array.isArray(mesh.material)
      ? mesh.material
      : mesh.material
        ? [mesh.material]
        : [];
    for (const mat of mats) {
      if (seenMats.has(mat)) continue;
      seenMats.add(mat);
      if (disposeTextures) {
        const rec = mat as unknown as Record<string, unknown>;
        for (const key of TEXTURE_KEYS) {
          const tex = rec[key];
          if (tex instanceof THREE.Texture && !seenTex.has(tex)) {
            seenTex.add(tex);
            tex.dispose();
          }
        }
      }
      mat.dispose();
    }
  });
}
