// components/zones/Zone3_Poneglyphs.tsx
"use client";

import { useState, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import PoneglyphScene from "../3d/PoneglyphScene";
import { X, Sparkles, Activity, ShieldAlert, Cpu } from "lucide-react";
import DecipherText from "../ui/DecipherText";
import FogAnimation from "../ui/FogAnimation";
import DustParticles from "../ui/DustParticles";
import LightBeams from "../ui/LightBeams";

const poneglyphs = [
    {
        title: "I. Foundations",
        tag: "Memory Fragment",
        content: "I started my journey with a simple curiosity. The fundamentals of the web became my canvas. I learned to build, then I learned to think. The stone is worn, but the core is solid.",
        color: "text-red-400",
        bg: "bg-red-500/5",
        icon: ShieldAlert,
        atmosphere: "calm"
    },
    {
        title: "II. Creativity",
        tag: "Philosophy Archive",
        content: "Design is not just how it looks, but how it feels. I discovered the power of storytelling through motion and interactive art. Every pixel carries a purpose, every animation a breath.",
        color: "text-purple-400",
        bg: "bg-purple-500/5",
        icon: Sparkles,
        atmosphere: "experimental"
    },
    {
        title: "III. Skills",
        tag: "Evolution Stage",
        content: "Frontend engineering is a discipline of precision and performance. Every component is a gear in a larger system of scientific expression. React, Three.js, and logic are my tools of war.",
        color: "text-cyan-400",
        bg: "bg-cyan-500/5",
        icon: Cpu,
        atmosphere: "technical"
    },
    {
        title: "IV. The Future",
        tag: "Uncharted Record",
        content: "The horizon is wide. The next island is not yet on the map... [FRAGMENTED DATA] ... mastery is the goal ... [TRANSLATION ERROR] ... the journey never truly ends.",
        color: "text-amber-200/40",
        bg: "bg-amber-500/5",
        icon: Activity,
        atmosphere: "mysterious",
        fragmented: true
    }
];

export default function Zone3_Poneglyphs() {
    const [selectedIndex, setSelectedIndex] = useState<number | null>(null);
    const [hoveredIndex, setHoveredIndex] = useState<number | null>(null);

    // Audio placeholders (to be expanded by user)
    const playResonance = () => {
        // console.log("Ancient Stone Resonance...");
    };

    const handleSelect = (index: number | null) => {
        setSelectedIndex(index);
        if (index !== null) playResonance();
    };

    return (
        <section className="h-screen w-screen flex-shrink-0 relative flex items-center justify-center overflow-hidden bg-[#083e57]">
            
            {/* --- ATMOSPHERIC LAYERS --- */}
            <div className="absolute inset-0 pointer-events-none opacity-30">
                <FogAnimation />
            </div>
            <div className="absolute inset-0 pointer-events-none opacity-20">
                <DustParticles />
            </div>
            
            <AnimatePresence>
                {selectedIndex === null && (
                    <motion.div
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={{ opacity: 0 }}
                        className="absolute top-20 left-1/2 -translate-x-1/2 text-center z-20 pointer-events-none"
                    >
                        <h2 className="text-sm uppercase tracking-[0.4em] text-cyan-400/60 font-black mb-2">Voyage Log: Archive 003</h2>
                        <h1 className="text-4xl md:text-6xl font-serif text-white/90 italic tracking-tight">The Poneglyph Records</h1>
                        <p className="text-blue-200/30 text-xs mt-4 uppercase tracking-[0.2em] font-sans">Click a stone to decipher its memory</p>
                    </motion.div>
                )}
            </AnimatePresence>

            {/* --- 3D INTERACTION --- */}
            <div className="absolute inset-0 z-10">
                <PoneglyphScene 
                    onSelect={handleSelect} 
                    selectedIndex={selectedIndex} 
                    onHover={setHoveredIndex}
                />
            </div>

            {/* --- HOVER LABEL --- */}
            <AnimatePresence>
                {selectedIndex === null && hoveredIndex !== null && (
                    <motion.div
                        initial={{ opacity: 0, y: 10 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -10 }}
                        className="absolute bottom-20 left-1/2 -translate-x-1/2 z-20 pointer-events-none bg-black/40 backdrop-blur-md px-6 py-2 rounded-full border border-white/10"
                    >
                        <span className={`text-xl font-heading font-bold ${poneglyphs[hoveredIndex].color} tracking-widest`}>
                            {poneglyphs[hoveredIndex].title}
                        </span>
                    </motion.div>
                )}
            </AnimatePresence>

            {/* --- DECIPHER PANEL (EGGHEAD STYLE) --- */}
            <AnimatePresence>
                {selectedIndex !== null && (
                    <motion.div
                        initial={{ opacity: 0, x: 100, scale: 0.95 }}
                        animate={{ opacity: 1, x: 0, scale: 1 }}
                        exit={{ opacity: 0, x: 50, scale: 0.95 }}
                        transition={{ type: "spring", stiffness: 100, damping: 20 }}
                        className="absolute right-8 md:right-16 top-1/2 -translate-y-1/2 w-full max-w-md z-30 pointer-events-none"
                    >
                        <div className="pointer-events-auto p-8 md:p-10 relative overflow-hidden backdrop-blur-3xl bg-white/5 border-4 border-white/10 rounded-[3rem] shadow-[0_40px_100px_rgba(0,0,0,0.5)]">
                            
                            {/* Animated Background Pulse */}
                            <div className={`absolute inset-0 ${poneglyphs[selectedIndex].bg} animate-pulse`} />
                            <div className="absolute inset-0 bg-gradient-to-br from-white/5 via-transparent to-black/20 pointer-events-none" />

                            <button
                                onClick={() => handleSelect(null)}
                                className="absolute top-6 right-8 text-white/30 hover:text-white transition-colors z-20"
                            >
                                <X size={24} />
                            </button>

                            <div className="relative z-10">
                                <div className="flex items-center gap-3 mb-6">
                                    <div className={`p-2 rounded-xl bg-white/5 border border-white/10 ${poneglyphs[selectedIndex].color}`}>
                                        {(() => {
                                            const Icon = poneglyphs[selectedIndex].icon;
                                            return <Icon size={20} />;
                                        })()}
                                    </div>
                                    <div className="flex flex-col">
                                        <span className="text-[10px] uppercase tracking-[0.3em] text-white/40 font-black">
                                            {poneglyphs[selectedIndex].tag}
                                        </span>
                                        <h3 className={`text-2xl md:text-3xl font-heading font-bold tracking-widest ${poneglyphs[selectedIndex].color}`}>
                                            {poneglyphs[selectedIndex].title}
                                        </h3>
                                    </div>
                                </div>

                                <div className="text-base md:text-lg font-serif text-white/80 leading-relaxed min-h-[120px]">
                                    <DecipherText 
                                        text={poneglyphs[selectedIndex].content}
                                        revealSpeed={poneglyphs[selectedIndex].fragmented ? 100 : 25}
                                        startDelay={400}
                                        className={poneglyphs[selectedIndex].fragmented ? "opacity-60 italic" : ""}
                                    />
                                </div>

                                {poneglyphs[selectedIndex].fragmented && (
                                    <motion.div 
                                        animate={{ opacity: [0.2, 0.5, 0.2] }}
                                        transition={{ repeat: Infinity, duration: 2 }}
                                        className="mt-6 p-4 bg-red-900/20 border border-red-500/20 rounded-2xl text-[10px] font-mono text-red-400 uppercase tracking-widest"
                                    >
                                        [ System Warning: Logic Core Unstable / Destination Unknown ]
                                    </motion.div>
                                )}
                            </div>
                        </div>
                    </motion.div>
                )}
            </AnimatePresence>

        </section>
    );
}
