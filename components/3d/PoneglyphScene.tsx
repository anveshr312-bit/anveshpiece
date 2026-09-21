// components/3d/PoneglyphScene.tsx
"use client";

import { useEffect, useRef, useMemo } from "react";
import * as THREE from "three";
import { GLTFLoader, DRACOLoader } from "three-stdlib";

// ==========================================
// 🔧 NARRATIVE SPATIAL CONFIGURATION
// ==========================================
const PONEGLYPH_DATA = [
    {
        id: 0,
        name: "Foundations",
        pos: [-4, 1.5, -2],
        rot: [-0.2, 0.3, 0],
        color: 0x961212, // Deep Ancient Red
        emissive: 0x440000,
        roughness: 0.8,
        metalness: 0.1
    },
    {
        id: 1,
        name: "Creativity",
        pos: [3.5, 2.0, -1],
        rot: [0.1, -0.4, 0],
        color: 0xa855f7, // Purple
        emissive: 0x220044,
        roughness: 0.4,
        metalness: 0.6
    },
    {
        id: 2,
        name: "Skills",
        pos: [-2.5, -1.8, 1],
        rot: [-0.1, 0.5, 0],
        color: 0x0ea5e9, // Cyan
        emissive: 0x002244,
        roughness: 0.2,
        metalness: 0.8
    },
    {
        id: 3,
        name: "Future",
        pos: [4, -1.2, 2],
        rot: [0.2, -0.6, 0],
        color: 0x450a0a, // Darker, obscured red
        emissive: 0x110000,
        roughness: 0.9,
        metalness: 0.0
    }
];

interface PoneglyphSceneProps {
    onSelect: (index: number | null) => void;
    selectedIndex: number | null;
    onHover?: (index: number | null) => void;
}

export default function PoneglyphScene({ onSelect, selectedIndex, onHover }: PoneglyphSceneProps) {
    const mountRef = useRef<HTMLDivElement>(null);
    const selectedIndexRef = useRef(selectedIndex);
    const cameraTarget = useRef(new THREE.Vector3(0, 0, 0));
    const cameraTargetPos = useRef(new THREE.Vector3(0, 0, 10));

    useEffect(() => {
        selectedIndexRef.current = selectedIndex;
        if (selectedIndex !== null) {
            const data = PONEGLYPH_DATA[selectedIndex];
            cameraTarget.current.set(data.pos[0], data.pos[1], data.pos[2]);
            // Move camera closer to the stone
            cameraTargetPos.current.set(data.pos[0], data.pos[1], data.pos[2] + 4);
        } else {
            cameraTarget.current.set(0, 0, 0);
            cameraTargetPos.current.set(0, 0, 10);
        }
    }, [selectedIndex]);

    useEffect(() => {
        if (!mountRef.current) return;

        const root = mountRef.current;
        const scene = new THREE.Scene();
        scene.background = null;
        scene.fog = new THREE.FogExp2(0x083e57, 0.05);

        const camera = new THREE.PerspectiveCamera(40, root.clientWidth / root.clientHeight, 0.1, 1000);
        camera.position.set(0, 0, 10);

        const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
        renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
        renderer.setSize(root.clientWidth, root.clientHeight);
        renderer.outputColorSpace = THREE.SRGBColorSpace;
        root.appendChild(renderer.domElement);

        // --- LIGHTING ---
        const ambient = new THREE.AmbientLight(0x202033, 0.5);
        scene.add(ambient);

        const hemi = new THREE.HemisphereLight(0xffffff, 0x083e57, 0.4);
        scene.add(hemi);

        // Spotlight for "Discovery" feel
        const spotLight = new THREE.SpotLight(0xffffff, 20);
        spotLight.position.set(0, 10, 10);
        spotLight.angle = Math.PI / 6;
        spotLight.penumbra = 0.5;
        spotLight.decay = 2;
        spotLight.distance = 50;
        scene.add(spotLight);

        const raycaster = new THREE.Raycaster();
        const pointer = new THREE.Vector2();

        const loader = new GLTFLoader();
        const dracoLoader = new DRACOLoader();
        dracoLoader.setDecoderPath('https://www.gstatic.com/draco/versioned/decoders/1.5.6/');
        loader.setDRACOLoader(dracoLoader);

        const instances: THREE.Mesh[] = [];

        loader.load('/models/red-poneglyph.glb', (gltf) => {
            let geometry: THREE.BufferGeometry | null = null;
            gltf.scene.traverse((child) => {
                if ((child as THREE.Mesh).isMesh && !geometry) {
                    geometry = (child as THREE.Mesh).geometry.clone();
                }
            });

            if (!geometry) geometry = new THREE.BoxGeometry(1, 1, 1);
            geometry.computeBoundingBox();
            geometry.center();

            PONEGLYPH_DATA.forEach((data, i) => {
                const mat = new THREE.MeshStandardMaterial({
                    color: data.color,
                    metalness: data.metalness,
                    roughness: data.roughness,
                    emissive: new THREE.Color(data.emissive),
                    emissiveIntensity: 0.1,
                });

                const mesh = new THREE.Mesh(geometry!, mat);
                mesh.position.set(data.pos[0], data.pos[1], data.pos[2]);
                mesh.rotation.set(data.rot[0], data.rot[1], data.rot[2]);
                mesh.scale.setScalar(0.7);
                mesh.userData = { id: i, basePos: [...data.pos] };
                scene.add(mesh);
                instances.push(mesh);
            });
        });

        let animationFrameId: number;
        const clock = new THREE.Clock();

        const animate = () => {
            animationFrameId = requestAnimationFrame(animate);
            const delta = clock.getDelta();
            const time = clock.getElapsedTime();

            // --- CAMERA SMOOTHING ---
            camera.position.lerp(cameraTargetPos.current, 0.05);
            camera.lookAt(cameraTarget.current);

            // --- DYNAMIC LIGHTING & FOG ---
            const currentSelected = selectedIndexRef.current;
            if (currentSelected !== null) {
                const data = PONEGLYPH_DATA[currentSelected];
                spotLight.color.lerp(new THREE.Color(data.color), 0.1);
                spotLight.intensity = THREE.MathUtils.lerp(spotLight.intensity, 40, 0.1);
                
                // Thicker fog for the Future
                const targetFog = currentSelected === 3 ? 0.15 : 0.05;
                (scene.fog as THREE.FogExp2).density = THREE.MathUtils.lerp((scene.fog as THREE.FogExp2).density, targetFog, 0.02);
            } else {
                spotLight.color.lerp(new THREE.Color(0xffffff), 0.1);
                spotLight.intensity = THREE.MathUtils.lerp(spotLight.intensity, 20, 0.1);
                (scene.fog as THREE.FogExp2).density = THREE.MathUtils.lerp((scene.fog as THREE.FogExp2).density, 0.05, 0.02);
            }

            // --- INSTANCE ANIMATIONS ---
            instances.forEach((m, i) => {
                const isSelected = selectedIndexRef.current === i;
                const isAnySelected = selectedIndexRef.current !== null;

                // Subtle floating
                m.position.y = m.userData.basePos[1] + Math.sin(time + i) * 0.05;

                // Rotation
                if (isSelected) {
                    m.rotation.y += delta * 0.5;
                    // Pulse emissive when selected
                    (m.material as THREE.MeshStandardMaterial).emissiveIntensity = 0.5 + Math.sin(time * 3) * 0.2;
                } else {
                    m.rotation.y += delta * 0.1;
                    (m.material as THREE.MeshStandardMaterial).emissiveIntensity = 0.1;
                    
                    // Fade out non-selected stones
                    if (isAnySelected) {
                        m.scale.lerp(new THREE.Vector3(0, 0, 0), 0.1);
                    } else {
                        m.scale.lerp(new THREE.Vector3(0.7, 0.7, 0.7), 0.1);
                    }
                }
            });

            // --- RAYCASTING ---
            raycaster.setFromCamera(pointer, camera);
            const intersects = raycaster.intersectObjects(instances);
            if (intersects.length > 0) {
                const id = intersects[0].object.userData.id;
                if (onHover) onHover(id);
                // Slight scale up on hover
                if (selectedIndexRef.current === null) {
                    intersects[0].object.scale.lerp(new THREE.Vector3(0.8, 0.8, 0.8), 0.1);
                }
            } else {
                if (onHover) onHover(null);
            }

            renderer.render(scene, camera);
        };

        animate();

        const onPointerMove = (e: PointerEvent) => {
            const rect = root.getBoundingClientRect();
            pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
            pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
        };

        const onClick = () => {
            raycaster.setFromCamera(pointer, camera);
            const intersects = raycaster.intersectObjects(instances);
            if (intersects.length > 0) {
                onSelect(intersects[0].object.userData.id);
            } else {
                onSelect(null);
            }
        };

        root.addEventListener('pointermove', onPointerMove);
        root.addEventListener('pointerdown', onClick);

        const handleResize = () => {
            const w = root.clientWidth;
            const h = root.clientHeight;
            camera.aspect = w / h;
            camera.updateProjectionMatrix();
            renderer.setSize(w, h);
        };
        window.addEventListener('resize', handleResize);

        return () => {
            cancelAnimationFrame(animationFrameId);
            window.removeEventListener('resize', handleResize);
            root.removeEventListener('pointermove', onPointerMove);
            root.removeEventListener('pointerdown', onClick);
            renderer.dispose();
            if (root.contains(renderer.domElement)) {
                root.removeChild(renderer.domElement);
            }
        };
    }, []);

    return <div ref={mountRef} className="w-full h-full" />;
}
