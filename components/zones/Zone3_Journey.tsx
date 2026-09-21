"use client";

import React, { useEffect, useRef } from "react";
import { PoneglyphStone } from "../PoneglyphSystem";

// ─────────────────────────────────────────────────────────────────────────────
// Journey stages — spec-defined titles + migrated content from Zone9_Goals
// ─────────────────────────────────────────────────────────────────────────────
const STAGES = [
  {
    id: "rookie",
    era: "Rookie Pirate",
    age: "Age 19",
    color: "#38bdf8",
    icon: "⚓",
    content:
      "Stepped into engineering with zero shortcuts. Learned the fundamentals: HTML, CSS, JavaScript, and how to actually think like a developer. Built my first project just to prove I could.",
  },
  {
    id: "setting-sail",
    era: "Setting Sail",
    age: "First Real Projects",
    color: "#34d399",
    icon: "⛵",
    content:
      "Started building in public. Made mistakes, iterated fast, and shipped things that weren't perfect but were real. Learned React, fell in love with component-driven thinking, and picked up Next.js.",
  },
  {
    id: "first-bounty",
    era: "First Bounty",
    age: "Present",
    color: "#fbbf24",
    icon: "💰",
    content:
      "I'm actively refining my craft by learning, experimenting, and building consistently. This phase is about discipline, routine, and strengthening my fundamentals — frontend engineering at depth.",
  },
  {
    id: "toward-yonko",
    era: "Toward Yonko",
    age: "1-Year Horizon",
    color: "#a78bfa",
    icon: "🗺️",
    content:
      "I'm still defining my ideal role. This year is about gaining clarity, exploring opportunities, and understanding where my skills fit best in the real world. Find my dream position.",
  },
  {
    id: "pirate-king",
    era: "Toward Pirate King",
    age: "Long-Term Dream",
    color: "#f472b6",
    icon: "👑",
    content:
      "My long-term goal is to master my craft, grow into a meaningful role, and build work I'm truly proud of. The role where I combine strong frontend engineering, design sense, and storytelling.",
  },
];

// ─────────────────────────────────────────────────────────────────────────────
// Component
// ─────────────────────────────────────────────────────────────────────────────
export default function Zone3_Journey() {
  const itemRefs = useRef<(HTMLDivElement | null)[]>([]);

  // IntersectionObserver: reveal items when the zone is scrolled into view
  useEffect(() => {
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            (entry.target as HTMLElement).classList.add("revealed");
          }
        });
      },
      { threshold: 0.2 }
    );

    itemRefs.current.forEach((el) => {
      if (el) observer.observe(el);
    });

    return () => observer.disconnect();
  }, []);

  return (
    <section
      id="zone-3"
      className="w-screen h-screen flex-shrink-0 relative flex items-center justify-center overflow-hidden"
      style={{ background: "#083e57" }}
    >
      {/* Background */}
      <div className="absolute inset-0">
        <img
          src="/images/zone9/zone9-bg.webp"
          alt="Horizon Background"
          className="w-full h-full object-cover"
          style={{ filter: "blur(3px)", transform: "scale(1.05)", opacity: 0.5 }}
        />
        <div className="absolute inset-0" style={{ background: "radial-gradient(circle at center, transparent 0%, #083e57 100%)", opacity: 0.6 }} />
      </div>

      {/* Content */}
      <div
        style={{
          position: "relative",
          zIndex: 10,
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          width: "100%",
          padding: "0 2rem",
        }}
      >
        {/* Title */}
        <div style={{ 
          textAlign: "center", 
          marginBottom: "2rem",
          background: "rgba(0, 0, 0, 0.4)",
          backdropFilter: "blur(8px)",
          padding: "1rem 2rem",
          borderRadius: "16px",
          border: "1px solid rgba(255,255,255,0.1)",
          boxShadow: "0 8px 32px rgba(0,0,0,0.3)"
        }}>
          <p style={{ fontFamily: "var(--font-sans)", fontSize: "0.75rem", letterSpacing: "0.2em", color: "rgba(251,191,36,0.8)", textTransform: "uppercase", marginBottom: "0.5rem" }}>
            Voyage Log
          </p>
          <h2 style={{ fontFamily: "var(--font-serif)", fontSize: "clamp(1.8rem,3.5vw,2.8rem)", color: "#a3ddff", margin: 0, textShadow: "0 2px 10px rgba(0,0,0,0.8)" }}>
            The New World Horizon
          </h2>
          <p style={{ fontFamily: "var(--font-serif)", color: "rgba(255,255,255,0.8)", fontSize: "0.95rem", fontStyle: "italic", marginTop: "0.5rem" }}>
            Where I stand, what I&apos;m chasing, and the long-term goal ahead.
          </p>
        </div>

        {/* Timeline — vertical */}
        <div
          style={{
            maxWidth: 580,
            width: "100%",
            display: "flex",
            flexDirection: "column",
            gap: "1.5rem",
            maxHeight: "55vh",
            overflowY: "auto",
            paddingRight: "0.5rem",
          }}
        >
          {STAGES.map((stage, i) => (
            <div
              key={stage.id}
              ref={(el) => { itemRefs.current[i] = el; }}
              className="timeline-item"
              style={{ transitionDelay: `${i * 0.1}s` }}
            >
              {/* Left: marker */}
              <div
                className="timeline-marker"
                style={{ background: stage.color, boxShadow: `0 0 8px ${stage.color}80` }}
              />

              {/* Right: content box */}
              <div
                style={{
                  background: "rgba(255,255,255,0.04)",
                  border: `1px solid ${stage.color}30`,
                  borderRadius: 10,
                  padding: "1rem 1.25rem",
                  flex: 1,
                }}
              >
                <div style={{ display: "flex", alignItems: "center", gap: "0.5rem", marginBottom: "0.4rem" }}>
                  <span style={{ fontSize: 16 }}>{stage.icon}</span>
                  <h3 style={{ fontFamily: "var(--font-sans)", color: stage.color, fontSize: "0.9rem", fontWeight: 700, margin: 0, textTransform: "uppercase", letterSpacing: "0.06em" }}>
                    {stage.era}
                  </h3>
                  <span style={{ fontFamily: "var(--font-serif)", color: "rgba(255,255,255,0.35)", fontSize: "0.78rem", marginLeft: "auto", fontStyle: "italic" }}>
                    {stage.age}
                  </span>
                </div>
                <p style={{ fontFamily: "var(--font-sans)", color: "rgba(255,255,255,0.65)", fontSize: "0.88rem", lineHeight: 1.65, margin: 0 }}>
                  {stage.content}
                </p>
              </div>
            </div>
          ))}
        </div>

        <p style={{ fontFamily: "var(--font-serif)", color: "rgba(255,255,255,0.3)", fontSize: "0.75rem", marginTop: "1.5rem", letterSpacing: "0.1em" }}>
          This journey is ongoing, and every step forward matters.
        </p>
      </div>

      {/* Poneglyph — hidden in the clouds */}
      <PoneglyphStone zoneId="zone-3-poneglyph" className="absolute top-[10%] right-[10%]" />
    </section>
  );
}
