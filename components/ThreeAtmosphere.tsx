"use client";

import React, { Suspense } from "react";
import { Canvas } from "@react-three/fiber";
import { MotionValue } from "framer-motion";
import ThreeVolumetricClouds from "./ThreeVolumetricClouds";

interface Props {
  progress: MotionValue<number>;
}

export default function ThreeAtmosphere({ progress }: Props) {
  return (
    <div className="fixed inset-0 pointer-events-none z-[10]">
      <Canvas camera={{ position: [0, 0, 15], fov: 60 }}>
        <Suspense fallback={null}>
          <ambientLight intensity={1} />
          
          {/* Deep layer: Start very deep, scroll speed is moderate */}
          <ThreeVolumetricClouds progress={progress} initialZ={-40} scrollSpeedZ={30} />
          
          {/* Mid layer: Closer, faster scroll speed to create parallax */}
          <ThreeVolumetricClouds progress={progress} initialZ={-15} scrollSpeedZ={40} />
          
          {/* Foreground layer: Starts close, flies past camera quickly */}
          <ThreeVolumetricClouds progress={progress} initialZ={0} scrollSpeedZ={60} />
        </Suspense>
      </Canvas>
    </div>
  );
}
