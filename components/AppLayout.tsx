"use client";

import React, { useState, useCallback, useRef, useEffect } from "react";
import TypographyMaskLoader from "./TypographyMaskLoader";
import PrologueOverlay from "./PrologueOverlay";
import AudioController from "./AudioController";
import ScrollController from "./ScrollController";
import { PoneglyphProvider, PoneglyphProgress } from "./PoneglyphSystem";
// import OceanLayer from "./waves/OceanLayer";
import { ShipStateProvider } from "./3d/ShipStateManager";
import ThousandSunnyCanvas from "./3d/ThousandSunnyCanvas";
import ShipStateSync from "./ShipStateSync";

// Zones — lazy loaded (ssr: false prevents hydration mismatch)
import dynamic from "next/dynamic";

const Zone0_Hero = dynamic(() => import("./zones/Zone0_Hero"), { ssr: false });
const Zone1_Skills = dynamic(() => import("./zones/Zone1_Skills"), { ssr: false });
const Zone2_Projects = dynamic(() => import("./zones/Zone2_Projects"), { ssr: false });
const Zone3_Journey = dynamic(() => import("./zones/Zone3_Journey"), { ssr: false });
const Zone4_FinalContact = dynamic(() => import("./zones/Zone4_FinalContact"), { ssr: false });

// Navbar is inside ScrollController so it has access to its context
const Navbar = dynamic(() => import("./ui/Navbar"), { ssr: false });

const VegapunkTerminal = dynamic(() => import("../src/modules/vegapunk/components/VegapunkTerminal").then(mod => mod.VegapunkTerminal), { ssr: false });
const VegapunkTrigger = dynamic(() => import("../src/modules/vegapunk/components/VegapunkTrigger").then(mod => mod.VegapunkTrigger), { ssr: false });

// Skypiea System
const SkyTraversal = dynamic(() => import("./SkyTraversal"), { ssr: false });
const KnockUpStream = dynamic(() => import("./KnockUpStream"), { ssr: false });
const SkyArchive = dynamic(() => import("./SkyArchive"), { ssr: false });
const GoingMerry = dynamic(() => import("./GoingMerry"), { ssr: false });
const DawnIsland = dynamic(() => import("./DawnIsland"), { ssr: false });

const TOTAL_ZONES = 5;

import { motion, useMotionValue, useTransform, animate, AnimatePresence } from "framer-motion";

/**
 * TRAVERSAL STATES:
 * 
 * "blue-sea"    → Normal homepage, fully interactive
 * "launching"   → Going Merry clicked, Blue Sea sliding off, KnockUpStream VFX
 * "traversal"   → SkyTraversal R3F scene (clouds, camera, scroll)
 * "skypiea"     → SkyArchive (island map)
 * "descending"  → Gravity drop animation back to Blue Sea
 */
type TraversalState = "blue-sea" | "launching" | "traversal" | "flashing" | "skypiea" | "descending";

export default function AppLayout() {
  const [loaderDone, setLoaderDone] = useState(false);
  // Loader stays mounted (fading) over the freshly mounted app, then
  // removes itself - this keeps the zoom-through hand-off seamless.
  const [loaderGone, setLoaderGone] = useState(false);
  const [prologueDone, setPrologueDone] = useState(false);
  const [showPrologue, setShowPrologue] = useState(false);
  const [showVegapunk, setShowVegapunk] = useState(false);
  const [replaySignal, setReplaySignal] = useState(0);
  const scrollPosRef = useRef(0);

  // Traversal state machine
  const [traversalState, setTraversalState] = useState<TraversalState>("blue-sea");

  // Motion value for launch/descent animations
  const ascensionProgress = useMotionValue(0);

  // Blue Sea slides downward as the launch happens
  const blueSeaY = useTransform(ascensionProgress, [0, 100], ["0vh", "120vh"]);
  const blueSeaOpacity = useTransform(ascensionProgress, [0, 80, 100], [1, 0.5, 0]);

  const handleLoaderDone = useCallback(() => setLoaderDone(true), []);
  const handleLoaderGone = useCallback(() => setLoaderGone(true), []);
  const handlePrologueDone = useCallback(() => setPrologueDone(true), []);

  const replayPrologue = useCallback(() => {
    if (typeof window !== "undefined") {
      sessionStorage.removeItem("seenPrologue");
    }
    setReplaySignal((n) => n + 1);
    setShowPrologue(true);
    setPrologueDone(false);
  }, []);

  const handlePrologueClose = useCallback(() => {
    setShowPrologue(false);
    setPrologueDone(true);
  }, []);

  // ═══ TRIGGER ASCENSION (Going Merry click) ═══
  const triggerAscension = useCallback(() => {
    scrollPosRef.current = window.scrollY;
    setTraversalState("launching");

    // Pause OST
    const ostEl = document.querySelector('audio[src*="One Piece OST"]') as HTMLAudioElement;
    if (ostEl) {
      ostEl.dataset.wasPlaying = (!ostEl.paused).toString();
      ostEl.pause();
    }

    // Disable body scroll
    document.body.style.overflow = "hidden";
    window.scrollTo(0, 0);

    // Animate Blue Sea off-screen smoothly
    animate(ascensionProgress, 100, {
      duration: 1.5,
      ease: [0.22, 1, 0.36, 1],
    });

    // After a brief delay, switch to traversal scene
    setTimeout(() => {
      setTraversalState("traversal");
    }, 1000);
  }, [ascensionProgress]);

  // ═══ TRAVERSAL SCROLL REACHED END → White flash → Skypiea ═══
  const handleTraversalEnd = useCallback(() => {
    setTraversalState("flashing");
    // After 1.2s flash, reveal Skypiea
    setTimeout(() => {
      setTraversalState("skypiea");
    }, 1200);
  }, []);

  // ═══ TRIGGER DESCENT (Going Merry in Skypiea) ═══
  const triggerDescent = useCallback(() => {
    setTraversalState("descending");

    // Rapid gravity drop — animate Blue Sea back on-screen
    animate(ascensionProgress, 0, {
      duration: 1.0,
      ease: [0.8, 0, 1, 0.5],
      onComplete: () => {
        setTraversalState("blue-sea");
        document.body.style.overflow = "";

        // Resume OST if it was playing before
        const ostEl = document.querySelector('audio[src*="One Piece OST"]') as HTMLAudioElement;
        if (ostEl && ostEl.dataset.wasPlaying === "true") {
          ostEl.play().catch(() => {});
        }

        setTimeout(() => {
          window.scrollTo({ top: scrollPosRef.current, behavior: "instant" as ScrollBehavior });
        }, 10);
      }
    });
  }, [ascensionProgress]);

  // ═══ AUDIO SYSTEM ═══
  useEffect(() => {
    if (traversalState !== "traversal" && traversalState !== "skypiea") return;
    
    const travelAudio = new Audio('/sounds/travel.mp3');
    travelAudio.loop = true;
    travelAudio.volume = 0.5;
    travelAudio.play().catch(() => {});

    return () => {
      travelAudio.pause();
      travelAudio.currentTime = 0;
    };
  }, [traversalState]);

  const isInSky = traversalState === "launching" || traversalState === "traversal" || traversalState === "flashing" || traversalState === "skypiea" || traversalState === "descending";

  return (
    <ShipStateProvider>
    <PoneglyphProvider total={4} onComplete={triggerAscension}>
      {/* 1. Global Loader - typography-mask video loader.
          onDone (zoom start) mounts the app beneath the loader;
          onFinished (fade complete) unmounts the loader. */}
      {!loaderGone && (
        <TypographyMaskLoader
          onDone={handleLoaderDone}
          onFinished={handleLoaderGone}
        />
      )}

      {/* 2. Prologue */}
      {loaderDone && (!prologueDone || showPrologue) && (
        <PrologueOverlay
          key={`prologue-${replaySignal}`}
          onClose={showPrologue ? handlePrologueClose : handlePrologueDone}
        />
      )}

      {/* 3. Audio Controller */}
      {loaderDone && <AudioController prologueDone={prologueDone} />}
      
      {/* 4. Top-Left Branding */}
      {loaderDone && prologueDone && (
        <div className="fixed top-6 left-6 md:left-8 z-[9985] pointer-events-none flex items-center gap-3">
          <div className="w-10 h-10 flex items-center justify-center text-3xl drop-shadow-md">☠️</div>
          <h1 className="m-0 font-bold tracking-[0.15em] text-[#0a192f] text-lg md:text-xl" style={{ fontFamily: "var(--font-sans)", textShadow: "0px 1px 2px rgba(255,255,255,0.5)" }}>
            ANVESH RATHORE
          </h1>
          <div className="w-10 md:w-16 h-[2px] bg-[#0a192f] ml-2 opacity-50"></div>
        </div>
      )}

      {/* ═══ GLOBAL 3D SHIP (Thousand Sunny) ═══ */}
      {loaderDone && <ThousandSunnyCanvas />}

      {/* ═══ LAUNCH BACKDROP (dark sky behind sliding Blue Sea) ═══ */}
      {isInSky && (
        <div className="fixed inset-0 z-[50]" style={{ background: "linear-gradient(to top, #3a8cc7 0%, #1a4a8a 50%, #0d2f5e 100%)" }} />
      )}

      {/* ═══ GLOBAL ATMOSPHERE (Sun & Birds) ═══ */}
      {traversalState !== "traversal" && traversalState !== "skypiea" && (
        <div className="fixed inset-0 pointer-events-none z-[16] overflow-hidden">

          {/* Distant Birds */}
          <motion.div 
            initial={{ x: "-10vw", y: "20vh" }}
            animate={{ x: "110vw", y: "15vh" }}
            transition={{ duration: 40, repeat: Infinity, ease: "linear" }}
            className="absolute opacity-40 scale-75"
          >
            <svg width="40" height="20" viewBox="0 0 40 20" fill="none">
              <path d="M0 10Q10 0 20 10Q30 0 40 10Q30 5 20 12Q10 5 0 10Z" fill="#2a4a6f" />
            </svg>
            <svg width="25" height="12" viewBox="0 0 40 20" fill="none" className="ml-12 -mt-4">
              <path d="M0 10Q10 0 20 10Q30 0 40 10Q30 5 20 12Q10 5 0 10Z" fill="#2a4a6f" />
            </svg>
          </motion.div>
        </div>
      )}

      {/* ═══ KNOCK UP STREAM VFX (during launch phase) ═══ */}
      {traversalState === "launching" && <KnockUpStream progress={ascensionProgress} />}

      {/* ═══ SKY TRAVERSAL (R3F scene — clouds, camera, day sky, scroll) ═══ */}
      <AnimatePresence>
        {traversalState === "traversal" && (
          <motion.div
            key="sky-traversal"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 1.0 }}
            className="fixed inset-0 z-[100]"
          >
            <SkyTraversal onReachEnd={handleTraversalEnd} />
          </motion.div>
        )}
      </AnimatePresence>

      {/* ═══ WHITE FLASH (dramatic reveal before Skypiea) ═══ */}
      <AnimatePresence>
        {traversalState === "flashing" && (
          <motion.div
            key="white-flash"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.5, ease: "easeIn" }}
            className="fixed inset-0 z-[300] bg-white"
          />
        )}
      </AnimatePresence>

      {/* ═══ SKYPIEA ARCHIVE (island map — bg + gif appear simultaneously) ═══ */}
      <AnimatePresence>
        {traversalState === "skypiea" && (
          <motion.div
            key="skypiea"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 1.0 }}
            className="fixed inset-0 z-[200]"
          >
            <SkyArchive onClose={triggerDescent} progress={ascensionProgress} />
          </motion.div>
        )}
      </AnimatePresence>

      {/* ═══ BLUE SEA WORLD (normal homepage) ═══ */}
      <motion.div
        className="relative"
        style={{
          y: isInSky ? blueSeaY : "0vh",
          opacity: isInSky ? blueSeaOpacity : 1,
          pointerEvents: isInSky ? "none" : "auto",
        }}
      >
        {loaderDone && (
          <ScrollController 
            totalZones={TOTAL_ZONES}
            overlay={
              <>
                {prologueDone && <Navbar totalZones={TOTAL_ZONES} />}
                {traversalState !== "traversal" && traversalState !== "skypiea" && (
                  null
                )}
                <DawnIsland />
                <ShipStateSync />
                <GoingMerry onClick={triggerAscension} progress={ascensionProgress} />
              </>
            }
          >
            <Zone0_Hero />
            <Zone1_Skills />
            <Zone2_Projects />
            <Zone3_Journey />
            <Zone4_FinalContact />
          </ScrollController>
        )}
      </motion.div>

      {/* Vegapunk AI Archive (Sits on top of everything) */}
      {loaderDone && (
        <>
          <VegapunkTrigger onOpen={() => setShowVegapunk(true)} />
          <VegapunkTerminal open={showVegapunk} onClose={() => setShowVegapunk(false)} />
        </>
      )}

      {/* Hidden trigger for Hero button */}
      <button 
        id="hidden-realm-trigger" 
        onClick={triggerAscension} 
        style={{ display: "none" }} 
      />
    </PoneglyphProvider>
    </ShipStateProvider>
  );
}
