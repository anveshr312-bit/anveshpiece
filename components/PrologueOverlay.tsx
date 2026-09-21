"use client";

import React, { useEffect, useState, useRef } from "react";
import { motion, AnimatePresence } from "framer-motion";
import FogAnimation from "./ui/FogAnimation";

const LINES = [
  "In this world,",
  "strength alone does not make a pirate king.",
  "It is the crew you build,",
  "the seas you dare to cross,",
  "and the dream you refuse to abandon.",
];

const STORAGE_KEY = "seenPrologue";

interface Props {
  onClose: () => void;
}

export default function PrologueOverlay({ onClose }: Props) {
  const [visible, setVisible] = useState(false);
  const [phase, setPhase] = useState<"FOG" | "PROLOGUE" | "FLASH">("FOG");
  const [prologueComplete, setPrologueComplete] = useState(false);
  const [isExiting, setIsExiting] = useState(false);
  
  const audioRef = useRef<HTMLAudioElement>(null);

  useEffect(() => {
    if (typeof window !== "undefined") {
      const seen = sessionStorage.getItem(STORAGE_KEY);
      if (seen === "true") {
        onClose();
        return;
      }
    }
    setVisible(true);

    // Fog phase duration
    const timer = setTimeout(() => {
      setPhase("PROLOGUE");
    }, 3000); // 3 seconds of fog before text starts

    return () => clearTimeout(timer);
  }, [onClose]);

  useEffect(() => {
    if (phase === "PROLOGUE" && audioRef.current) {
      audioRef.current.volume = 0.4;
      audioRef.current.play().catch(e => console.log("Audio autoplay blocked", e));
    }
  }, [phase]);

  const handleAnimationComplete = () => {
    setPrologueComplete(true);
  };

  const handleStart = () => {
    setPhase("FLASH");
    if (typeof window !== "undefined") {
      sessionStorage.setItem(STORAGE_KEY, "true");
    }
    // Fade out audio
    if (audioRef.current) {
      const fadeInterval = setInterval(() => {
        if (audioRef.current && audioRef.current.volume > 0.05) {
          audioRef.current.volume -= 0.05;
        } else {
          clearInterval(fadeInterval);
          if (audioRef.current) audioRef.current.pause();
        }
      }, 50);
    }
    
    setTimeout(() => {
      setIsExiting(true);
      setTimeout(onClose, 500);
    }, 1000);
  };

  const skip = () => {
    if (typeof window !== "undefined") {
      sessionStorage.setItem(STORAGE_KEY, "true");
    }
    setIsExiting(true);
    setTimeout(onClose, 400);
  };

  if (!visible) return null;

  return (
    <AnimatePresence>
      {!isExiting && (
        <motion.div
          key="prologue-container"
          className={`prologue-overlay ${phase === "FLASH" ? "entering-world" : ""}`}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.8 }}
          style={{
            position: "fixed",
            inset: 0,
            zIndex: 9999,
            backgroundColor: "#000",
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            justifyContent: "center",
            overflow: "hidden"
          }}
        >
          {/* Background Image - only visible during PROLOGUE phase */}
          <motion.div
             initial={{ opacity: 0 }}
             animate={{ opacity: phase !== "FOG" ? 1 : 0 }}
             transition={{ duration: 2 }}
             style={{
               position: "absolute",
               inset: 0,
               backgroundImage: "url('/images/prologue-bg.webp')",
               backgroundSize: "cover",
               backgroundPosition: "center",
               zIndex: 0
             }}
          />

          <audio ref={audioRef} src="/Prologue.mp3" />

          {/* Fog Layer */}
          <motion.div
            animate={{ opacity: phase === "FOG" ? 1 : 0.4 }}
            transition={{ duration: 3 }}
            style={{ position: "absolute", inset: 0, zIndex: 10 }}
          >
            <FogAnimation />
          </motion.div>

          {/* Text Content */}
          {phase !== "FOG" && (
            <div className="relative z-20 flex flex-col items-center gap-6 px-8 max-w-2xl text-center mb-24">
              {LINES.map((line, i) => (
                <motion.p
                  key={i}
                  initial={{ opacity: 0, y: 15 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ 
                    delay: i * 1.5, 
                    duration: 1.2,
                    ease: "easeOut"
                  }}
                  onAnimationComplete={i === LINES.length - 1 ? handleAnimationComplete : undefined}
                  style={{
                    fontFamily: "var(--font-serif)",
                    color: i === 0 || i === 4 ? "#fbbf24" : "rgba(255,255,255,0.9)",
                    fontSize: i === 0 ? "1.4rem" : "1.8rem",
                    fontWeight: 500,
                    letterSpacing: "0.06em",
                    lineHeight: 1.6,
                    textShadow: "0 2px 10px rgba(0,0,0,0.8)"
                  }}
                >
                  {line}
                </motion.p>
              ))}
            </div>
          )}

          {/* Buttons */}
          <div className="absolute bottom-16 left-1/2 -translate-x-1/2 flex flex-col items-center gap-4 z-30">
            {phase !== "FLASH" && (
                <>
                    {!prologueComplete && (
                        <motion.button
                            initial={{ opacity: 0 }}
                            animate={{ opacity: 1 }}
                            onClick={skip}
                            className="px-4 py-1.5 rounded-full border border-[#fbbf24]/30 bg-[#fbbf24]/5 text-[#fbbf24] hover:bg-[#fbbf24]/20 hover:border-[#fbbf24] transition-all text-[10px] uppercase tracking-[0.4em] font-bold backdrop-blur-md"
                        >
                            Skip Journey
                        </motion.button>
                    )}

                    <motion.button
                        initial={{ opacity: 0, y: 20 }}
                        animate={{ 
                            opacity: prologueComplete ? 1 : 0,
                            y: prologueComplete ? 0 : 20,
                            pointerEvents: prologueComplete ? "auto" : "none"
                        }}
                        onClick={handleStart}
                        style={{
                            padding: "1rem 3rem",
                            background: "#fbbf24",
                            color: "#000",
                            borderRadius: "2px",
                            fontFamily: "var(--font-serif)",
                            fontWeight: 900,
                            fontSize: "1.1rem",
                            letterSpacing: "0.1em",
                            textTransform: "uppercase",
                            boxShadow: "0 0 30px rgba(251,191,36,0.2)"
                        }}
                        whileHover={{ scale: 1.05, boxShadow: "0 0 40px rgba(251,191,36,0.4)" }}
                        whileTap={{ scale: 0.98 }}
                    >
                        Enter the World
                    </motion.button>
                </>
            )}
          </div>

          {/* Vignette */}
          <div 
            style={{
              position: "absolute",
              inset: 0,
              boxShadow: "inset 0 0 150px rgba(0,0,0,0.9)",
              zIndex: 5,
              pointerEvents: "none"
            }} 
          />
        </motion.div>
      )}
    </AnimatePresence>
  );
}
