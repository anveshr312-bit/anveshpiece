// components/3d/ModelClient.tsx
"use client";
import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

export default function ModelClient() {
    const mountRef = useRef<HTMLDivElement>(null);

    useEffect(() => {
        let mounted = true;
        let req: number | null = null;
        const el = mountRef.current;
        if (!el) return;

        // Basic scene
        const scene = new THREE.Scene();
        const camera = new THREE.PerspectiveCamera(45, el.clientWidth / el.clientHeight, 0.1, 1000);
        camera.position.set(0, 1.5, 3);

        const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
        renderer.setSize(el.clientWidth, el.clientHeight, false);
        renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
        el.appendChild(renderer.domElement);

        const light = new THREE.DirectionalLight(0xffffff, 1);
        light.position.set(5, 10, 7.5);
        scene.add(light);
        scene.add(new THREE.AmbientLight(0x666666));

        const loader = new GLTFLoader();

        (async () => {
            // Attempt MeshoptDecoder first
            try {
                // @ts-ignore
                const { MeshoptDecoder } = await import('three/examples/jsm/libs/meshopt_decoder.module.js');
                if (MeshoptDecoder) {
                    await MeshoptDecoder.ready;
                    loader.setMeshoptDecoder(MeshoptDecoder);
                    console.log('[ModelClient] MeshoptDecoder ready');
                }
            } catch (e) {
                console.warn('[ModelClient] MeshoptDecoder not available', e);
            }

            // Then try Draco
            try {
                const { DRACOLoader } = await import('three/examples/jsm/loaders/DRACOLoader.js');
                const dracoLoader = new DRACOLoader();
                dracoLoader.setDecoderPath('https://www.gstatic.com/draco/versioned/decoders/1.5.6/');
                loader.setDRACOLoader(dracoLoader);
                console.log('[ModelClient] DRACOLoader set');
            } catch (e) {
                console.warn('[ModelClient] DRACOLoader not available', e);
            }

            // Now load the GLB
            loader.load('/models/red-poneglyph.glb', (gltf) => {
                if (!mounted) return;
                const root = gltf.scene;
                root.traverse((n) => {
                    if ((n as THREE.Mesh).isMesh) {
                        n.castShadow = true;
                        n.receiveShadow = true;
                    }
                });
                scene.add(root);
            }, undefined, (err) => {
                console.error('Model load error', err);
            });
        })();

        // Basic animation loop
        const clock = new THREE.Clock();
        function animate() {
            req = requestAnimationFrame(animate);
            const dt = clock.getDelta();
            scene.rotation.y += dt * 0.2;
            renderer.render(scene, camera);
        }
        animate();

        const ro = new ResizeObserver(() => {
            if (!el) return;
            const w = el.clientWidth, h = el.clientHeight;
            camera.aspect = w / h;
            camera.updateProjectionMatrix();
            renderer.setSize(w, h, false);
        });
        ro.observe(el);

        return () => {
            mounted = false;
            if (req) cancelAnimationFrame(req);
            ro.disconnect();
            renderer.dispose();
            if (el.contains(renderer.domElement)) {
                el.removeChild(renderer.domElement);
            }
        };
    }, []);

    return <div ref={mountRef} style={{ width: '100%', height: '420px' }} />;
}
