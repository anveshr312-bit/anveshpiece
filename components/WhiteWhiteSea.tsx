"use client";

import React from "react";
import { motion, MotionValue, useTransform } from "framer-motion";

interface Props {
  progress: MotionValue<number>;
}

export default function WhiteWhiteSea({ progress }: Props) {
  // Move White-White Sea upwards as we ascend
  const seaY = useTransform(progress, [0, 100], ["0vh", "40vh"]);
  const cameraZ = useTransform(progress, [0, 100], [0, 300]);

  return (
    <motion.div
      className="absolute left-0 w-full pointer-events-none overflow-hidden"
      style={{
        top: "-30vh",
        height: "45vh",
        zIndex: 50,
        y: seaY,
        perspective: "800px",
      }}
    >
      {/* Atmospheric gradient base — soft warm glow */}
      <div className="absolute inset-0 bg-gradient-to-b from-transparent via-white/40 to-transparent -z-10" />
      
      {/* CSS Volumetric Sea Clouds */}
      <motion.div 
        className="absolute inset-0 flex items-center justify-center"
        style={{
          transformStyle: "preserve-3d",
          z: cameraZ,
        }}
      >
        {/* Layer 1: Background sea layer */}
        <div 
          className="absolute w-[150vw] h-[400px] opacity-40"
          style={{
            backgroundImage: "url('/images/cloud.webp')",
            backgroundSize: "cover",
            backgroundPosition: "center",
            transform: "translateZ(-300px) translateY(100px)",
          }}
        />
        
        {/* Layer 2: Midground fluffy clusters */}
        <div 
          className="absolute w-[100vw] h-[300px] opacity-60"
          style={{
            backgroundImage: "url('/images/cloud.webp')",
            backgroundSize: "contain",
            backgroundRepeat: "repeat-x",
            transform: "translateZ(-100px) translateY(50px)",
          }}
        />

        {/* Layer 3: Foreground sparse clouds passing by */}
        <div 
          className="absolute w-[120vw] h-[250px] opacity-30"
          style={{
            backgroundImage: "url('/images/cloud.webp')",
            backgroundSize: "contain",
            backgroundRepeat: "space",
            transform: "translateZ(100px) translateY(-20px)",
          }}
        />
      </motion.div>

      {/* Sunlight warmth at the top edge */}
      <div className="absolute inset-x-0 top-0 h-[30%] bg-gradient-to-b from-amber-50/20 to-transparent pointer-events-none" />
      
      {/* Ocean depth at the bottom edge */}
      <div className="absolute inset-x-0 bottom-0 h-[25%] bg-gradient-to-t from-sky-200/25 to-transparent pointer-events-none" />
    </motion.div>
  );
}
