"use client";

import React from "react";
import { motion, MotionValue, useTransform } from "framer-motion";

interface Props {
  progress: MotionValue<number>;
}

export default function SkypieaGate({ progress }: Props) {
  // Gate appears far in the distance, then physically passes through the camera (z > 1000)
  const gateZ = useTransform(progress, [50, 100], [-2000, 1500]);
  
  // The typography dissolves entirely before the gate clips the screen
  const textOpacity = useTransform(progress, [60, 75, 85], [0, 0.8, 0]);
  const textBlur = useTransform(progress, [60, 75, 85], ["blur(12px)", "blur(2px)", "blur(30px)"]);
  
  // Gate silhouette remains slightly longer before clipping
  const gateOpacity = useTransform(progress, [55, 75, 95, 100], [0, 0.6, 0.6, 0]);

  return (
    <motion.div
      className="absolute inset-0 pointer-events-none flex items-center justify-center"
      style={{
        zIndex: 60,
        perspective: "800px",
        transformStyle: "preserve-3d",
      }}
    >
      <motion.div
        className="relative flex flex-col items-center justify-center"
        style={{
          z: gateZ,
          opacity: gateOpacity,
          transformStyle: "preserve-3d",
        }}
      >
        {/* Physical Gate Structure Silhouette (Subtle, ancient, atmospheric) */}
        <div className="absolute w-[1200px] h-[800px] border-t border-amber-100/10 rounded-t-[500px] flex items-end justify-center pb-32">
            {/* Subtle base line */}
            <div className="w-[800px] h-[1px] bg-gradient-to-r from-transparent via-amber-100/10 to-transparent" />
        </div>
        
        {/* Dissolving Typography (Smaller, more elegant) */}
        <motion.div
          className="text-center translate-y-[-50px]"
          style={{
            opacity: textOpacity,
            filter: textBlur,
            transformStyle: "preserve-3d",
          }}
        >
          <h1 className="text-4xl md:text-5xl font-serif text-white/90 tracking-[0.4em] uppercase" style={{ textShadow: "0 0 40px rgba(255, 255, 255, 0.5), 0 0 80px rgba(251, 191, 36, 0.2)" }}>
            Skypiea
          </h1>
          <p className="mt-4 text-lg md:text-xl font-serif text-amber-100/60 tracking-[0.6em] uppercase italic font-light">
            Land of God
          </p>
        </motion.div>
        
        {/* Atmospheric cloud layer wrapping the gate */}
        <div 
          className="absolute w-[150vw] h-[600px] opacity-20 mix-blend-screen"
          style={{
            backgroundImage: "url('/images/cloud.webp')",
            backgroundSize: "cover",
            backgroundPosition: "center",
            transform: "translateZ(100px) translateY(100px)",
          }}
        />

        {/* Subtle godly rays originating from the gate */}
        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[1500px] h-[1500px] bg-[radial-gradient(circle,rgba(251,191,36,0.03)_0%,transparent_50%)] -z-10" />
      </motion.div>
    </motion.div>
  );
}
