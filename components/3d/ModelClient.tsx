// components/3d/ModelClient.tsx
"use client";
import { useEffect, useRef } from "react";
import * as THREE from "three";
import { getSharedGLTFLoader, disposeObject3D } from "@/lib/three/gltfLoader";

export default function ModelClient() {
  const mountRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let mounted = true;
    let isVisible = true;
    let req: number | null = null;
    const el = mountRef.current;
    if (!el) return;

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(45, el.clientWidth / Math.max(el.clientHeight, 1), 0.1, 1000);
    camera.position.set(0, 1.5, 3);

    const renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: true,
      powerPreference: "high-performance",
    });
    renderer.setSize(el.clientWidth, el.clientHeight, false);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
    el.appendChild(renderer.domElement);

    const light = new THREE.DirectionalLight(0xffffff, 1);
    light.position.set(5, 10, 7.5);
    scene.add(light);
    scene.add(new THREE.AmbientLight(0x666666));

    let loadedRoot: THREE.Object3D | null = null;
    void (async () => {
      try {
        const loader = await getSharedGLTFLoader();
        loader.load(
          "/models/red-poneglyph.glb",
          (gltf) => {
            if (!mounted) {
              disposeObject3D(gltf.scene);
              return;
            }
            loadedRoot = gltf.scene;
            loadedRoot.traverse((n) => {
              if ((n as THREE.Mesh).isMesh) {
                n.castShadow = true;
                n.receiveShadow = true;
              }
            });
            scene.add(loadedRoot);
          },
          undefined,
          (err) => {
            console.error("Model load error", err);
          }
        );
      } catch (e) {
        console.error("GLTF loader init error", e);
      }
    })();

    const clock = new THREE.Clock();
    const animate = () => {
      if (!mounted || !isVisible || document.hidden) {
        req = null;
        return;
      }
      req = requestAnimationFrame(animate);
      const dt = clock.getDelta();
      scene.rotation.y += dt * 0.2;
      renderer.render(scene, camera);
    };
    const syncLoop = () => {
      if (mounted && isVisible && !document.hidden && req === null) {
        clock.getDelta();
        animate();
      }
    };
    syncLoop();

    const io = new IntersectionObserver(
      ([entry]) => {
        isVisible = Boolean(entry?.isIntersecting);
        syncLoop();
      },
      { threshold: 0.05 }
    );
    io.observe(el);

    const onVis = () => syncLoop();
    document.addEventListener("visibilitychange", onVis);

    const ro = new ResizeObserver(() => {
      if (!el) return;
      const w = el.clientWidth;
      const h = Math.max(el.clientHeight, 1);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h, false);
    });
    ro.observe(el);

    return () => {
      mounted = false;
      if (req !== null) cancelAnimationFrame(req);
      io.disconnect();
      document.removeEventListener("visibilitychange", onVis);
      ro.disconnect();
      if (loadedRoot) disposeObject3D(loadedRoot);
      disposeObject3D(scene);
      renderer.dispose();
      if (el.contains(renderer.domElement)) {
        el.removeChild(renderer.domElement);
      }
    };
  }, []);

  return <div ref={mountRef} style={{ width: "100%", height: "420px" }} />;
}
