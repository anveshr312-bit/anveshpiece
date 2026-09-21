"use client";

import React from "react";
import { useScrollController } from "./ScrollController";
import { motion, useTransform } from "framer-motion";
import Image from "next/image";

// ═══ COMPONENT CONFIGURATION ═══
const CONFIG = {
    position: {
        x_vw: 60, // Position on X axis in viewport width
        y_vh: -1, // Position on Y axis in viewport height
        z_index: 18 // Render in front of OceanLayer (15) but behind UI (20)
    },
    size: {
        width_px: 600,
        height_px: 300,
        scale: 1.0
    },
    visuals: {
        opacity: 0.92, // Base image opacity
        saturation: 110, // Vivid anime saturation
        contrast: 105, // Slightly boosted contrast
        sepia: 0.05, // Minimal sepia for warmth
        blur_px: 0, // No blur — clean anime edges
        rotation_deg: 0
    },
    haze: {
        opacity: 0.5 // Warm anime atmospheric haze
    }
};

export default function DawnIsland() {
    const { scrollProgressMV } = useScrollController();

    // Positioned relative to scroll progress
    const currentX = useTransform(scrollProgressMV, (p) => `${CONFIG.position.x_vw - (p * 400)}vw`);

    // Fade out Island as we enter Arsenal (Zone 1 starts roughly at progress 0.2)
    const currentOpacity = useTransform(
        scrollProgressMV, 
        [0, 0.15, 0.25], 
        [CONFIG.visuals.opacity, CONFIG.visuals.opacity * 0.5, 0]
    );

    return (
        <motion.div
            className="fixed pointer-events-none select-none"
            style={{ 
                left: currentX,
                bottom: `${CONFIG.position.y_vh}vh`,
                transform: `scale(${CONFIG.size.scale}) rotate(${CONFIG.visuals.rotation_deg}deg)`,
                zIndex: CONFIG.position.z_index,
                opacity: currentOpacity,
                // CSS Mask to fade the base of the island into the ocean horizon
                maskImage: 'linear-gradient(to bottom, black 60%, transparent 100%)',
                WebkitMaskImage: 'linear-gradient(to bottom, black 60%, transparent 100%)'
            }}
        >
            <div className="relative">
                <div 
                    className="relative" 
                    style={{ width: `${CONFIG.size.width_px}px`, height: `${CONFIG.size.height_px}px` }}
                >
                    <Image 
                        src="/images/dawn_island.png" 
                        alt="Dawn Island" 
                        fill 
                        className="object-contain"
                        style={{
                            filter: `saturate(${CONFIG.visuals.saturation}%) contrast(${CONFIG.visuals.contrast}%) sepia(${CONFIG.visuals.sepia}) blur(${CONFIG.visuals.blur_px}px)`
                        }}
                    />
                    {/* Anime Atmospheric Haze — warm golden-peach instead of cool blue */}
                    <div 
                        className="absolute inset-0 mix-blend-screen" 
                        style={{ 
                            opacity: CONFIG.haze.opacity,
                            background: 'radial-gradient(ellipse at bottom, #e8c77b 0%, #f0d9a0 25%, transparent 65%)' 
                        }}
                    />
                </div>
            </div>
        </motion.div>
    );
}
