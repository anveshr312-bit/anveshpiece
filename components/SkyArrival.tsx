"use client";

import { useEffect } from "react";
import { journeyManager, type SkypieaAscentState } from "./waves/systems/JourneyManager";

function advance() {
  switch (journeyManager.skypieaAscent) {
    case "arrival": journeyManager.reachSkyIsland(); break;
    case "island": journeyManager.descendFromSky(); break;
    case "descending": journeyManager.resumeBlueSea(); break;
  }
}

export function SkyArrival({ phase, blocked }: { phase: SkypieaAscentState; blocked: boolean }) {
  const active = phase === "arrival" || phase === "island" || phase === "descending";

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

  if(phase==="preparing")return (
    <div className="fixed inset-0 z-[19999] grid place-content-center gap-4 bg-slate-950/75 text-center text-white">
      <p role="status">Preparing the Knock Up Stream…</p>
      <button className="rounded-lg bg-slate-800 px-6 py-3" onClick={()=>journeyManager.resumeBlueSea()}>Back to sea</button>
    </div>
  );
  return (
    <div aria-hidden={!active || blocked} className="fixed inset-0 z-[19999]"
      style={{ pointerEvents: active && !blocked ? "auto" : "none", visibility: blocked ? "hidden" : "visible" }}>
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
          <span className="absolute top-full left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full bg-slate-950/80 px-3 py-1 text-[clamp(14px,1.5vh,18px)] font-semibold text-white">
            ↑ Board Merry
          </span>
        </button>
      )}
    </div>
  );
}
