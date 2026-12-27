"use client";

import React, { useEffect, useState, useRef, useCallback } from "react";
import { motion, AnimatePresence } from "framer-motion";
import FogAnimation from "./ui/FogAnimation";
import { audioManager } from "@/lib/audio/AudioManager";
import { useGraphicsQuality } from "@/hooks/useGraphicsSettings";

export interface PrologueCue {
  text: string;
  cueSeconds: number;
  highlight?: boolean;
}

/**
 * Adjustable narration cue schedule (seconds from Prologue start).
 * Preserves original narrative text and cadence while remaining readable when muted.
 */
export const PROLOGUE_CUES: PrologueCue[] = [
  { text: "In this world,", cueSeconds: 0.25, highlight: true },
  { text: "strength alone does not make a pirate\u00a0king.", cueSeconds: 1.65 },
  { text: "It is the crew you build,", cueSeconds: 3.25 },
  { text: "the seas you dare to cross,", cueSeconds: 4.85 },
  { text: "and the dream you refuse to abandon.", cueSeconds: 6.45, highlight: true },
];

const COMPLETION_READY_SEC = 7.7;

export interface PrologueOverlayProps {
  active?: boolean;
  paused?: boolean;
  onComplete?: () => void;
  onSkip?: () => void;
  onClose?: () => void;
}

export default function PrologueOverlay({
  active = true,
  paused = false,
  onComplete,
  onSkip,
  onClose,
}: PrologueOverlayProps) {
  const { effectiveReducedMotion } = useGraphicsQuality();
  const [visibleLineCount, setVisibleLineCount] = useState(0);
  const [prologueComplete, setPrologueComplete] = useState(false);
  const [isExiting, setIsExiting] = useState(false);

  const elapsedSecRef = useRef(0);
  const rafRef = useRef<number | null>(null);
  const exitTimerRef = useRef<number | null>(null);
  const completedActionRef = useRef(false);
  const pausedRef = useRef(paused);
  const continueBtnRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    pausedRef.current = paused;
  }, [paused]);

  const clearAllTimers = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (exitTimerRef.current !== null) {
      window.clearTimeout(exitTimerRef.current);
      exitTimerRef.current = null;
    }
  }, []);

  const triggerFinish = useCallback(
    (kind: "complete" | "skip") => {
      if (completedActionRef.current) return;
      completedActionRef.current = true;
      clearAllTimers();
      setIsExiting(true);

      audioManager.playSfx(kind === "skip" ? "menu-back" : "menu-confirm");
      audioManager.stopPrologueNarration(450);

      const exitDelay = effectiveReducedMotion ? 120 : 380;
      exitTimerRef.current = window.setTimeout(() => {
        if (kind === "skip") {
          if (onSkip) onSkip();
          else onClose?.();
        } else {
          if (onComplete) onComplete();
          else onClose?.();
        }
      }, exitDelay);
    },
    [clearAllTimers, effectiveReducedMotion, onComplete, onSkip, onClose]
  );

  // Start narration & visibility-aware cue timeline when explicitly activated
  useEffect(() => {
    if (!active) {
      clearAllTimers();
      setVisibleLineCount(0);
      setPrologueComplete(false);
      setIsExiting(false);
      completedActionRef.current = false;
      elapsedSecRef.current = 0;
      return;
    }

    completedActionRef.current = false;
    setIsExiting(false);

    if (effectiveReducedMotion) {
      setVisibleLineCount(PROLOGUE_CUES.length);
      setPrologueComplete(true);
    } else {
      setVisibleLineCount(0);
      setPrologueComplete(false);
    }
    elapsedSecRef.current = 0;

    audioManager.startPrologueNarration();

    if (effectiveReducedMotion) {
      return () => {
        clearAllTimers();
      };
    }

    let lastNow = performance.now();
    const tick = (now: number) => {
      if (completedActionRef.current) return;
      const dt =
        document.hidden || pausedRef.current
          ? 0
          : Math.min((now - lastNow) / 1000, 0.1);
      lastNow = now;
      elapsedSecRef.current += dt;

      const elapsed = elapsedSecRef.current;
      let count = 0;
      for (let i = 0; i < PROLOGUE_CUES.length; i++) {
        if (elapsed >= PROLOGUE_CUES[i].cueSeconds) {
          count = i + 1;
        }
      }
      setVisibleLineCount((prev) => (prev !== count ? count : prev));

      if (elapsed >= COMPLETION_READY_SEC) {
        setPrologueComplete(true);
        return;
      }

      rafRef.current = requestAnimationFrame(tick);
    };

    rafRef.current = requestAnimationFrame(tick);

    return () => {
      clearAllTimers();
    };
  }, [active, effectiveReducedMotion, clearAllTimers]);

  // Focus Continue Voyage cleanly when ready
  useEffect(() => {
    if (active && prologueComplete && !isExiting) {
      continueBtnRef.current?.focus({ preventScroll: true });
    }
  }, [active, prologueComplete, isExiting]);

  // Keyboard support: Escape always skips; Enter/Space continues once narrative finishes
  useEffect(() => {
    if (!active || paused) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        audioManager.unlock();
        triggerFinish("skip");
      } else if (prologueComplete && (e.key === "Enter" || e.key === " ")) {
        const activeEl = document.activeElement;
        if (activeEl !== continueBtnRef.current) {
          e.preventDefault();
          audioManager.unlock();
          triggerFinish("complete");
        }
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [active, paused, prologueComplete, triggerFinish]);

  if (!active && !isExiting) {
    return null;
  }

  return (
    <AnimatePresence>
      {active && !isExiting && (
        <motion.div
          key="prologue-container"
          role="dialog"
          aria-modal="true"
          aria-label="Prologue"
          className="prologue-overlay"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: effectiveReducedMotion ? 0.1 : 0.6 }}
          style={{
            position: "fixed",
            inset: 0,
            zIndex: 40,
            background:
              "radial-gradient(ellipse at center, rgba(14, 34, 60, 0.45) 0%, rgba(7, 18, 34, 0.78) 100%)",
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            justifyContent: "center",
            overflow: "hidden",
            pointerEvents: "auto",
          }}
        >
          {/* Background Image blended gently into mist */}
          <div
            aria-hidden="true"
            style={{
              position: "absolute",
              inset: 0,
              backgroundImage: "url('/images/prologue-bg.webp')",
              backgroundSize: "cover",
              backgroundPosition: "center",
              opacity: .44,
              backgroundColor: "#246384",
              backgroundBlendMode: "soft-light",
              filter: "blur(2px)",
              transform: "scale(1.04)",
              animation: effectiveReducedMotion ? "none" : "story-pan 22s ease-out both",
              zIndex: 0,
            }}
          />

          {/* Atmospheric Fog Layer */}
          <div
            aria-hidden="true"
            style={{ position: "absolute", inset: 0, opacity: 0.72, zIndex: 5 }}
          >
            <FogAnimation />
          </div>

          {/* Written Narration */}
          <div
            className="prologue-copy-stack relative z-20 flex flex-col items-center gap-5 px-8 max-w-4xl text-center mb-20"
            style={{
              paddingLeft: "max(24px, env(safe-area-inset-left, 0px))",
              paddingRight: "max(24px, env(safe-area-inset-right, 0px))",
            }}
          >
            {PROLOGUE_CUES.map((cue, i) => {
              const shown = i < visibleLineCount;
              return (
                <motion.p
                  key={cue.text}
                  className="prologue-line"
                  initial={{ opacity: 0, y: effectiveReducedMotion ? 0 : 12 }}
                  animate={{
                    opacity: shown ? 1 : 0,
                    y: shown ? 0 : effectiveReducedMotion ? 0 : 12,
                  }}
                  transition={{
                    duration: effectiveReducedMotion ? 0.1 : 1.0,
                    ease: "easeOut",
                  }}
                  style={{
                    fontFamily: "var(--font-serif)",
                    color: cue.highlight ? "#fbbf24" : "rgba(244, 232, 208, 0.92)",
                    fontSize: i === 0 ? "clamp(1.15rem, 2.2vw, 1.45rem)" : "clamp(1.3rem, 2.6vw, 1.85rem)",
                    fontWeight: 500,
                    letterSpacing: "0.05em",
                    lineHeight: 1.55,
                    textShadow: "0 2px 12px rgba(4, 12, 24, 0.85)",
                  }}
                >
                  {cue.text}
                </motion.p>
              );
            })}
          </div>

          {/* Controls: Restrained Skip (always available) + Continue Voyage upon completion */}
          <div
            className="prologue-actions absolute left-1/2 -translate-x-1/2 flex flex-col items-center gap-4 z-30"
            style={{
              bottom: "max(44px, calc(env(safe-area-inset-bottom, 0px) + 20px))",
            }}
          >
            <motion.button
              ref={continueBtnRef}
              type="button"
              initial={{ opacity: 0, y: 12 }}
              animate={{
                opacity: prologueComplete ? 1 : 0,
                y: prologueComplete ? 0 : 12,
                pointerEvents: prologueComplete ? "auto" : "none",
              }}
              transition={{ duration: effectiveReducedMotion ? 0.1 : 0.45 }}
              onClick={() => {
                audioManager.unlock();
                triggerFinish("complete");
              }}
              className="min-h-[44px] px-8 py-3 font-display text-lg font-semibold tracking-[0.08em] text-[#FFF1CE] border border-[#D6AB58]/65 bg-[#0B2238]/75 hover:bg-[#D6AB58]/20 hover:border-[#D6AB58] transition-colors cursor-pointer focus-visible:outline focus-visible:outline-1 focus-visible:outline-[#FFF1CE]"
            >
              Continue Voyage
            </motion.button>

            <button
              id="prologue-skip-btn"
              type="button"
              onClick={() => {
                audioManager.unlock();
                triggerFinish("skip");
              }}
              aria-label="Skip Prologue"
              className="voyage-control min-h-[44px] px-4 py-2 font-ui text-sm uppercase tracking-[0.24em] text-[#F4E8D0]/70 hover:text-[#FFF1CE] transition-colors cursor-pointer focus-visible:outline focus-visible:outline-1 focus-visible:outline-[#D6AB58]"
            >
              Skip
            </button>
          </div>

          {/* Soft atmospheric vignette */}
          <div
            aria-hidden="true"
            style={{
              position: "absolute",
              inset: 0,
              boxShadow: "inset 0 0 140px rgba(4, 12, 24, 0.85)",
              zIndex: 10,
              pointerEvents: "none",
            }}
          />
        </motion.div>
      )}
    </AnimatePresence>
  );
}
