// components/3d/SinglePoneglyph.tsx
"use client";

import { useEffect, useRef } from "react";
import * as THREE from "three";
import { GLTFLoader, DRACOLoader } from "three-stdlib";

interface SinglePoneglyphProps {
    isDiscovered: boolean;
    spinning: boolean;
    isHovered: boolean;
}

let sharedGeometry: THREE.BufferGeometry | null = null;
let isModelLoading = false;

export default function SinglePoneglyph({ isDiscovered, spinning, isHovered }: SinglePoneglyphProps) {
    const mountRef = useRef<HTMLDivElement>(null);
    const sceneRef = useRef<THREE.Scene | null>(null);
    const meshRef = useRef<THREE.Mesh | null>(null);
    const outlineRef = useRef<THREE.Mesh | null>(null);
    const mistGroupRef = useRef<THREE.Group | null>(null);
    const shadowRef = useRef<THREE.Sprite | null>(null);
    const particlesRef = useRef<THREE.Points | null>(null);
    const ring1Ref = useRef<THREE.Mesh | null>(null);
    const ring2Ref = useRef<THREE.Mesh | null>(null);

    const isHoveredRef = useRef(isHovered);
    const isDiscoveredRef = useRef(isDiscovered);
    const spinningRef = useRef(spinning);

    useEffect(() => { isHoveredRef.current = isHovered; }, [isHovered]);
    useEffect(() => { isDiscoveredRef.current = isDiscovered; }, [isDiscovered]);
    useEffect(() => { spinningRef.current = spinning; }, [spinning]);

    useEffect(() => {
        if (!mountRef.current) return;

        const root = mountRef.current;
        const scene = new THREE.Scene();
        sceneRef.current = scene;

        const camera = new THREE.PerspectiveCamera(40, 1, 0.1, 100);
        camera.position.set(0, 0, 6);

        const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
        renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
        renderer.setSize(200, 200);
        root.appendChild(renderer.domElement);

        scene.add(new THREE.AmbientLight(0xffffff, 0.8));
        const dir = new THREE.DirectionalLight(0xffffff, 2);
        dir.position.set(5, 5, 10);
        scene.add(dir);

        const createGradTexture = (size: number, color: string) => {
            const canvas = document.createElement('canvas');
            canvas.width = size; canvas.height = size;
            const ctx = canvas.getContext('2d')!;
            const grad = ctx.createRadialGradient(size/2, size/2, 0, size/2, size/2, size/2);
            grad.addColorStop(0, color);
            grad.addColorStop(1, 'rgba(0,0,0,0)');
            ctx.fillStyle = grad; ctx.fillRect(0, 0, size, size);
            return new THREE.CanvasTexture(canvas);
        };

        const mistTexture = createGradTexture(128, 'rgba(255,255,255,0.3)');
        const shadowTexture = createGradTexture(64, 'rgba(0,0,0,0.4)');
        const particleTexture = createGradTexture(32, 'rgba(255,100,100,0.9)');

        const initFromGeometry = (geometry: THREE.BufferGeometry) => {
            // 1. Poneglyph
            const mesh = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ color: 0x961212, metalness: 0.8, roughness: 0.2 }));
            mesh.scale.setScalar(0.85);
            scene.add(mesh);
            meshRef.current = mesh;

            // 2. Outline
            const outline = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ color: 0xff0000, side: THREE.BackSide, transparent: true, opacity: 0, blending: THREE.AdditiveBlending }));
            outline.scale.setScalar(0.9);
            scene.add(outline);
            outlineRef.current = outline;

            // 3. Shadow
            const shadow = new THREE.Sprite(new THREE.SpriteMaterial({ map: shadowTexture, transparent: true, opacity: 0.3 }));
            shadow.scale.set(2, 0.4, 1);
            shadow.position.y = -1.2;
            scene.add(shadow);
            shadowRef.current = shadow;

            // 4. Mist Swirl
            const mistGroup = new THREE.Group();
            for(let i=0; i<3; i++) {
                const mist = new THREE.Sprite(new THREE.SpriteMaterial({ map: mistTexture, transparent: true, opacity: 0.5 }));
                mist.scale.set(4, 4, 1);
                mist.position.set((Math.random()-0.5)*2, (Math.random()-0.5), (Math.random()-0.5));
                mistGroup.add(mist);
            }
            scene.add(mistGroup);
            mistGroupRef.current = mistGroup;

            // 5. Holographic Rings
            const ringGeo = new THREE.TorusGeometry(2.2, 0.015, 16, 100);
            const ringMat = new THREE.MeshStandardMaterial({ 
                color: 0xff0000, 
                emissive: 0xff0000,
                emissiveIntensity: 2,
                transparent: true, 
                opacity: 0,
                side: THREE.FrontSide
            });
            const ring1 = new THREE.Mesh(ringGeo, ringMat);
            const ring2 = new THREE.Mesh(ringGeo, ringMat);
            ring1.rotation.set(Math.PI / 3, Math.PI / 4, 0);
            ring2.rotation.set(Math.PI / 4, Math.PI / 3, 0);
            scene.add(ring1, ring2);
            ring1Ref.current = ring1;
            ring2Ref.current = ring2;

            // 6. Particles
            const pCount = 30;
            const pGeo = new THREE.BufferGeometry();
            const pPos = new Float32Array(pCount * 3);
            for(let i=0; i<pCount*3; i++) pPos[i] = (Math.random() - 0.5) * 4;
            pGeo.setAttribute('position', new THREE.BufferAttribute(pPos, 3));
            const pMat = new THREE.PointsMaterial({ size: 0.15, map: particleTexture, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false });
            const particles = new THREE.Points(pGeo, pMat);
            scene.add(particles);
            particlesRef.current = particles;
        };

        if (sharedGeometry) {
            initFromGeometry(sharedGeometry);
        } else if (!isModelLoading) {
            isModelLoading = true;
            const loader = new GLTFLoader();
            const dracoLoader = new DRACOLoader();
            dracoLoader.setDecoderPath('https://www.gstatic.com/draco/versioned/decoders/1.5.6/');
            loader.setDRACOLoader(dracoLoader);

            loader.load('/models/red-poneglyph.glb', (gltf) => {
                gltf.scene.traverse((child) => {
                    if ((child as THREE.Mesh).isMesh && !sharedGeometry) {
                        sharedGeometry = (child as THREE.Mesh).geometry.clone();
                        sharedGeometry.center();
                    }
                });
                if (!sharedGeometry) sharedGeometry = new THREE.BoxGeometry(1, 1, 1);
                
                // Signal global system
                window.dispatchEvent(new CustomEvent('asset_loaded', { detail: { type: 'model', name: 'poneglyph' } }));
                initFromGeometry(sharedGeometry);
                isModelLoading = false;
            });
        } else {
            // Wait for master loader
            const checkInt = setInterval(() => {
                if (sharedGeometry) {
                    initFromGeometry(sharedGeometry);
                    clearInterval(checkInt);
                }
            }, 100);
        }

        let frame = 0;
        const animate = () => {
            frame = requestAnimationFrame(animate);
            const time = Date.now() * 0.001;

            if (meshRef.current && outlineRef.current) {
                const isDiscovered = isDiscoveredRef.current;
                const isHovered = isHoveredRef.current;
                
                const rotationSpeed = isDiscovered ? 0.04 : (isHovered || spinningRef.current ? 0.12 : 0.006);
                meshRef.current.rotation.y += rotationSpeed;
                outlineRef.current.rotation.y = meshRef.current.rotation.y;

                meshRef.current.position.y = Math.sin(time * 1.5) * 0.1;
                outlineRef.current.position.y = meshRef.current.position.y;

                const targetGlow = isDiscovered ? (0.6 + Math.sin(time * 4) * 0.2) : (isHovered ? 0.4 : 0);
                (outlineRef.current.material as THREE.MeshBasicMaterial).opacity = THREE.MathUtils.lerp((outlineRef.current.material as THREE.MeshBasicMaterial).opacity, targetGlow, 0.1);
                
                if (ring1Ref.current && ring2Ref.current) {
                    const ringOpacity = isDiscovered ? 0.6 : 0;
                    (ring1Ref.current.material as THREE.MeshStandardMaterial).opacity = THREE.MathUtils.lerp((ring1Ref.current.material as THREE.MeshStandardMaterial).opacity, ringOpacity, 0.05);
                    (ring2Ref.current.material as THREE.MeshStandardMaterial).opacity = (ring1Ref.current.material as THREE.MeshStandardMaterial).opacity;
                    
                    // Animate rotation to prevent "fixed line" appearance
                    ring1Ref.current.rotation.z += 0.01;
                    ring1Ref.current.rotation.y += 0.005;
                    ring2Ref.current.rotation.x += 0.015;
                    ring2Ref.current.rotation.z += 0.008;
                    
                    ring1Ref.current.position.y = meshRef.current.position.y;
                    ring2Ref.current.position.y = meshRef.current.position.y;
                    const s = 0.8 + Math.sin(time * 2) * 0.05;
                    ring1Ref.current.scale.set(s, s, s);
                    ring2Ref.current.scale.set(s * 0.9, s * 0.9, s * 0.9);
                }

                if (particlesRef.current) {
                    const pMat = particlesRef.current.material as THREE.PointsMaterial;
                    pMat.opacity = THREE.MathUtils.lerp(pMat.opacity, isDiscovered ? 0.8 : 0, 0.05);
                    const pos = particlesRef.current.geometry.attributes.position.array as Float32Array;
                    for(let i=0; i<pos.length; i+=3) {
                        pos[i+1] += 0.02;
                        if(pos[i+1] > 2) {
                            pos[i+1] = -2;
                            pos[i] = (Math.random() - 0.5) * 3;
                            pos[i+2] = (Math.random() - 0.5) * 3;
                        }
                    }
                    particlesRef.current.geometry.attributes.position.needsUpdate = true;
                }

                if (mistGroupRef.current) {
                    const targetMistOpacity = isDiscovered ? 0 : 0.6;
                    mistGroupRef.current.children.forEach((m, i) => {
                        (m as THREE.Sprite).material.opacity = THREE.MathUtils.lerp((m as THREE.Sprite).material.opacity, targetMistOpacity, 0.05);
                        (m as THREE.Sprite).rotation.z += 0.01 * (i + 1);
                    });
                    mistGroupRef.current.rotation.y += 0.005;
                }

                if (shadowRef.current) {
                    shadowRef.current.material.opacity = (isDiscovered ? 0.4 : 0.2) - Math.abs(meshRef.current.position.y) * 2;
                }
            }
            renderer.render(scene, camera);
        };
        animate();

        return () => {
            cancelAnimationFrame(frame);
            if (renderer) {
                renderer.dispose();
                if (renderer.domElement && renderer.domElement.parentNode) {
                    renderer.domElement.remove();
                }
            }
        };
    }, []);

    useEffect(() => {
        if (meshRef.current) {
            (meshRef.current.material as THREE.MeshStandardMaterial).color.set(isDiscovered ? 0xff3333 : 0x961212);
        }
    }, [isDiscovered]);

    return (
        <div className="relative w-[200px] h-[200px] flex items-center justify-center overflow-visible group">
            {/* CSS Fog Overlay (Only for undiscovered) */}
            {!isDiscovered && (
                <div className="absolute inset-0 pointer-events-none opacity-90 z-[10] overflow-hidden rounded-full scale-[0.7]">
                    <div className="fogwrapper-local w-full h-full relative">
                        <div id="foglayer_01" className="fog-small">
                            <div className="image01"></div>
                            <div className="image02"></div>
                        </div>
                        <div id="foglayer_02" className="fog-small">
                            <div className="image01"></div>
                            <div className="image02"></div>
                        </div>
                        <div id="foglayer_03" className="fog-small">
                            <div className="image01"></div>
                            <div className="image02"></div>
                        </div>
                    </div>
                </div>
            )}
            
            <div ref={mountRef} className="w-full h-full relative z-[5]" />

            <style jsx>{`
                .fogwrapper-local {
                    filter: blur(1px) grayscale(0.2) saturate(1.2) sepia(0.2);
                }
                .fog-small {
                    width: 200%;
                    height: 100%;
                    position: absolute;
                }
                #foglayer_01.fog-small {
                    animation: foglayer_01_opacity 10s linear infinite, foglayer_moveme 15s linear infinite;
                }
                #foglayer_02.fog-small {
                    animation: foglayer_02_opacity 21s linear infinite, foglayer_moveme 13s linear infinite;
                }
                #foglayer_03.fog-small {
                    animation: foglayer_03_opacity 21s linear infinite, foglayer_moveme 13s linear infinite;
                }
                .image01, .image02 {
                    background: url("/fog1.webp") repeat-x top left transparent;
                    background-size: contain;
                    width: 50%;
                    height: 100%;
                    float: left;
                    filter: blur(3px) brightness(1.2);
                }
                #foglayer_02.fog-small .image01, #foglayer_02.fog-small .image02,
                #foglayer_03.fog-small .image01, #foglayer_03.fog-small .image02 {
                    background: url("/fog2.webp") repeat-x top left transparent;
                    background-size: contain;
                }
                
                @keyframes foglayer_01_opacity {
                    0%, 100% { opacity: .3; }
                    22% { opacity: .8; }
                    40% { opacity: .5; }
                    58% { opacity: .7; }
                    80% { opacity: .4; }
                }
                @keyframes foglayer_02_opacity {
                    0%, 100% { opacity: .7; }
                    25% { opacity: .4; }
                    50% { opacity: .3; }
                    80% { opacity: .6; }
                }
                @keyframes foglayer_03_opacity {
                    0%, 100% { opacity: .9; }
                    27% { opacity: .4; }
                    52% { opacity: .7; }
                    68% { opacity: .5; }
                }
                @keyframes foglayer_moveme {
                    0% { left: 0; }
                    100% { left: -100%; }
                }
            `}</style>
        </div>
    );
}
