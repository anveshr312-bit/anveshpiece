"use client";

import { motion } from "framer-motion";

// =============================================================================
// EASY CONFIGURATION AREA
// =============================================================================
const WAVES = [
  {
    id: "wave-back",
    src: "/images/wave3.svg",
    opacity: 0.4,
    bottom: "-10px",
    left: "0",
    width: "1200vw", // Extended beyond the end
    duration: 12,
    zIndex: 10,
  },
  {
    id: "wave-mid",
    src: "/images/wave2.svg",
    opacity: 0.6,
    bottom: "-20px",
    left: "0",
    width: "1200vw", // Extended beyond the end
    duration: 10,
    zIndex: 20,
  },
  {
    id: "wave-front",
    src: "/images/wave1.svg",
    opacity: 0.9,
    bottom: "-30px",
    left: "0",
    width: "1200vw", // Extended beyond the end
    duration: 8,
    zIndex: 30,
  },
];
// =============================================================================

export default function SharedWaves() {
  return (
    <div className="fixed bottom-0 left-0 w-full h-32 md:h-48 pointer-events-none z-30">
      {WAVES.map((wave) => (
        <motion.div
          key={wave.id}
          className="absolute h-full"
          style={{ 
            width: wave.width,
            bottom: wave.bottom, 
            left: wave.left, 
            opacity: wave.opacity,
            zIndex: wave.zIndex 
          }}
          animate={{ x: ["0%", "-50%"] }}
          transition={{ duration: wave.duration, repeat: Infinity, ease: "linear" }}
        >
          <img src={wave.src} className="w-full h-full object-cover" alt="" />
        </motion.div>
      ))}
    </div>
  );
}
