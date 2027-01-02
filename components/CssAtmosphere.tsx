"use client";

import React, { useEffect, useState } from "react";
import { motion, MotionValue, useTransform, useAnimation } from "framer-motion";

interface Props {
  progress: MotionValue<number>;
}

// Generate static random edge clouds so they don't jump on re-render
const CLOUD_COUNT = 12; // Extremely sparse
const cloudData = Array.from({ length: CLOUD_COUNT }).map((_, i) => {
  const isLeft = Math.random() > 0.5;
  // Push heavily to the extreme edges to leave a massive central corridor
  const xOffset = isLeft ? -50 - Math.random() * 30 : 50 + Math.random() * 30;
  
  // Spread them very deep into the Z-axis for a long traversal
  const zOffset = -500 - Math.random() * 2500; 
  
  const scale = 3 + Math.random() * 5;
  const rotate = Math.random() * 360;
  const opacity = 0.1 + Math.random() * 0.2; // Soft, atmospheric
  const yOffset = -30 + Math.random() * 60;

  return { x: xOffset, y: yOffset, z: zOffset, scale, rotate, opacity };
});

// A couple of soft clouds that very slightly intersect the center for depth perception
const foregroundCrossClouds = [
  { x: -10, y: 10, z: -1200, scale: 6, opacity: 0.08, rotate: 45 },
  { x: 15, y: -20, z: -2200, scale: 8, opacity: 0.05, rotate: 120 }
];

export default function CssAtmosphere({ progress }: Props) {
  // Map ascension progress (0 -> 100) to a massive camera Z movement (0 -> 3000)
  // This physically moves the "camera" forward through a massive open space
  const cameraZ = useTransform(progress, [0, 100], [0, 3000]);
  
  // Subtle upward tilt as we ascend
  const cameraRotateX = useTransform(progress, [0, 100], [0, 15]);

  const driftControls = useAnimation();

  useEffect(() => {
    // Very slow, subconscious continuous drift for the entire atmospheric container
    driftControls.start({
      y: [0, -15, 0],
      rotateY: [0, 2, 0, -2, 0],
      transition: {
        duration: 30,
        repeat: Infinity,
        ease: "linear"
      }
    });
  }, [driftControls]);

  return (
    <div className="fixed inset-0 pointer-events-none z-[10] overflow-hidden"
         style={{ perspective: "1000px" }}>
      
      {/* 3D World Container */}
      <motion.div
        className="w-full h-full"
        animate={driftControls}
        style={{
          transformStyle: "preserve-3d",
          z: cameraZ,
          rotateX: cameraRotateX,
        }}
      >
        {/* Sky gradient background that fades in */}
        <motion.div 
          className="absolute inset-0 -z-50"
          style={{
            opacity: useTransform(progress, [10, 30], [0, 1]),
            background: "linear-gradient(to top, #87ceeb 0%, #1e3c72 100%)",
            transform: "translateZ(-3500px) scale(5)"
          }}
        />

        {/* Edge Volumetric Clouds */}
        {[...cloudData, ...foregroundCrossClouds].map((cloud, i) => (
          <motion.div
            key={i}
            className="absolute top-1/2 left-1/2 -ml-[250px] -mt-[150px] w-[500px] h-[300px]"
            style={{
              x: `${cloud.x}vw`,
              y: `${cloud.y}vh`,
              z: cloud.z,
              rotate: cloud.rotate,
              scale: cloud.scale,
              opacity: cloud.opacity,
              backgroundImage: "url('/images/cloud.webp')",
              backgroundSize: "contain",
              backgroundRepeat: "no-repeat",
              backgroundPosition: "center",
              transformStyle: "preserve-3d",
            }}
          />
        ))}

      </motion.div>
    </div>
  );
}
