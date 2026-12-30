"use client";

import React, { useState, useEffect, useCallback } from "react";
import { motion, AnimatePresence, MotionValue, animate, useTransform, useMotionValue } from "framer-motion";
import Image from "next/image";

// Components for island views
import Zone4_Gears from "./zones/Zone4_Gears";
import Zone5_Challenges from "./zones/Zone5_Challenges";

// ─────────────────────────────────────────────────────────────────────────────
// CONFIG & TYPES
// ─────────────────────────────────────────────────────────────────────────────

// ─────────────────────────────────────────────────────────────────────────────
// MASTER LAYOUT CONFIGURATION (EDIT SIZES, POSITIONS, AND Z-INDEX HERE)
// ─────────────────────────────────────────────────────────────────────────────
export const SKYPIEA_CONFIG = {
    background: { x: 0, y: 0, scale: 1, zIndex: -50 },
    map: { x: 5, y: -5, scale: 1.100, zIndex: 10 },
    merry: { x: -72, y: 212, scale: 0.50, zIndex: 50 },
};

interface Island {
    id: string;
    title: string;
    image: string;
    x: number;
    y: number;
    scale: number;
    depth: number;
    zIndex: number;
}

const FINAL_ISLANDS: Island[] = [
    { id: "philosophy", title: "Philosophy", image: "/images/optimized/skypiea-philosophy.webp", x: 555, y: 35, scale: 0.75, depth: 0.4, zIndex: 40 },
    { id: "skills", title: "Skills / Gears", image: "/images/optimized/skypiea-innovation.webp", x: 137, y: 95, scale: 0.80, depth: 0.8, zIndex: 80 },
    { id: "challenges", title: "Challenges", image: "/images/optimized/skypiea-challenges.webp", x: 703, y: 171, scale: 0.77, depth: 0.6, zIndex: 60 },
    { id: "beyond", title: "Beyond Code", image: "/images/optimized/skypiea-beyond.webp", x: 766, y: 478, scale: 0.50, depth: 0.3, zIndex: 30 },
];

// ─────────────────────────────────────────────────────────────────────────────
// COMPONENTS
// ─────────────────────────────────────────────────────────────────────────────

function IslandOverlay({
    island,
    onEnter,
    isCalibrating = false,
    parentScale = 1
}: {
    island: Island;
    onEnter: (id: string) => void;
    isCalibrating?: boolean;
    parentScale?: number;
}) {
    const [isHovered, setIsHovered] = useState(false);

    // Calibration State
    const [dragOffset, setDragOffset] = useState({ x: 0, y: 0 });
    const [calibScale, setCalibScale] = useState(island.scale);

    // Atmospheric Float (Subtle vertical motion)
    const floatY = useMotionValue(0);
    useEffect(() => {
        if (isCalibrating) return; // Disable float during calibration
        const controls = animate(floatY, [0, -15, 0], {
            duration: 5 + island.depth * 2,
            repeat: Infinity,
            ease: "easeInOut"
        });
        return () => controls.stop();
    }, [floatY, island.depth, isCalibrating]);

    return (
        <motion.div
            className="absolute cursor-pointer group pointer-events-auto"
            style={{
                left: island.x,
                top: island.y,
                scale: isCalibrating ? calibScale : island.scale,
                zIndex: island.zIndex,
                willChange: "transform"
            }}
            drag={isCalibrating}
            dragMomentum={false}
            onDrag={(e, info) => {
                if (isCalibrating) {
                    setDragOffset({
                        x: info.offset.x / parentScale,
                        y: info.offset.y / parentScale
                    });
                }
            }}
            onClick={(e) => {
                if (isCalibrating) {
                    if (e.altKey) setCalibScale(s => s + 0.05);
                    else if (e.shiftKey) setCalibScale(s => Math.max(0.1, s - 0.05));
                    return;
                }
                onEnter(island.id);
            }}
            onHoverStart={() => !isCalibrating && setIsHovered(true)}
            onHoverEnd={() => !isCalibrating && setIsHovered(false)}
        >
            {/* Calibration readout */}
            {isCalibrating && (
                <div className="absolute -top-16 left-1/2 -translate-x-1/2 bg-black/80 text-yellow-400 p-2 font-mono text-xs rounded z-50 whitespace-nowrap pointer-events-none">
                    {island.id}
                    <br />
                    x: {Math.round(island.x + dragOffset.x)}, y: {Math.round(island.y + dragOffset.y)}, scale: {calibScale.toFixed(2)}
                </div>
            )}

            {/* Float Wrapper */}
            <motion.div style={{ y: isCalibrating ? 0 : floatY }} className="relative pointer-events-none">
                {/* Island Image */}
                <div className="relative w-[400px] h-[300px]">
                    <Image
                        src={island.image}
                        alt={island.title}
                        fill
                        className="object-contain drop-shadow-[0_20px_50px_rgba(0,0,0,0.3)] transition-all duration-700 group-hover:drop-shadow-[0_0_40px_rgba(255,255,255,0.4)]"
                    />

                    {/* Atmospheric Glow */}
                    <motion.div
                        className="absolute inset-0 bg-white/10 blur-3xl rounded-full -z-10"
                        animate={{ opacity: isHovered && !isCalibrating ? 1 : 0 }}
                    />
                </div>

                {/* Hover Label */}
                <AnimatePresence>
                    {(isHovered || isCalibrating) && (
                        <motion.div
                            initial={{ opacity: 0, y: 20 }}
                            animate={{ opacity: 1, y: 0 }}
                            exit={{ opacity: 0, y: 10 }}
                            className="absolute -top-12 left-1/2 -translate-x-1/2 pointer-events-none"
                        >
                            <div className="relative px-6 py-2">
                                <div className="absolute inset-0 bg-white/60 blur-md rounded-full" />
                                <span className="relative text-[#2a1e0b] font-serif font-black text-lg tracking-[0.2em] uppercase italic">
                                    {island.title}
                                </span>
                            </div>
                        </motion.div>
                    )}
                </AnimatePresence>
            </motion.div>
        </motion.div>
    );
}

// ─────────────────────────────────────────────────────────────────────────────
// MAIN ARCHIVE
// ─────────────────────────────────────────────────────────────────────────────

const IS_CALIBRATING = false; // MASTER CALIBRATION SWITCH

interface Props {
    onClose: () => void;
    progress: MotionValue<number>;
}

export default function SkyArchive({ onClose, progress }: Props) {
    const [activeIsland, setActiveIsland] = useState<string | null>(null);
    const [isTransitioning, setIsTransitioning] = useState(false);
    const [scale, setScale] = useState(1);

    // Falling descent mappings for Going Merry
    const shipY = useTransform(progress, [0, 65, 88, 100], ["300vh", "180vh", "-5vh", "0vh"]);
    const shipRotate = useTransform(progress, [0, 65, 88, 100], [45, 30, -15, 0]);
    const shipScale = useTransform(progress, [0, 65, 88, 100], [0.6, 0.8, 0.95, 1]);

    // Calibration states for individual elements initialized from MASTER CONFIG
    const [mapScale, setMapScale] = useState(SKYPIEA_CONFIG.map.scale);
    const [mapPos, setMapPos] = useState({ x: SKYPIEA_CONFIG.map.x, y: SKYPIEA_CONFIG.map.y });
    
    const [bgScale, setBgScale] = useState(SKYPIEA_CONFIG.background.scale);
    const [bgPos, setBgPos] = useState({ x: SKYPIEA_CONFIG.background.x, y: SKYPIEA_CONFIG.background.y });

    const [merryScale, setMerryScale] = useState(SKYPIEA_CONFIG.merry.scale);
    const [merryPos, setMerryPos] = useState({ x: SKYPIEA_CONFIG.merry.x, y: SKYPIEA_CONFIG.merry.y });

    // Map base resolution for fixed coordinates
    const MAP_WIDTH = 1280;
    const MAP_HEIGHT = 720;

    useEffect(() => {
        const handleResize = () => {
            const scaleX = window.innerWidth / MAP_WIDTH;
            const scaleY = window.innerHeight / MAP_HEIGHT;
            setScale(Math.min(scaleX, scaleY));
        };

        handleResize();
        window.addEventListener("resize", handleResize);
        return () => window.removeEventListener("resize", handleResize);
    }, []);

    const enterIsland = (id: string) => {
        if (IS_CALIBRATING) return; // FREEZE TRIGGER
        setIsTransitioning(true);
        setTimeout(() => {
            setActiveIsland(id);
            setIsTransitioning(false);
        }, 2000);
    };

    return (
        <motion.div
            className="absolute inset-0 z-[20000] overflow-hidden flex items-center justify-center bg-[#0a0a1a]"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.65 }}
        >
            {/* 1. BACKGROUND CALIBRATION */}
            <motion.div
                className="absolute inset-0"
                drag={IS_CALIBRATING}
                dragMomentum={false}
                onDrag={(e, info) => setBgPos({ x: info.point.x, y: info.point.y })}
                onClick={(e) => {
                    if (!IS_CALIBRATING) return;
                    if (e.altKey) setBgScale(s => s + 0.05);
                    else if (e.shiftKey) setBgScale(s => Math.max(0.1, s - 0.05));
                }}
                style={{ 
                    scale: bgScale, 
                    x: bgPos.x, 
                    y: bgPos.y,
                    zIndex: SKYPIEA_CONFIG.background.zIndex,
                    cursor: IS_CALIBRATING ? "move" : "default"
                }}
            >
                {IS_CALIBRATING && (
                    <div className="absolute top-[20%] right-10 bg-black/90 text-yellow-400 p-3 font-mono text-sm rounded z-50 whitespace-nowrap pointer-events-none border border-yellow-500">
                        BACKGROUND IMAGE<br/>
                        x: {Math.round(bgPos.x)}, y: {Math.round(bgPos.y)}, scale: {bgScale.toFixed(3)}
                    </div>
                )}
                <Image
                    src="/images/optimized/skypiea-bg.webp"
                    alt="Skypiea Background"
                    fill
                    className="object-cover pointer-events-none"
                    unoptimized
                />
            </motion.div>

            {/* 2. Scalable Map Container */}
            <motion.div
                className="relative"
                style={{
                    width: MAP_WIDTH,
                    height: MAP_HEIGHT,
                    x: mapPos.x,
                    y: mapPos.y,
                    scale: scale * mapScale,
                    transformOrigin: "center center",
                    cursor: IS_CALIBRATING ? "move" : "default",
                    zIndex: SKYPIEA_CONFIG.map.zIndex
                }}
                drag={IS_CALIBRATING}
                dragMomentum={false}
                onDrag={(e, info) => setMapPos(p => ({ x: p.x + info.delta.x / scale, y: p.y + info.delta.y / scale }))}
                onPointerDown={(e) => {
                    if (!IS_CALIBRATING) return;
                    if (e.altKey) {
                        setMapScale(s => s + 0.05);
                        e.stopPropagation();
                    } else if (e.shiftKey) {
                        setMapScale(s => Math.max(0.1, s - 0.05));
                        e.stopPropagation();
                    }
                }}
            >
                {IS_CALIBRATING && (
                    <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 bg-black/90 text-yellow-400 p-3 font-mono text-sm rounded z-50 whitespace-nowrap pointer-events-none border border-yellow-500">
                        SKYPIEA MAP<br/>
                        x: {Math.round(mapPos.x)}, y: {Math.round(mapPos.y)}, scale: {mapScale.toFixed(3)}
                    </div>
                )}

                <div className="relative w-full h-full z-10">
                    <div className="absolute inset-0">
                        <video
                            src="/images/optimized/skypiea-map.mp4"
                            autoPlay
                            loop
                            muted
                            playsInline
                            className="w-full h-full object-contain opacity-100 pointer-events-none"
                        />
                    </div>
                    
                    {/* Floating Islands */}
                    {!activeIsland && (
                        <div className="absolute inset-0 z-30 pointer-events-none">
                            {FINAL_ISLANDS.map((island) => (
                                <IslandOverlay
                                    key={island.id}
                                    island={island}
                                    onEnter={enterIsland}
                                    isCalibrating={IS_CALIBRATING}
                                    parentScale={scale * mapScale}
                                />
                            ))}
                        </div>
                    )}
                </div>
            </motion.div>

            {/* 3. Going Merry */}
            {!activeIsland && (
                <motion.div
                    className="absolute bottom-12 right-12 cursor-pointer group"
                    drag={IS_CALIBRATING}
                    dragMomentum={false}
                    onDrag={(e, info) => setMerryPos(p => ({ x: p.x + info.delta.x, y: p.y + info.delta.y }))}
                    onClick={(e) => {
                        if (IS_CALIBRATING) {
                            if (e.altKey) setMerryScale(s => s + 0.05);
                            else if (e.shiftKey) setMerryScale(s => Math.max(0.1, s - 0.05));
                            return;
                        }
                        onClose();
                    }}
                    style={{
                        scale: IS_CALIBRATING ? merryScale : shipScale,
                        x: merryPos.x,
                        y: IS_CALIBRATING ? merryPos.y : shipY,
                        rotate: shipRotate,
                        zIndex: SKYPIEA_CONFIG.merry.zIndex
                    }}
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    transition={{ duration: 0.5 }}
                >
                    {IS_CALIBRATING && (
                        <div className="absolute -top-24 left-1/2 -translate-x-1/2 bg-black/90 text-yellow-400 p-3 font-mono text-sm rounded z-50 whitespace-nowrap pointer-events-none border border-yellow-500">
                            GOING MERRY<br/>
                            x: {Math.round(merryPos.x)}, y: {Math.round(merryPos.y)}, scale: {merryScale.toFixed(3)}
                        </div>
                    )}

                    <div className="relative pointer-events-none">
                        {!IS_CALIBRATING && (
                            <motion.div
                                className="absolute -top-16 right-0 bg-white/90 backdrop-blur-md px-5 py-2 rounded-full border-2 border-blue-900/20 shadow-xl opacity-80 group-hover:opacity-100 transition-all duration-500 whitespace-nowrap"
                            >
                                <span className="text-blue-900 font-serif font-black text-xs tracking-widest uppercase flex items-center gap-2">
                                    <span className="w-2 h-2 bg-blue-500 rounded-full animate-pulse" />
                                    Return to Blue Sea
                                </span>
                            </motion.div>
                        )}

                        <div className="relative w-[180px] h-[180px] group-hover:scale-110 transition-transform duration-500">
                            <Image src="/images/optimized/going-merry.webp" alt="Going Merry" fill className="object-contain drop-shadow-2xl" unoptimized />
                        </div>
                    </div>
                </motion.div>
            )}

            {/* 4. Island View Transition */}
            <AnimatePresence>
                {isTransitioning && (
                    <motion.div
                        className="absolute inset-0 z-[1000] flex items-center justify-center pointer-events-none"
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={{ opacity: 0 }}
                    >
                        {Array.from({ length: 12 }).map((_, i) => (
                            <motion.div
                                key={i}
                                className="absolute"
                                initial={{ scale: 0, opacity: 0 }}
                                animate={{ scale: 4, opacity: 0.6 }}
                                transition={{ duration: 2, ease: "easeOut" }}
                                style={{
                                    left: `${((i * 37) % 90) + 5}%`,
                                    top: `${((i * 53) % 85) + 5}%`,
                                    width: 500,
                                    height: 300
                                }}
                            >
                                <Image src="/images/cloud.png" alt="cloud" fill className="object-contain" />
                            </motion.div>
                        ))}
                    </motion.div>
                )}
            </AnimatePresence>

            {/* 5. Detailed Island Views */}
            <AnimatePresence mode="wait">
                {activeIsland && (
                    <motion.div
                        key={activeIsland}
                        className="absolute inset-0 z-[500] bg-[#fcf9f2]"
                        initial={{ opacity: 0, scale: 1.1 }}
                        animate={{ opacity: 1, scale: 1 }}
                        exit={{ opacity: 0, scale: 0.9 }}
                        transition={{ duration: 1.5 }}
                    >
                        <button
                            onClick={() => setActiveIsland(null)}
                            className="absolute top-10 right-10 z-[600] px-6 py-3 bg-white/40 backdrop-blur-md border-2 border-amber-900/20 rounded-full font-serif font-black text-amber-900 tracking-widest uppercase hover:bg-amber-900 hover:text-white transition-all duration-300 shadow-lg"
                        >
                            Back to Sky Map
                        </button>

                        <div className="w-full h-full overflow-y-auto">
                            {activeIsland === "skills" && <Zone4_Gears />}
                            {activeIsland === "challenges" && <Zone5_Challenges />}
                            {activeIsland === "philosophy" && (
                                <div className="min-h-screen flex flex-col items-center justify-center p-20 text-center">
                                    <motion.div
                                        initial={{ opacity: 0, y: 30 }}
                                        animate={{ opacity: 1, y: 0 }}
                                        className="max-w-4xl"
                                    >
                                        <h3 className="text-6xl font-serif font-black text-[#2a1e0b] mb-12 tracking-tighter italic">Philosophy of the Sky</h3>
                                        <div className="space-y-12">
                                            <p className="text-2xl font-serif text-[#4a3a1a] leading-relaxed opacity-80">
                                                "Software is not just logic. It is a vessel. A ship built to carry ideas across the digital Grand Line."
                                            </p>
                                            <p className="text-xl font-serif text-[#5c4a2a] leading-relaxed italic">
                                                I believe in clarity above complexity. Craft above speed. Curiosity above certainty. Every line of code should feel like a plank in a ship that never sinks.
                                            </p>
                                        </div>
                                    </motion.div>
                                </div>
                            )}
                            {activeIsland === "beyond" && (
                                <div className="w-full h-full flex flex-col items-center justify-center">
                                    <h3 className="text-4xl font-serif font-black text-[#2a1e0b] opacity-20 tracking-[0.4em] uppercase">Beyond the Sky Sea</h3>
                                    <p className="mt-4 text-[#5c4a2a] opacity-40 font-serif italic tracking-widest">This record remains hidden within the clouds...</p>
                                </div>
                            )}
                        </div>
                    </motion.div>
                )}
            </AnimatePresence>

        </motion.div>
    );
}

/** Lazy-loaded self-contained wrapper so PortfolioRuntime doesn't import framer-motion directly. */
export function SkypieaArchiveHost({ onClose }: { onClose: () => void }) {
    const progress = useMotionValue(100);
    useEffect(() => {
        const onKey = (e: KeyboardEvent) => {
            if (e.key === "Escape") onClose();
        };
        window.addEventListener("keydown", onKey);
        return () => window.removeEventListener("keydown", onKey);
    }, [onClose]);
    return <SkyArchive onClose={onClose} progress={progress} />;
}
