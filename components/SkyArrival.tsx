"use client";

import { useEffect, useRef } from "react";
import { journeyManager, type SkypieaAscentState } from "./waves/systems/JourneyManager";

function advance() {
  switch (journeyManager.skypieaAscent) {
    case "arrival": journeyManager.reachSkyIsland(); break;
    case "island": journeyManager.descendFromSky(); break;
    case "descending": journeyManager.resumeBlueSea(); break;
  }
}

export function SkyArrival({ phase, blocked }: { phase: SkypieaAscentState; blocked: boolean }) {
  const mist = useRef<HTMLDivElement>(null);
  const active = phase === "arrival" || phase === "island" || phase === "descending";
  useEffect(() => {
    if (phase === "island" || phase === "swapping") return;
    let frame = 0;
    function rise() {
      const t = journeyManager.skypieaAscentProgress;
      const fade = phase === "ascending" ? (t-.88)/.11 :
        phase === "descending" ? Math.max(1-t*14,1-Math.abs(t-.9)*19) : 1-t*24;
      const p=Math.min(1,Math.max(0,fade));
      if(mist.current) mist.current.style.opacity=String(p*p*(3-2*p));
      frame=requestAnimationFrame(rise);
    }
    rise();
    return () => cancelAnimationFrame(frame);
  }, [phase]);

  useEffect(() => {
    if (!active || blocked) return;
    const key = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !event.repeat) {
        event.stopImmediatePropagation();
        advance();
      }
    };
    window.addEventListener("keydown", key, true);
    return () => window.removeEventListener("keydown", key, true);
  }, [active, blocked]);

  return (
    <div aria-hidden={!active || blocked} className="fixed inset-0 z-[19999]"
      style={{ pointerEvents: active && !blocked ? "auto" : "none", visibility: blocked ? "hidden" : "visible" }}>
      <div key={phase} ref={mist} className="absolute inset-0 bg-[#fff9e9]"
        style={{opacity:phase==="descending" || phase==="arrival" ? 1 : 0}} />
      {active && !blocked && (
        <button key={phase} type="button" autoFocus onClick={advance}
          className="absolute right-5 top-4 min-h-[44px] rounded-full border border-white/60 bg-slate-950/80 px-5 text-sm font-semibold text-white hover:bg-slate-900 focus-visible:outline-white">
          {phase==="arrival" ? "Skip entrance" : phase==="island" ? "Return to Blue Sea" : "Skip descent"}
        </button>
      )}
      {phase==="island" && !blocked && (
        <button id="merry-return" type="button" onClick={advance}
          aria-label="Board the Going Merry to return to the Blue Sea"
          className="absolute -translate-x-1/2 -translate-y-1/2 cursor-pointer rounded-full focus-visible:outline-white"
          style={{width:"max(70px, 21vh)",height:"max(80px, 26vh)"}}>
          <span className="absolute bottom-full left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full bg-slate-950/80 px-3 py-1 text-sm font-semibold text-white">
            Board Merry ↓
          </span>
        </button>
      )}
    </div>
  );
}
