"use client";

import { useEffect, useRef } from "react";
import { journeyManager, type SkypieaAscentState } from "./waves/systems/JourneyManager";

import { useGraphicsQuality } from "./waves/systems/GraphicsQuality";
import { returnTime } from "./waves/systems/SkyReturn";

function advance() {
  switch (journeyManager.skypieaAscent) {
    case "arrival": journeyManager.reachSkyIsland(); break;
    case "island": journeyManager.descendFromSky(); break;
    case "descending": journeyManager.resumeBlueSea(); break;
  }
}

export function SkyArrival({ phase, blocked }: { phase: SkypieaAscentState; blocked: boolean }) {
  const {effectiveReducedMotion}=useGraphicsQuality();
  const crossing="radial-gradient(ellipse at 12% 43%,#f9e9d2,transparent 44%),radial-gradient(ellipse at 64% 58%,#e4ebf2,transparent 37%),radial-gradient(ellipse at 83% 35%,#ffebcc,transparent 42%),linear-gradient(#ffecd7,#a6bed5 50%,#536681) 50% 50% / 100% 260%";
  const mist = useRef<HTMLDivElement>(null);
  const active = phase === "arrival" || phase === "island" || phase === "descending";
  useEffect(() => {
    if (phase === "island" || phase === "swapping") return;
    let frame = 0;
    function rise() {
      const t = journeyManager.skypieaAscentProgress;
      if(phase!==journeyManager.skypieaAscent)return;
      const cloudTime=returnTime(t);
      const fade = phase === "ascending" ? (t-.82)/.145 :
        phase === "descending" ? (effectiveReducedMotion ? 1.3-Math.abs(t-.5)*3 : 1-Math.abs(cloudTime)/.52) : 1-t*36;
      const p=Math.min(1,Math.max(0,fade));
      if(mist.current){
        mist.current.style.opacity=String(p*p*(3-2*p));
        if(phase==="arrival" || phase==="ascending")mist.current.style.backgroundPosition="50% "+(phase==="ascending"?50+Math.max(0,1-t)*170:50-Math.min(.08,t)*400)+"%";
        if(phase==="descending" && !effectiveReducedMotion)mist.current.style.backgroundPosition="50% "+(50+cloudTime*82)+"%";
      }
      frame=requestAnimationFrame(rise);
    }
    rise();
    return () => cancelAnimationFrame(frame);
  }, [phase,effectiveReducedMotion]);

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
      <div key={"mist-"+phase} ref={mist} className="absolute inset-0 bg-[#fff9e9]"
        style={{opacity:phase==="arrival" ? 1 : 0, background:phase==="descending" ? "radial-gradient(ellipse at 25% 36%,#f3f5ff,transparent 43%),radial-gradient(ellipse at 74% 60%,#dbe3ef,transparent 38%),linear-gradient(#fdf6e5,#a6b9d2 54%,#526480) 50% 50% / 100% 270%" : crossing}} />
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
