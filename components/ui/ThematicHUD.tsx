import React, { useEffect, useState } from "react";
import { useJourneyPhase, JourneyPhase, useEarthReady } from "../waves/systems/JourneyManager";


const MESSAGES = [
  "Charting your course...",
  "Setting sail...",
  "Finding the Grand Line...",
  "Checking Log Pose...",
  "Preparing the Sunny...",
  "Searching for Laugh Tale...",
  "Gathering the crew..."
];

export function ThematicHUD() {
  const phase = useJourneyPhase();
  const isEarthReady = useEarthReady();
  const [msgIndex, setMsgIndex] = useState(0);

  useEffect(() => {
    const interval = setInterval(() => {
      setMsgIndex((i) => (i + 1) % MESSAGES.length);
    }, 1800);
    return () => clearInterval(interval);
  }, []);

  // Fullscreen atmospheric loading cover is visible until the initial Earth scene is completely ready
  const isCoverVisible = !isEarthReady;

  // Once Earth is ready, the bottom HUD remains visible during LOADING_DESCENT & HOLDING_PATTERN
  const isBottomHudVisible =
    isEarthReady &&
    (phase === JourneyPhase.LOADING_DESCENT || phase === JourneyPhase.HOLDING_PATTERN);

  return (
    <>
      {/* ─── INITIAL ATMOSPHERIC LOADING COVER ───────────────────────────── */}
      {/* Uses the exact black space & starfield background sitting behind the Earth globe */}
      <div
        className={`fixed inset-0 z-50 flex flex-col items-center justify-center transition-opacity duration-1000 ease-out select-none pointer-events-none bg-black ${
          isCoverVisible ? "opacity-100" : "opacity-0"
        }`}
      >
        {/* Starfield matching SkySystem's 3D deep space background */}
        <div
          className="absolute inset-0 pointer-events-none opacity-80"
          style={{
            backgroundImage: `
              radial-gradient(1px 1px at 25px 35px, white, transparent),
              radial-gradient(1.5px 1.5px at 150px 75px, rgba(255,255,255,0.9), transparent),
              radial-gradient(1px 1px at 90px 180px, rgba(255,255,255,0.7), transparent),
              radial-gradient(1.5px 1.5px at 280px 120px, white, transparent),
              radial-gradient(1px 1px at 320px 240px, rgba(255,255,255,0.6), transparent),
              radial-gradient(2px 2px at 450px 80px, rgba(255,255,255,0.95), transparent),
              radial-gradient(1px 1px at 520px 300px, rgba(255,255,255,0.8), transparent),
              radial-gradient(1.5px 1.5px at 600px 150px, white, transparent),
              radial-gradient(1px 1px at 700px 220px, rgba(255,255,255,0.5), transparent),
              radial-gradient(2px 2px at 800px 50px, white, transparent),
              radial-gradient(1px 1px at 880px 170px, rgba(255,255,255,0.7), transparent),
              radial-gradient(1.5px 1.5px at 950px 280px, white, transparent)
            `,
            backgroundSize: "600px 350px",
          }}
        />

        {/* Atmospheric celestial glow matching Earth globe's rim shader */}
        <div
          className="absolute w-[300px] h-[300px] rounded-full blur-3xl opacity-35 pointer-events-none animate-pulse"
          style={{
            background: "radial-gradient(circle, rgba(46, 140, 255, 0.35) 0%, rgba(13, 46, 153, 0.12) 55%, transparent 75%)",
            animationDuration: "4s",
          }}
        />

        {/* Centered Nautical Visual */}
        <div className="relative z-10 flex flex-col items-center gap-4 text-center px-6">
          <img
            src="/images/helm.png"
            alt="Straw Hat Helm"
            className="w-16 h-16 md:w-20 md:h-20 object-contain animate-spin drop-shadow-[0_0_24px_rgba(234,179,8,0.5)]"
            style={{ animationDuration: "3.5s" }}
          />
          <span className="text-[11px] font-semibold tracking-[0.35em] text-sky-300/60 uppercase">
            Grand Line Expedition
          </span>
          <p className="text-white/85 text-sm md:text-base font-medium tracking-widest uppercase h-6 transition-all duration-300">
            {MESSAGES[msgIndex]}
          </p>
        </div>
      </div>

      {/* ─── CINEMATIC DESCENT BOTTOM HUD ────────────────────────────────── */}
      {/* Continues the journey HUD after the cover dissolves until breakthrough */}
      <div
        className={`fixed bottom-12 left-1/2 -translate-x-1/2 flex flex-col items-center gap-4 z-40 transition-opacity duration-1000 ${
          isBottomHudVisible ? "opacity-100" : "opacity-0 pointer-events-none"
        }`}
      >
        <img
          src="/images/helm.png"
          alt="Straw Hat Helm"
          className="w-8 h-8 object-contain animate-spin opacity-85 drop-shadow-[0_0_12px_rgba(234,179,8,0.35)]"
          style={{ animationDuration: "3.5s" }}
        />
        <p className="text-white/60 text-sm font-medium tracking-widest uppercase select-none w-64 text-center transition-all duration-300">
          {MESSAGES[msgIndex]}
        </p>
      </div>
    </>
  );
}
