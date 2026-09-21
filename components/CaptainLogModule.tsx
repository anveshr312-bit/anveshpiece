"use client";

import React, { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { X } from "lucide-react";
import CaptainLogLoader from "./CaptainLogLoader";
import Zone4_Gears from "./zones/Zone4_Gears";
import Zone5_Challenges from "./zones/Zone5_Challenges";

// ─────────────────────────────────────────────────────────────────────────────
// Sections
// ─────────────────────────────────────────────────────────────────────────────
const SECTIONS = [
  {
    id: "philosophy",
    icon: "⚓",
    title: "Philosophy",
    type: "text",
    content:
      "I believe great software is built at the intersection of clarity, craft, and curiosity. I approach every problem by first understanding the 'why' before jumping to the 'how'. Design and engineering are not separate disciplines — they're two lenses on the same goal: making something that works beautifully.",
  },
  {
    id: "strengths",
    icon: "⚙️",
    title: "Strengths — The Gears",
    type: "component",
    component: <Zone4_Gears />,
  },
  {
    id: "challenges",
    icon: "👁️",
    title: "Challenges — The Five Elders",
    type: "component",
    component: <Zone5_Challenges />,
  },
  {
    id: "behind-build",
    icon: "🔩",
    title: "Behind the Build",
    type: "text",
    content:
      "This portfolio was built with Next.js 14, GSAP ScrollTrigger for the horizontal scroll engine, and Framer Motion for UI interactions. The One Piece theme wasn't a gimmick — it was a constraint that forced me to be creative with every design decision.",
  },
  {
    id: "beyond-code",
    icon: "🌊",
    title: "Beyond Code",
    type: "text",
    content:
      "When I'm not building, I'm reading, sketching ideas, or watching something that fires up my imagination. I believe diverse inputs create better outputs — the best interfaces I've built were inspired by things completely outside of tech.",
  },
];

// ─────────────────────────────────────────────────────────────────────────────
// Component
// ─────────────────────────────────────────────────────────────────────────────
interface Props {
  onClose: () => void;
}

export default function CaptainLogModule({ onClose }: Props) {
  const [loading, setLoading] = useState(true);
  const [activeSection, setActiveSection] = useState("philosophy");

  if (loading) {
    return <CaptainLogLoader onDone={() => setLoading(false)} />;
  }

  const active = SECTIONS.find((s) => s.id === activeSection)!;

  return (
    <AnimatePresence>
      <motion.div
        key="captain-log"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={{ duration: 0.5 }}
        style={{
          position: "fixed",
          inset: 0,
          zIndex: 9995,
          background: "radial-gradient(ellipse at top left, #1a0a0a 0%, #0d0d1a 100%)",
          display: "flex",
          flexDirection: "column",
          overflow: "hidden",
        }}
      >
        {/* Header */}
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            padding: "1.5rem 2rem",
            borderBottom: "1px solid rgba(251,191,36,0.15)",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: "0.75rem" }}>
            <span style={{ fontSize: 24 }}>📜</span>
            <h1
              style={{
                fontFamily: "var(--font-serif)",
                color: "#fbbf24",
                fontSize: "1.5rem",
                fontWeight: 700,
                letterSpacing: "0.05em",
                margin: 0,
              }}
            >
              The Hidden Realm — Captain&apos;s Log
            </h1>
          </div>
          <button
            onClick={onClose}
            style={{
              background: "rgba(255,255,255,0.05)",
              border: "1px solid rgba(255,255,255,0.1)",
              borderRadius: "50%",
              width: 40,
              height: 40,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              cursor: "pointer",
              color: "white",
            }}
          >
            <X size={20} />
          </button>
        </div>

        {/* Main Body */}
        <div style={{ display: "flex", flex: 1, overflow: "hidden" }}>
          {/* Sidebar */}
          <div
            style={{
              width: 320,
              borderRight: "1px solid rgba(251,191,36,0.1)",
              padding: "2rem 1rem",
              background: "rgba(0,0,0,0.2)",
              display: "flex",
              flexDirection: "column",
              gap: "0.5rem",
            }}
          >
            {SECTIONS.map((section) => (
              <button
                key={section.id}
                onClick={() => setActiveSection(section.id)}
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: "1rem",
                  padding: "1rem",
                  borderRadius: "8px",
                  border: "none",
                  cursor: "pointer",
                  textAlign: "left",
                  width: "100%",
                  transition: "all 0.3s ease",
                  background: activeSection === section.id ? "rgba(251,191,36,0.15)" : "transparent",
                  color: activeSection === section.id ? "#fbbf24" : "rgba(255,255,255,0.5)",
                }}
              >
                <span style={{ fontSize: 20 }}>{section.icon}</span>
                <span style={{ fontWeight: 600, fontSize: "0.95rem" }}>{section.title}</span>
              </button>
            ))}
          </div>

          {/* Content Area */}
          <div style={{ flex: 1, padding: "3rem", overflowY: "auto", position: "relative" }}>
            <AnimatePresence mode="wait">
              <motion.div
                key={activeSection}
                initial={{ opacity: 0, x: 20 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -20 }}
                transition={{ duration: 0.4 }}
                style={{ height: "100%" }}
              >
                {active.type === "component" ? (
                  active.component
                ) : (
                  <div style={{ maxWidth: 800 }}>
                    <h2
                      style={{
                        fontFamily: "var(--font-serif)",
                        color: "#fbbf24",
                        fontSize: "2.5rem",
                        marginBottom: "1.5rem",
                      }}
                    >
                      {active.title}
                    </h2>
                    <p
                      style={{
                        fontFamily: "var(--font-sans)",
                        color: "rgba(255,255,255,0.65)",
                        fontSize: "1.1rem",
                        lineHeight: 1.8,
                        whiteSpace: "pre-line",
                      }}
                    >
                      {active.content}
                    </p>
                  </div>
                )}
              </motion.div>
            </AnimatePresence>
          </div>
        </div>

        {/* Return Button */}
        <button
          onClick={onClose}
          style={{
            position: "fixed",
            bottom: "2rem",
            right: "2rem",
            zIndex: 100,
            background: "#fbbf24",
            color: "#0a192f",
            padding: "0.75rem 2rem",
            borderRadius: "4px",
            fontFamily: "var(--font-sans)",
            fontWeight: 700,
            fontSize: "1rem",
            boxShadow: "0 4px 20px rgba(251,191,36,0.3)",
            cursor: "pointer",
            border: "none",
          }}
        >
          Return to the Journey
        </button>
      </motion.div>
    </AnimatePresence>
  );
}
