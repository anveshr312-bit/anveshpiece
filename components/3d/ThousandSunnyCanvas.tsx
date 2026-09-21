"use client";

import React, { Suspense, useRef, useMemo, useEffect, useState } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { AdaptiveEvents, AdaptiveDpr, OrbitControls, Html } from "@react-three/drei";
import { Model as ThousandSunnyModel } from "./ThousandSunnyModel";
import { ShipStateConfig, useShipState } from "./ShipStateManager";
import { OceanState, calculateMapDetailed } from "../../lib/waterMath";

// ─────────────────────────────────────────────────────────────────────────────
// WATERLINE CONFIGURATION
// ─────────────────────────────────────────────────────────────────────────────
const WATERLINE_BASE_PERCENT = 13.0; // Fallback percentage
const WATERLINE_SMOOTHING = 0.04;    // Lower = heavier, smoother waterline movement

function SceneLighting({ config }: { config: ShipStateConfig }) {
    switch (config.lightPreset) {
        case "bright":
            return (
                <>
                    <ambientLight intensity={1.5} />
                    <directionalLight position={[10, 20, 5]} intensity={2} color="#ffffff" />
                </>
            );
        case "sunset":
            return (
                <>
                    <ambientLight intensity={0.5} color="#ffb77a" />
                    <directionalLight position={[-10, 5, 10]} intensity={3} color="#ff7b54" />
                    <directionalLight position={[10, 5, -10]} intensity={1.5} color="#ffd56b" />
                </>
            );
        case "arsenal":
            return (
                <>
                    <ambientLight intensity={1.0} color="#ffffff" />
                    <directionalLight position={[0, 10, 0]} intensity={2} color="#ffffff" />
                    <spotLight position={[10, 5, -10]} intensity={2} angle={0.5} penumbra={1} color="#8ab4f8" />
                    <spotLight position={[-10, 5, 10]} intensity={2} angle={0.5} penumbra={1} color="#8ab4f8" />
                </>
            );
        case "cinematic":
        default:
            return (
                <>
                    {/* Anime key light — warm, moved higher and softened for flatter shading */}
                    <directionalLight position={[-15, 25, 10]} intensity={2.4} color="#ffe8c0" castShadow />
                    {/* High-intensity ambient fill — heavily flattens shadows for 2D look */}
                    <ambientLight intensity={1.8} color="#cce6f8" />
                    {/* Warm rim light */}
                    <directionalLight position={[10, 8, -15]} intensity={1.2} color="#fff0d0" />
                </>
            );
    }
}

// Waterline tracking has been moved to a true 3D clipping plane in ThousandSunnyModel.tsx

import { ScrollState } from "../ScrollController";

function CameraRig({ config }: { config: ShipStateConfig }) {
    useFrame((state, delta) => {
        // Cap delta to prevent massive jumps when returning from background tabs
        delta = Math.min(delta, 0.1);

        const targetCamPos = new THREE.Vector3(...config.cameraPosition);
        const targetLookAt = config.cameraTarget
            ? new THREE.Vector3(...config.cameraTarget)
            : new THREE.Vector3(config.position[0], config.position[1] + 3.52, config.position[2]);

        // Smoothly lerp camera position
        state.camera.position.lerp(targetCamPos, 4 * delta);

        // Smoothly lerp lookAt
        const currentLookAt = (state.camera as any).__target || new THREE.Vector3(config.position[0], config.position[1] + 3.52, config.position[2]);
        currentLookAt.lerp(targetLookAt, 4 * delta);
        state.camera.lookAt(currentLookAt);
        (state.camera as any).__target = currentLookAt;
    });

    return null;
}

export default function ThousandSunnyCanvas({ forcedConfig }: { forcedConfig?: ShipStateConfig }) {
    const { config } = useShipState();
    const activeConfig = forcedConfig || config;

    const containerRef = useRef<HTMLDivElement>(null);
    const shipGroupRef = useRef<THREE.Group>(null);

    return (
        <div ref={containerRef} className="fixed inset-0 z-[25]" style={{ pointerEvents: 'none' }}>

            <Canvas
                camera={{ position: [0, 2, 12], fov: 45, near: 0.1, far: 1000 }} 
                gl={{ localClippingEnabled: true, antialias: false, alpha: true, powerPreference: "high-performance" }}
                dpr={[0.75, 1]}
            >
                <AdaptiveDpr pixelated />
                <AdaptiveEvents />
                <Suspense fallback={null}>
                    <CameraRig config={activeConfig} />
                    <SceneLighting config={activeConfig} />
                    <ThousandSunnyModel config={activeConfig} modelRef={shipGroupRef} />
                </Suspense>
            </Canvas>
        </div>
    );
}
