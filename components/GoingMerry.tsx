"use client";

import React, { useState } from "react";
import { useScrollController } from "./ScrollController";
import { motion, AnimatePresence, MotionValue, useTransform } from "framer-motion";
import Image from "next/image";

// ═══ COMPONENT CONFIGURATION ═══
const CONFIG = {
    position: {
        x_vw: 86.46, // Initial X position in viewport width
        y_px: 50,     // Initial Y position in pixels from bottom
        z_index: 9999    // Temporary aggressive z-index to debug click blocking
    },
    size: {
        width_px: 180,
        height_px: 180,
        scale: 0.40
    },
    visuals: {
        opacity: 1.0, // Visible click trigger for Knock Up Stream.
        rotation_deg: 0 // Base rotation
    }
};

interface Props {
    onClick: () => void;
    progress: MotionValue<number>;
}

export default function GoingMerry({ onClick, progress }: Props) {
    const { scrollProgressMV } = useScrollController();
    const [isHovered, setIsHovered] = useState(false);

    // Positioned relative to scroll progress
    const currentX = useTransform(scrollProgressMV, (p) => `${CONFIG.position.x_vw - (p * 500)}vw`);

    // ═══ LAUNCH PHYSICS ═══
    // 0-15%:  AUTOMATED BURST — explosive launch
    //         Anticipation dip at 5-8%, massive stretch and upward acceleration by 15%
    // 15-100%: SCROLL TRAVERSAL — ship floats upward through the clouds
    
    // Vertical position
    const shipY = useTransform(
      progress, 
      [0,   5,   8,   15,   100], 
      ["0vh", "8vh", "6vh", "-250vh", "-450vh"]
    );
    
    // Rotation — subtle, reinforces vertical thrust direction
    const shipRotate = useTransform(
      progress, 
      [0,  5,   8,    15,   100], 
      [0,  4,   3,    -8,   -4]
    );
    
    // Scale — squash during anticipation, stretch during burst
    const shipScale = useTransform(
      progress, 
      [0,   5,   8,    15,   30,   100], 
      [1,   0.85, 0.9, 1.15, 1.0,  0.95]
    );
    
    // Vertical stretch/squash for physical weight feeling
    const shipScaleY = useTransform(
      progress,
      [0,   5,    8,    15,   30,   100],
      [1,   0.85, 0.95, 1.25, 1.05, 1]
    );

    return (
        <motion.div
            className="fixed pointer-events-auto select-none"
            style={{ 
                zIndex: CONFIG.position.z_index,
                opacity: CONFIG.visuals.opacity,
                left: currentX,
                bottom: `${CONFIG.position.y_px}px`,
                transform: `scale(${CONFIG.size.scale}) rotate(${CONFIG.visuals.rotation_deg}deg)`,
                touchAction: "none"
            }}
        >
            {/* Travel Prompt */}
            <AnimatePresence>
                {isHovered && (
                    <motion.div
                        initial={{ opacity: 0, y: 10, scale: 0.9 }}
                        animate={{ opacity: 1, y: -40, scale: 1 }}
                        exit={{ opacity: 0, y: 10, scale: 0.9 }}
                        className="absolute left-1/2 -translate-x-1/2 whitespace-nowrap pointer-events-none"
                    >
                        <div className="px-4 py-2 bg-amber-50/90 border-2 border-amber-900/30 rounded-lg shadow-xl backdrop-blur-sm">
                            <span className="text-amber-900 font-serif font-bold text-sm tracking-widest uppercase">
                                Ride the Knock Up Stream
                            </span>
                        </div>
                        <div className="w-0 h-0 border-l-[8px] border-l-transparent border-r-[8px] border-r-transparent border-t-[8px] border-t-amber-900/30 mx-auto mt-[-2px]" />
                    </motion.div>
                )}
            </AnimatePresence>

            {/* Launch Wrapper */}
            <motion.div style={{ y: shipY, rotate: shipRotate, scale: shipScale, scaleY: shipScaleY }}>
                {/* Idle Animation Wrapper */}
                <motion.div
                    className="relative cursor-pointer"
                    style={{ width: `${CONFIG.size.width_px}px`, height: `${CONFIG.size.height_px}px` }}
                    onMouseEnter={() => setIsHovered(true)}
                    onMouseLeave={() => setIsHovered(false)}
                    onClick={onClick}
                    animate={{ 
                        y: [0, -10, 0], 
                        rotate: [-1, 2, -1],
                    }}
                    transition={{ 
                        duration: 6, 
                        repeat: Infinity, 
                        ease: "easeInOut" 
                    }}
                >
                    <Image
                        src="/images/going_merry.webp"
                        alt="Going Merry"
                        fill
                        className="object-contain drop-shadow-2xl"
                        priority
                    />
                </motion.div>
            </motion.div>

            {/* Ocean Interaction Glow */}
            <motion.div
                className="absolute inset-0 bg-blue-400/20 blur-2xl rounded-full -z-10"
                animate={{ scale: isHovered ? 1.5 : 1, opacity: isHovered ? 0.6 : 0.3 }}
            />
        </motion.div>
    );
}
