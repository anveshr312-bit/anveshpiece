"use client";

import React from "react";
import { motion, type Variants } from "framer-motion";
import { useScrollController } from "../ScrollController";
import { PoneglyphStone, usePoneglyphs } from "../PoneglyphSystem";
import CloudField from "../ui/CloudField";

const childVariants: Variants = {
  hidden: { opacity: 0, x: -30 },
  visible: (i: number) => ({
    opacity: 1,
    x: 0,
    transition: { delay: i * 0.15, duration: 0.8, ease: [0.25, 0.1, 0.25, 1] },
  }),
};

export default function Zone0_Hero() {
  const { scrollToZone } = useScrollController();

  return (
    <section
      id="zone-0"
      className="w-screen h-screen flex-shrink-0 relative flex items-center overflow-hidden bg-transparent z-[50] pointer-events-none"
    >
      {/* ═══ 40/60 EDITORIAL CONTENT (Left-Aligned) ═══ */}
      <div className="relative z-20 w-full h-full container mx-auto px-8 md:px-16 flex items-center">
        
        <div 
          className="w-full md:w-[45%] flex flex-col items-start pt-20 pointer-events-auto"
          style={{
            padding: "2.5rem",
            borderRadius: "1.5rem",
            backgroundColor: "rgba(255, 255, 255, 0.45)",
            backdropFilter: "blur(16px)",
            WebkitBackdropFilter: "blur(16px)",
            boxShadow: "0 8px 32px rgba(0,0,0,0.2)",
            border: "1px solid rgba(255,255,255,0.6)"
          }}
        >
          
          {/* Eyebrow */}
          <motion.div custom={0} variants={childVariants} initial="hidden" animate="visible" className="flex items-center gap-4 mb-4">
            <div className="w-8 h-[1px] bg-[#1e3a5f] opacity-60" />
            <span className="font-sans text-[0.7rem] md:text-[0.8rem] tracking-[0.3em] text-[#1e3a5f] uppercase font-semibold">
              Welcome Aboard ⚓
            </span>
            <div className="w-8 h-[1px] bg-[#1e3a5f] opacity-60" />
          </motion.div>

          {/* Huge Name */}
          <motion.h1
            custom={1}
            variants={childVariants}
            initial="hidden"
            animate="visible"
            className="font-bold text-[#0a192f] leading-[0.9] tracking-tight m-0"
            style={{ fontFamily: "var(--font-sans)", fontSize: "clamp(3.5rem, 8vw, 6.5rem)", textShadow: "0px 4px 12px rgba(0,0,0,0.05)" }}
          >
            ANVESH<br/>RATHORE
          </motion.h1>

          {/* Cursive Role */}
          <motion.h2
            custom={2}
            variants={childVariants}
            initial="hidden"
            animate="visible"
            className="text-[#8b5a2b] mt-4 mb-6"
            style={{ fontFamily: "var(--font-cursive)", fontSize: "clamp(2rem, 3.5vw, 3rem)", transform: "rotate(-2deg)" }}
          >
            Future Pirate Engineer
          </motion.h2>

          {/* Subtle Divider */}
          <motion.div custom={3} variants={childVariants} initial="hidden" animate="visible" className="flex items-center gap-3 mb-6 w-full max-w-[400px]">
             <div className="h-[1px] bg-[#1e3a5f]/20 flex-grow" />
             <span className="text-[#1e3a5f]/40 text-lg">☼</span>
             <div className="h-[1px] bg-[#1e3a5f]/20 flex-grow" />
          </motion.div>

          {/* Description */}
          <motion.p
            custom={4}
            variants={childVariants}
            initial="hidden"
            animate="visible"
            className="text-[#334155] font-serif text-[0.95rem] md:text-[1.1rem] leading-relaxed mb-10 max-w-[420px]"
          >
            Building immersive digital experiences with code, creativity, and curiosity. Every great voyage starts with a single line of code.
          </motion.p>

          {/* Buttons */}
          <motion.div custom={5} variants={childVariants} initial="hidden" animate="visible" className="flex flex-wrap gap-4 items-center">
            <button
              onClick={() => scrollToZone(2)}
              className="bg-[#fbbf24] hover:bg-[#f59e0b] text-[#0a192f] font-sans font-bold text-[0.85rem] tracking-wider uppercase px-8 py-4 rounded shadow-[0_4px_14px_rgba(251,191,36,0.3)] transition-all flex items-center gap-2"
            >
              Set Sail <span className="text-xl leading-none">→</span>
            </button>
            <button
              onClick={() => scrollToZone(3)}
              className="bg-[#fcf9f2] hover:bg-[#f3ead3] border border-[#8b7355]/30 text-[#5a4d42] font-sans font-bold text-[0.85rem] tracking-wider uppercase px-8 py-4 rounded shadow-[0_4px_10px_rgba(0,0,0,0.05)] transition-all flex items-center gap-2"
            >
              📖 Captain&apos;s Log
            </button>
          </motion.div>

        </div>
        
        {/* Right 60% is empty for environment viewing */}
        <div className="w-none md:w-[55%]" />

      </div>

      {/* ═══ SCROLL INDICATOR ═══ */}
      <motion.div 
        initial={{ opacity: 0 }} 
        animate={{ opacity: 1 }} 
        transition={{ delay: 1.5, duration: 1 }}
        className="absolute bottom-8 left-1/2 -translate-x-1/2 flex flex-col items-center gap-2 z-20 pointer-events-none"
      >
        <div className="w-[20px] h-[32px] border-2 border-[#1e3a5f]/40 rounded-full flex justify-center p-1">
          <motion.div 
            animate={{ y: [0, 8, 0] }} 
            transition={{ duration: 1.5, repeat: Infinity, ease: "easeInOut" }}
            className="w-[4px] h-[6px] bg-[#1e3a5f]/60 rounded-full"
          />
        </div>
        <span className="text-[0.65rem] font-sans tracking-[0.25em] text-[#1e3a5f]/60 uppercase">
          Scroll to begin the journey
        </span>
      </motion.div>

    </section>
  );
}
