"use client";

import React, { useEffect, useState } from "react";
import { motion, useTransform, type MotionValue } from "framer-motion";
import { useScrollController } from "../ScrollController";

// =============================================================================
// WAVE CONFIGURATION AREA
// =============================================================================
const WAVES_CONFIG = [
    {
        id: "back-wave",
        color: "#89c4e1",
        opacity: 0.7,
        height: "350px",
        bottomOffset: "-30px",
        scrollSpeed: -60,      // Slower parallax for depth
        morphDuration: 12,
        bobDuration: 8,
        zIndex: 10,
    },
    {
        id: "mid-wave",
        color: "#5da8d6",
        opacity: 0.85,
        height: "300px",
        bottomOffset: "-30px",
        scrollSpeed: -90,      // Medium parallax
        morphDuration: 10,
        bobDuration: 6,
        zIndex: 20,
    },
    {
        id: "front-wave",
        color: "#1e3a5f",
        opacity: 0.95,
        height: "250px",
        bottomOffset: "-40px",
        scrollSpeed: -120,     // Faster parallax
        morphDuration: 8,
        bobDuration: 5,
        zIndex: 50,
    }
];

const SHIP_Z_INDEX = 5; 
// =============================================================================


const WAVE_PATHS = [
    "M0,224L48,224C96,224,192,224,288,218.7C384,213,480,203,576,192C672,181,768,171,864,176C960,181,1056,203,1152,213.3C1248,224,1344,224,1392,224L1440,224L1440,320L1392,320C1344,320,1248,320,1152,320C1056,320,960,320,864,320C768,320,672,320,576,320C480,320,384,320,288,320C192,320,96,320,48,320L0,320Z",
    "M0,224L48,213.3C96,203,192,181,288,181.3C384,181,480,203,576,213.3C672,224,768,224,864,213.3C960,203,1056,181,1152,181.3C1248,181,1344,203,1392,213.3L1440,224L1440,320L1392,320C1344,320,1248,320,1152,320C1056,320,960,320,864,320C768,320,672,320,576,320C480,320,384,320,288,320C192,320,96,320,48,320L0,320Z",
    "M0,224L48,234.7C96,245,192,267,288,256C384,245,480,203,576,192C672,181,768,203,864,213.3C960,224,1056,224,1152,213.3C1248,203,1344,181,1392,170.7L1440,160L1440,320L1392,320C1344,320,1248,320,1152,320C1056,320,960,320,864,320C768,320,672,320,576,320C480,320,384,320,288,320C192,320,96,320,48,320L0,320Z"
];

function WaveLayer({ config, scrollProgressMV, mouseX, mouseY }: { 
    config: any, 
    scrollProgressMV: MotionValue<number>, 
    mouseX: number, 
    mouseY: number 
}) {
    // We use useTransform to calculate x position reactively
    const xPos = useTransform(scrollProgressMV, (latest) => `calc(${latest} * ${config.scrollSpeed}vw)`);
    
    const mx = mouseX * (Math.abs(config.scrollSpeed) / 10);
    const my = mouseY * (Math.abs(config.scrollSpeed) / 20);

    return (
        <motion.div
            className="absolute left-0 w-[1200vw]"
            style={{ 
                bottom: config.bottomOffset,
                height: config.height,
                opacity: config.opacity,
                color: config.color,
                zIndex: config.zIndex,
                x: xPos,
                translateX: mx,
                translateY: my
            }}
        >
            <motion.div
                className="w-full h-full"
                animate={{ y: [0, -15, 0], x: [0, 10, 0] }}
                transition={{ duration: config.bobDuration, repeat: Infinity, ease: "easeInOut" }}
            >
                <svg viewBox="0 0 1440 320" className="w-full h-full" preserveAspectRatio="none">
                    <motion.path
                        fill="currentColor"
                        d={WAVE_PATHS[0]}
                        animate={{ d: [WAVE_PATHS[0], WAVE_PATHS[1], WAVE_PATHS[2], WAVE_PATHS[0]] }}
                        transition={{ duration: config.morphDuration, repeat: Infinity, ease: "easeInOut" }}
                    />
                </svg>
            </motion.div>
        </motion.div>
    );
}

export default function ParallaxWaves({ children }: { children?: React.ReactNode }) {
    const { currentZone, scrollProgressMV } = useScrollController();

    const [mousePosition, setMousePosition] = useState({ x: 0, y: 0 });

    useEffect(() => {
        const handleMouseMove = (e: MouseEvent) => {
            setMousePosition({
                x: (e.clientX / window.innerWidth) * 2 - 1,
                y: (e.clientY / window.innerHeight) * 2 - 1
            });
        };
        window.addEventListener("mousemove", handleMouseMove);
        return () => window.removeEventListener("mousemove", handleMouseMove);
    }, []);

    return (
        <div className="fixed inset-0 pointer-events-none z-30 flex flex-col justify-end">
            {WAVES_CONFIG.map((wave) => (
                <WaveLayer 
                    key={wave.id} 
                    config={wave} 
                    scrollProgressMV={scrollProgressMV}
                    mouseX={mousePosition.x}
                    mouseY={mousePosition.y}
                />
            ))}

            <div className="relative w-full h-full" style={{ zIndex: SHIP_Z_INDEX }}>
                {children}
            </div>
        </div>
    );
}
