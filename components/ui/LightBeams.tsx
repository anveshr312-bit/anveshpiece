"use client";

import React from "react";
import { motion } from "framer-motion";

export default function LightBeams() {
  return (
    <div className="absolute inset-0 overflow-hidden pointer-events-none">
      {[...Array(5)].map((_, i) => (
        <motion.div
          key={i}
          className="absolute top-[-20%] w-[10vw] h-[150%] bg-gradient-to-b from-yellow-100/20 to-transparent"
          style={{
            left: `${15 + i * 20}%`,
            rotate: "-15deg",
            filter: "blur(40px)",
          }}
          animate={{
            opacity: [0.1, 0.3, 0.1],
            x: [-20, 20, -20],
          }}
          transition={{
            duration: 8 + i * 2,
            repeat: Infinity,
            ease: "easeInOut",
          }}
        />
      ))}
    </div>
  );
}
