"use client";
import type { TargetAndTransition } from "framer-motion";
import React, { useState, useEffect } from "react";
import { motion, useMotionValue, AnimatePresence } from "framer-motion";
import Image from "next/image";

// --- Data Structure ---
const gears = [
    {
        id: "GEAR 1",
        name: "Open-Mindedness",
        desc: "I actively seek feedback, consider alternative approaches, and adapt quickly when a better solution emerges.",
        image: "/images/gear 1.webp",
        color: "from-blue-500 to-cyan-400",
        shadowColor: "#38bdf8",
        accent: "#0369a1",
    },
    {
        id: "GEAR 2",
        name: "Empathy",
        desc: "I try to understand users, teammates, and stakeholders before jumping to solutions, leading to more thoughtful and human-centered decisions.",
        image: "/images/gear 2.webp",
        color: "from-red-500 to-pink-600",
        shadowColor: "#fb7185",
        accent: "#be123c",
    },
    {
        id: "GEAR 3",
        name: "Loyalty",
        desc: "I value consistency and responsibility, staying committed to the team and the work even when challenges slow things down.",
        image: "/images/gear 3.webp",
        color: "from-orange-500 to-yellow-500",
        shadowColor: "#f97316",
        accent: "#b45309",
    },
    {
        id: "GEAR 4",
        name: "Creativity",
        desc: "I use creativity to simplify complex ideas, design engaging interfaces, and approach problems from unconventional angles.",
        image: "/images/gear 4.webp",
        color: "from-purple-600 to-indigo-600",
        shadowColor: "#7c3aed",
        accent: "#6d28d9",
    },
    {
        id: "GEAR 5",
        name: "Freedom",
        desc: "I value autonomy and ownership, taking responsibility for my work while aligning with the goals and values of the team.",
        image: "/images/gear 5.webp",
        color: "from-white to-yellow-200",
        shadowColor: "#fff9c4",
        accent: "#f59e0b",
        textColor: "text-black",
    },
];

// --- Animation Variants ---
const cardVariants = {
    hidden: { opacity: 0, y: 40, scale: 0.96 },
    visible: (i: number) => ({
        opacity: 1,
        y: 0,
        scale: 1,
        transition: {
            delay: [0, 0.08, 0.20, 0.32, 0.44][i],
            type: "spring" as const,
            stiffness: 120,
            damping: 16,
        },
    }),
};

// --- VFX Components ---

const Gear1Wind = () => (
    <div className="absolute inset-[-50%] -z-10 overflow-visible pointer-events-none mix-blend-screen">
        <motion.div
            className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[200%] h-[200%] opacity-80"
            animate={{ x: [-20, 20, -20], rotate: [0, 2, -2, 0] }}
            transition={{ duration: 4, repeat: Infinity, ease: "easeInOut" }}
        >
            <Image src="/images/zone4/vfx_wind_streak.svg" alt="wind" fill className="object-contain" />
        </motion.div>
    </div>
);

const Gear2Steam = () => (
    <div className="absolute inset-[-80px] -z-20 overflow-visible pointer-events-none">
        {[...Array(6)].map((_, i) => (
            <motion.div
                key={i}
                className="absolute bottom-0 left-1/2 w-24 h-48 origin-bottom"
                initial={{ opacity: 0, y: 20, scale: 0.2 }}
                animate={{
                    opacity: [0, 0.9, 0], // Higher opacity
                    y: -350, // Go much higher
                    scale: [0.4, 3],
                    x: Math.sin(i * 132) * 60
                }}
                transition={{
                    duration: 1 + Math.random(),
                    repeat: Infinity,
                    delay: Math.random() * 0.5, // Faster generation
                    ease: "easeOut"
                }}
                style={{ marginLeft: (i - 6) * 15 }}
            >
                <Image src="/images/zone4/vfx_steam_puff.svg" alt="steam" fill className="object-contain opacity-80" />
            </motion.div>
        ))}
    </div>
);

const Gear3Impact = () => (
    <div className="absolute inset-[-40%] -z-10 flex items-center justify-center pointer-events-none overflow-visible">
        <motion.div
            className="absolute w-[100%] h-[100%] rounded-full bg-orange-600/30 blur-2xl"
            initial={{ scale: 0.8, opacity: 0 }}
            animate={{ scale: [0.9, 1.4, 1.2], opacity: [0.4, 0.1, 0] }}
            transition={{ duration: 2, repeat: Infinity, ease: "easeOut" }}
        />
        <motion.div
            className="absolute w-[90%] h-[90%] rounded-full border-4 border-orange-500/40"
            initial={{ scale: 0.8, opacity: 0 }}
            animate={{ scale: 1.5, opacity: [0.6, 0] }}
            transition={{ duration: 1.5, repeat: Infinity, ease: "easeOut", delay: 0.5 }}
        />
    </div>
);

const Gear4Aura = () => (
    <div className="absolute inset-[-50%] -z-10 flex items-center justify-center pointer-events-none overflow-visible">
        <motion.div
            className="w-[160%] h-[160%] relative"
            animate={{ rotate: 360 }}
            transition={{ duration: 8, repeat: Infinity, ease: "linear" }}
        >
            <Image src="/images/zone4/vfx_ring_aura.svg" alt="aura" fill className="object-contain opacity-90 drop-shadow-[0_0_10px_rgba(124,58,237,0.8)]" />
        </motion.div>
        <motion.div
            className="w-[130%] h-[130%] absolute"
            animate={{ rotate: -360, scale: [1, 1.1, 1] }}
            transition={{
                rotate: { duration: 12, repeat: Infinity, ease: "linear" },
                scale: { duration: 2, repeat: Infinity, ease: "easeInOut" }
            }}
        >
            <Image src="/images/zone4/vfx_ring_aura.svg" alt="aura" fill className="object-contain opacity-60 mix-blend-screen" />
        </motion.div>
    </div>
);

const Gear5GodMode = () => (
    <div className="absolute inset-[-50%] z-0 pointer-events-none overflow-visible">
        {/* Rainbow/Holographic Glow - GREEN REMOVED */}
        <motion.div
            className="absolute inset-0 bg-gradient-to-tr from-purple-500/20 via-white/40 to-yellow-300/20 blur-3xl rounded-full"
            animate={{
                scale: [1, 1.2, 1],
                rotate: [0, 180, 360],
                opacity: [0.3, 0.6, 0.3]
            }}
            transition={{ duration: 4, repeat: Infinity, ease: "easeInOut" }}
        />
        {[...Array(6)].map((_, i) => (
            <motion.div
                key={i}
                className="absolute w-10 h-10"
                style={{
                    top: `${Math.random() * 100}%`,
                    left: `${Math.random() * 100}%`
                }}
                animate={{
                    scale: [0, 1.5, 0],
                    opacity: [0, 1, 0],
                    rotate: [0, 360]
                }}
                transition={{
                    duration: 1.5,
                    repeat: Infinity,
                    delay: Math.random() * 2
                }}
            >
                <Image src="/images/zone4/vfx_sparkle.svg" alt="sparkle" fill className="object-contain drop-shadow-[0_0_8px_white]" />
            </motion.div>
        ))}
    </div>
);


export default function Zone4_Gears() {
    const [activeGear, setActiveGear] = useState<string | null>(null);

    // --- Advanced Hover Animations ---
    const getHoverAnimation = (id: string): TargetAndTransition => {
        switch (id) {
            case "GEAR 1":
                return { y: -15, scale: 1.05, rotate: 1 };
            case "GEAR 2":
                // Angry vibration
                return {
                    y: -10,
                    scale: 1.05,
                    x: [0, -3, 3, -2, 2, 0],
                    transition: { x: { repeat: Infinity, duration: 0.15 } }
                };
            case "GEAR 3":
                // Balloon Inflation (Pop up and settle) - FIXED ARRAY ERROR
                return {
                    y: -20,
                    scale: 1.15,
                    transition: {
                        scale: { type: "spring" as const, stiffness: 260, damping: 10 },
                        y: { duration: 0.3 }
                    }
                };
            case "GEAR 4":
                // Bouncing Ball (Heavy Rhythm)
                return {
                    y: [0, -60, 0],
                    scale: [1.05, 0.95, 1.05], // Squash at bottom, stretch at top
                    transition: {
                        y: { repeat: Infinity, duration: 1.2, ease: "easeInOut" },
                        scale: { repeat: Infinity, duration: 1.2, ease: "easeInOut" }
                    }
                };
            case "GEAR 5":
                // God Mode / Reality Break (Requested Animation)
                return {
                    y: -40,
                    scale: 1.15,
                    rotate: [0, 5, -5, 0],
                    rotateY: [0, 15, -15, 0],
                    filter: "brightness(1.3) drop-shadow(0 0 15px rgba(255,255,255,0.5))",
                    transition: {
                        rotate: { repeat: Infinity, duration: 4 },
                        rotateY: { repeat: Infinity, duration: 3 }
                    }
                };
            default: return { y: -10, scale: 1.05 };
        }
    };

    // Screen Shake Effect for Gear 4
    const shakeX = useMotionValue(0);
    const shakeY = useMotionValue(0);

    useEffect(() => {
        if (activeGear === "GEAR 4") {
            // Initial thud
            const thud = () => {
                shakeY.set(6); // Drop screen
                setTimeout(() => shakeY.set(-4), 50); // Rebound up
                setTimeout(() => shakeY.set(0), 100); // Settle
            };

            thud(); // Immediate impact

            // Rhythmic loop
            const interval = setInterval(thud, 800); // Match new bounce duration
            return () => clearInterval(interval);
        }
    }, [activeGear, shakeY]);


    return (
        <div
            className="w-full h-full flex flex-col items-center justify-start pt-12 overflow-hidden"
        >
            {/* Screen Shake Wrapper */}
            <motion.div className="relative w-full h-full will-change-transform" style={{ x: shakeX, y: shakeY }}>
                
                {/* Dynamic Gear Overlay (Tint) */}
                <motion.div
                    className="absolute inset-0 z-40 pointer-events-none transition-colors duration-500"
                    animate={{
                        background: activeGear
                            ? `radial-gradient(circle at 50% 40%, ${gears.find(g => g.id === activeGear)?.shadowColor}40 0%, rgba(0,0,0,0) 60%)`
                            : "transparent",
                    }}
                />

                <div className="container mx-auto px-4 relative z-50 flex flex-col items-center h-full">

                    {/* --- Header --- */}
                    <motion.div
                        initial={{ opacity: 0, y: 20 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ duration: 0.8 }}
                        className="mb-8 text-center relative"
                    >
                        <h2 className="text-4xl md:text-5xl font-black text-white drop-shadow-lg mb-2 tracking-tighter relative overflow-hidden">
                            EVOLUTION
                        </h2>
                        <p className="text-white/90 text-sm max-w-lg mx-auto font-medium drop-shadow-md">
                            How my mindset and strengths shape the way I work.
                        </p>
                    </motion.div>

                    {/* --- Cards Container --- */}
                    <div
                        className="flex flex-col md:flex-row flex-nowrap justify-center items-center gap-4 w-full h-auto md:h-[350px] !overflow-visible perspective-1000"
                    >
                        {gears.map((gear, index) => (
                            <motion.div
                                key={gear.id}
                                custom={index}
                                variants={cardVariants}
                                initial="hidden"
                                animate="visible"
                                onHoverStart={() => setActiveGear(gear.id)}
                                onHoverEnd={() => setActiveGear(null)}
                                whileHover={getHoverAnimation(gear.id)}
                                className={`relative group cursor-pointer transition-all duration-500 ease-out will-change-[flex-grow] min-w-0 !overflow-visible ${activeGear === gear.id
                                    ? "w-full md:w-auto md:flex-[2.5] z-50"
                                    : "w-full md:w-auto md:flex-1 opacity-90 grayscale hover:grayscale-0 hover:opacity-100"
                                    } h-[100px] md:h-full`}
                            >
                                {/* VFX Layers */}
                                {activeGear === gear.id && (
                                    <>
                                        {gear.id === "GEAR 1" && <Gear1Wind />}
                                        {gear.id === "GEAR 2" && <Gear2Steam />}
                                        {gear.id === "GEAR 3" && <Gear3Impact />}
                                        {gear.id === "GEAR 4" && <Gear4Aura />}
                                        {gear.id === "GEAR 5" && <Gear5GodMode />}
                                    </>
                                )}

                                {/* Main Card Content */}
                                <div className="relative z-10 w-full h-full rounded-xl overflow-hidden bg-white/5 backdrop-blur-md border border-white/10 shadow-xl group-hover:shadow-2xl transition-shadow duration-300">
                                    {/* Card Background Gradient */}
                                    <div className={`absolute inset-0 bg-gradient-to-b ${gear.color} opacity-10 group-hover:opacity-30 transition-opacity duration-300`} />

                                    {/* Image */}
                                    <motion.div
                                        className="absolute inset-0 flex items-center justify-center p-4 transition-all duration-500 group-hover:pb-20 overflow-hidden z-10"
                                        animate={activeGear === gear.id ? { scale: 1.06 } : { scale: 1 }}
                                    >
                                        <Image
                                            src={gear.image}
                                            alt={gear.name}
                                            width={200}
                                            height={300}
                                            className="object-contain w-full h-full drop-shadow-xl"
                                        />
                                    </motion.div>

                                    {/* Content Overlay */}
                                    <div className="absolute bottom-0 left-0 right-0 p-4 bg-gradient-to-t from-black/90 via-black/60 to-transparent pt-12 z-20 flex flex-col justify-end translate-y-4 group-hover:translate-y-0 transition-transform duration-300">
                                        <h3 className={`text-xl font-black italic mb-1 truncate ${gear.id === "GEAR 5" ? "text-yellow-400" : "text-white/90"}`}>
                                            {gear.id}
                                        </h3>
                                        <h4 className="text-sm font-bold text-white mb-1 truncate opacity-80 group-hover:opacity-100 transition-opacity">{gear.name}</h4>

                                        {/* Description */}
                                        <div className="grid grid-rows-[0fr] group-hover:grid-rows-[1fr] transition-all duration-500 ease-out">
                                            <p className="overflow-hidden text-[10px] text-gray-200 leading-snug opacity-0 group-hover:opacity-100 transition-opacity duration-500 delay-100">
                                                {gear.desc}
                                            </p>
                                        </div>
                                    </div>
                                </div>
                            </motion.div>
                        ))}
                    </div>
                </div>
            </motion.div>
        </div>
    );
}
