"use client";

import React from "react";
import { motion, MotionValue, useTransform } from "framer-motion";

/**
 * KnockUpStream — Stylized vertical water eruption
 * 
 * Provides the physical ignition force for the Going Merry's ascension.
 * This is a concentrated, pressurized column of water beneath the ship,
 * NOT a fullscreen VFX sequence.
 * 
 * Timeline:
 *   0-12%   → Pressure builds (water tightens inward, foam appears)
 *   12-25%  → Explosive eruption (narrow vertical column)
 *   25-50%  → Dissipation (stream fades, atmosphere takes over)
 *   50-100% → Gone (clean atmospheric traversal)
 */

interface Props {
  progress: MotionValue<number>;
}

export default function KnockUpStream({ progress }: Props) {
  // Column height — grows explosively then dissipates
  const columnHeight = useTransform(progress, [0, 5, 10, 15, 20], ["0vh", "0vh", "80vh", "120vh", "0vh"]);
  
  // Column width — starts narrow (pressurized), widens at peak, then collapses
  const columnWidth = useTransform(progress, [0, 5, 10, 15, 20], [8, 8, 40, 60, 0]);
  
  // Opacity — invisible before trigger, peak at ignition, fades gracefully
  const columnOpacity = useTransform(progress, [0, 5, 10, 15, 18, 20], [0, 0, 0.9, 0.7, 0.2, 0]);
  
  // Vertical offset — column erupts upward from ship position
  const columnY = useTransform(progress, [0, 10, 15, 20], ["0vh", "-30vh", "-80vh", "-100vh"]);

  // Foam/turbulence at base — anticipation buildup
  const foamOpacity = useTransform(progress, [0, 3, 5, 10, 15], [0, 0.3, 0.8, 1, 0]);
  const foamScale = useTransform(progress, [0, 3, 5, 10, 15], [0.3, 0.5, 0.8, 1.5, 0]);

  // Pressure ring — expands outward from ignition point
  const ringScale = useTransform(progress, [0, 5, 8, 12], [0, 0, 0.5, 3]);
  const ringOpacity = useTransform(progress, [0, 5, 8, 10, 12], [0, 0, 0.6, 0.3, 0]);

  return (
    <div
      className="fixed pointer-events-none"
      style={{
        // Position beneath the Going Merry (right side of screen, near bottom)
        right: "18vw",
        bottom: "0",
        zIndex: 35, // Below the ship (z-40) but above waves
        width: "120px",
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "flex-end",
      }}
    >
      {/* === PRESSURE RING (Pre-ignition shockwave) === */}
      <motion.div
        className="absolute bottom-[5px]"
        style={{
          scale: ringScale,
          opacity: ringOpacity,
        }}
      >
        <div
          className="w-[100px] h-[30px] rounded-[50%] border-2 border-cyan-300/60"
          style={{
            boxShadow: "0 0 20px 8px rgba(147, 225, 255, 0.3)",
          }}
        />
      </motion.div>

      {/* === FOAM/TURBULENCE BASE (Anticipation) === */}
      <motion.div
        className="absolute bottom-0"
        style={{
          opacity: foamOpacity,
          scale: foamScale,
        }}
      >
        {/* Turbulent foam particles */}
        {[...Array(6)].map((_, i) => (
          <motion.div
            key={i}
            className="absolute rounded-full"
            style={{
              width: 6 + i * 3,
              height: 6 + i * 3,
              left: `${50 + (i % 2 === 0 ? -1 : 1) * (8 + i * 6)}%`,
              bottom: `${i * 8}px`,
              background: `radial-gradient(circle, rgba(255,255,255,${0.8 - i * 0.1}) 0%, rgba(186,230,253,${0.4 - i * 0.05}) 100%)`,
            }}
            animate={{
              y: [0, -(4 + i * 2), 0],
              x: [0, (i % 2 === 0 ? -3 : 3), 0],
              scale: [1, 1.2, 1],
            }}
            transition={{
              duration: 0.4 + i * 0.1,
              repeat: Infinity,
              ease: "easeInOut",
            }}
          />
        ))}
        
        {/* Central foam glow */}
        <div
          className="w-[60px] h-[20px] rounded-full mx-auto"
          style={{
            background: "radial-gradient(ellipse, rgba(255,255,255,0.8) 0%, rgba(186,230,253,0.3) 60%, transparent 100%)",
            filter: "blur(3px)",
          }}
        />
      </motion.div>

      {/* === MAIN WATER COLUMN (The Knock Up Stream itself) === */}
      <motion.div
        className="absolute bottom-0 overflow-hidden"
        style={{
          height: columnHeight,
          width: columnWidth,
          opacity: columnOpacity,
          y: columnY,
        }}
      >
        {/* Column body — vertical gradient simulating pressurized water */}
        <div
          className="w-full h-full relative"
          style={{
            background: `linear-gradient(to top, 
              rgba(186, 230, 253, 0.9) 0%, 
              rgba(147, 197, 253, 0.7) 20%, 
              rgba(191, 219, 254, 0.5) 50%, 
              rgba(224, 242, 254, 0.3) 80%, 
              transparent 100%)`,
            borderRadius: "4px 4px 0 0",
            boxShadow: "0 0 30px 10px rgba(147, 197, 253, 0.2), inset 0 0 20px rgba(255, 255, 255, 0.3)",
          }}
        >
          {/* Internal turbulence streaks */}
          {[...Array(4)].map((_, i) => (
            <motion.div
              key={i}
              className="absolute"
              style={{
                left: `${20 + i * 18}%`,
                width: "2px",
                height: "100%",
                background: `linear-gradient(to top, rgba(255,255,255,${0.4 + i * 0.1}) 0%, transparent 100%)`,
                opacity: 0.6,
              }}
              animate={{
                y: [0, -20, 0],
                opacity: [0.3, 0.7, 0.3],
              }}
              transition={{
                duration: 0.3 + i * 0.05,
                repeat: Infinity,
                ease: "linear",
                delay: i * 0.08,
              }}
            />
          ))}
        </div>

        {/* Spray mist at the top of the column */}
        <div
          className="absolute top-0 left-1/2 -translate-x-1/2 w-[200%] h-[40px]"
          style={{
            background: "radial-gradient(ellipse at center bottom, rgba(255,255,255,0.5) 0%, transparent 70%)",
            filter: "blur(6px)",
          }}
        />
      </motion.div>

      {/* === SIDE SPRAY (Directional water mist) === */}
      <motion.div
        className="absolute bottom-[20px]"
        style={{
          opacity: useTransform(progress, [0, 5, 8, 12, 15], [0, 0, 0.6, 0.4, 0]),
        }}
      >
        {/* Left spray */}
        <motion.div
          className="absolute w-[30px] h-[60px]"
          style={{
            left: "-30px",
            bottom: "0",
            background: "linear-gradient(to left, rgba(186,230,253,0.4) 0%, transparent 100%)",
            borderRadius: "50%",
            filter: "blur(4px)",
            transform: "rotate(-20deg)",
          }}
        />
        {/* Right spray */}
        <motion.div
          className="absolute w-[30px] h-[60px]"
          style={{
            right: "-30px",
            bottom: "0",
            background: "linear-gradient(to right, rgba(186,230,253,0.4) 0%, transparent 100%)",
            borderRadius: "50%",
            filter: "blur(4px)",
            transform: "rotate(20deg)",
          }}
        />
      </motion.div>
    </div>
  );
}
