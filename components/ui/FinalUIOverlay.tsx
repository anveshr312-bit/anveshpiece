"use client";

import React, { useEffect, useState } from "react";
import { Code, Palette, Anchor, Github, Linkedin, Instagram } from "lucide-react";

export function FinalUIOverlay() {
  const [mounted, setMounted] = useState(false);
  
  useEffect(() => {
    // Small delay to trigger the CSS transition
    setTimeout(() => setMounted(true), 50);
  }, []);

  return (
    <div 
      className="fixed inset-0 pointer-events-none flex flex-col justify-between"
      style={{ zIndex: 9999, fontFamily: "sans-serif" }}
    >
      {/* ── TOP BAR ── */}
      <div className="flex justify-between items-center p-8 text-white">
        <div className="flex items-center gap-2 font-bold tracking-widest text-sm pointer-events-auto cursor-pointer hover:text-cyan-200 transition-colors">
          <Anchor className="text-cyan-400 w-4 h-4" /> ANVESHPICE.IN
        </div>
        <div className="flex items-center gap-3 font-semibold tracking-wide text-sm pointer-events-auto cursor-pointer group">
          MENU
          <div className="w-10 h-10 rounded-full border border-white/30 flex items-center justify-center group-hover:bg-white/10 transition-colors">
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 12h16M4 18h16" />
            </svg>
          </div>
        </div>
      </div>

      {/* ── CENTER CONTENT (Resting on Water) ── */}
      <div className="flex-1 flex items-center justify-center pointer-events-none">
        <div 
          className="flex flex-col items-start gap-4 transform translate-y-12 translate-x-[-15%]"
          style={{ 
            // Gives the 3D "resting on water" perspective look from the reference image
            transform: "perspective(1000px) rotateX(15deg) rotateY(-5deg) rotateZ(0deg) scale(1.1) translateX(-15%) translateY(15%)",
            textShadow: "0 0 40px rgba(0, 255, 255, 0.4)",
          }}
        >
          {/* Badges */}
          <div className="flex flex-wrap gap-4 ml-2 pointer-events-auto">
            <div className="flex items-center gap-2 px-5 py-2.5 rounded-full border border-cyan-400/30 bg-cyan-900/20 backdrop-blur-md text-cyan-100 text-sm font-medium hover:bg-cyan-800/40 transition-colors cursor-pointer shadow-[0_0_15px_rgba(0,255,255,0.1)]">
              <span className="text-yellow-400 font-bold">{"</>"}</span> Full Stack Developer
            </div>
            <div className="flex items-center gap-2 px-5 py-2.5 rounded-full border border-cyan-400/30 bg-cyan-900/20 backdrop-blur-md text-cyan-100 text-sm font-medium hover:bg-cyan-800/40 transition-colors cursor-pointer shadow-[0_0_15px_rgba(0,255,255,0.1)]">
              <Palette className="text-yellow-400 w-4 h-4" /> UI/UX Enthusiast
            </div>
            <div className="flex items-center gap-2 px-5 py-2.5 rounded-full border border-cyan-400/30 bg-cyan-900/20 backdrop-blur-md text-cyan-100 text-sm font-medium hover:bg-cyan-800/40 transition-colors cursor-pointer shadow-[0_0_15px_rgba(0,255,255,0.1)]">
              <span className="text-white text-lg">☠️</span> One Piece Fan
            </div>
          </div>

          {/* Action Button */}
          <button className="mt-8 ml-2 flex items-center gap-4 px-8 py-4 rounded-full border border-cyan-300/50 bg-cyan-600/20 backdrop-blur-md text-white font-bold tracking-widest hover:bg-cyan-500/30 transition-all pointer-events-auto group shadow-[0_0_20px_rgba(0,255,255,0.2)]">
            EXPLORE MY WORLD 
            <span className="transform group-hover:translate-x-1 transition-transform">→</span>
          </button>
        </div>
      </div>

      {/* ── FOOTER ── */}
      <div className="flex justify-between items-end p-8 text-white pointer-events-none">
        <div className="w-1/3"></div>
        <div className="w-1/3 flex flex-col items-center gap-2 text-xs font-bold tracking-widest text-white/60 pointer-events-auto cursor-pointer hover:text-white transition-colors animate-pulse">
          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 14l-7 7m0 0l-7-7m7 7V3" />
          </svg>
          SCROLL TO SAIL
        </div>
        <div className="w-1/3 flex justify-end gap-6 text-sm font-bold tracking-widest pointer-events-auto">
          <a href="#" className="flex items-center gap-2 hover:text-cyan-300 transition-colors"><Github className="w-5 h-5"/> GITHUB</a>
          <a href="#" className="flex items-center gap-2 hover:text-cyan-300 transition-colors"><Linkedin className="w-5 h-5"/> LINKEDIN</a>
          <a href="#" className="flex items-center gap-2 hover:text-cyan-300 transition-colors"><Instagram className="w-5 h-5"/> INSTAGRAM</a>
        </div>
      </div>
    </div>
  );
}
