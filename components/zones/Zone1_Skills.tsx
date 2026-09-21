"use client";

import React, { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { PoneglyphStone } from "../PoneglyphSystem";
import { useScrollController } from "../ScrollController";

// ─────────────────────────────────────────────────────────────────────────────
// Data — same shape as mohitvirli Project tiles
// ─────────────────────────────────────────────────────────────────────────────
const SKILLS = [
  {
    id: "frontend",
    title: "Frontend",
    date: "Primary Stack",
    subtext:
      "React · Next.js · TypeScript · Three.js · Framer Motion · Tailwind CSS",
  },
  {
    id: "backend",
    title: "Backend",
    date: "Systems Layer",
    subtext:
      "Node.js · Express · Python · REST APIs · GraphQL · WebSockets",
  },
  {
    id: "database",
    title: "Databases",
    date: "Data Layer",
    subtext:
      "PostgreSQL · MongoDB · Redis · Firebase · Supabase",
  },
  {
    id: "cloud",
    title: "Cloud & DevOps",
    date: "Infrastructure",
    subtext:
      "AWS · Docker · CI/CD · Vercel · Linux · GitHub Actions",
  },
];

// ─────────────────────────────────────────────────────────────────────────────
// Skill Tile — mirrors ProjectTile from mohitvirli (2D HTML version)
// ─────────────────────────────────────────────────────────────────────────────
function SkillTile({
  skill,
  index,
  activeId,
  isZoneActive,
}: {
  skill: (typeof SKILLS)[0];
  index: number;
  activeId: number | null;
  isZoneActive: boolean;
}) {
  const [hovered, setHovered] = useState(false);
  const isTop = index < 2;

  return (
    <motion.div
      key={skill.id}
      initial={{ y: 60, opacity: 0 }}
      animate={{
        y: isZoneActive ? 0 : 60,
        opacity: isZoneActive ? 1 : 0,
      }}
      transition={{
        duration: 0.7,
        delay: isZoneActive ? index * 0.1 : 0,
        ease: [0.16, 1, 0.3, 1],
      }}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      style={{
        position: "relative",
        width: "clamp(160px, 18vw, 260px)",
        aspectRatio: "4.2 / 2.8",
        cursor: "default",
        flexShrink: 0,
      }}
    >
      {/* Main card — white, semi-transparent, black edges */}
      <motion.div
        animate={{
          scale: hovered ? 1.18 : 1,
          z: hovered ? 30 : 0,
        }}
        transition={{ duration: 0.2, ease: "easeOut" }}
        style={{
          position: "relative",
          width: "100%",
          height: "100%",
          background: hovered
            ? "rgba(255, 255, 255, 0.92)"
            : "rgba(255, 255, 255, 0.22)",
          border: "1.5px solid #111",
          boxShadow: hovered
            ? "0 8px 32px rgba(0,0,0,0.35)"
            : "0 2px 8px rgba(0,0,0,0.18)",
          overflow: "hidden",
          transition: "background 0.2s ease, box-shadow 0.2s ease",
        }}
      >
        {/* Date tag — top-left */}
        <motion.div
          animate={{
            y: hovered ? (isTop ? 8 : -8) : 0,
          }}
          transition={{ duration: 0.2 }}
          style={{
            position: "absolute",
            top: isTop ? "auto" : 8,
            bottom: isTop ? 8 : "auto",
            left: 10,
            display: "flex",
            alignItems: "center",
          }}
        >
          <div
            style={{
              border: "1px solid #111",
              padding: "2px 8px",
              background: "transparent",
            }}
          >
            <span
              style={{
                fontFamily: "var(--font-sans)",
                fontSize: "0.6rem",
                letterSpacing: "0.12em",
                color: "#111",
                textTransform: "uppercase",
                fontWeight: 600,
              }}
            >
              {skill.date}
            </span>
          </div>
        </motion.div>

        {/* Description text — appears on hover */}
        <AnimatePresence>
          {hovered && (
            <motion.p
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.25 }}
              style={{
                position: "absolute",
                top: "50%",
                left: "50%",
                transform: "translate(-50%, -50%)",
                width: "80%",
                fontFamily: "var(--font-sans)",
                fontSize: "0.62rem",
                lineHeight: 1.65,
                color: "#111",
                textAlign: "center",
                letterSpacing: "0.04em",
                margin: 0,
                pointerEvents: "none",
              }}
            >
              {skill.subtext}
            </motion.p>
          )}
        </AnimatePresence>

        {/* Title — bottom of card */}
        <motion.div
          animate={{
            y: hovered ? 8 : 0,
          }}
          transition={{ duration: 0.2 }}
          style={{
            position: "absolute",
            bottom: 0,
            left: 0,
            right: 0,
            padding: "6px 10px",
          }}
        >
          <p
            style={{
              fontFamily: "var(--font-sans)",
              fontSize: "clamp(0.8rem, 1.2vw, 1rem)",
              fontWeight: 700,
              color: "#111",
              margin: 0,
              letterSpacing: "0.02em",
              textTransform: "uppercase",
            }}
          >
            {skill.title}
          </p>
        </motion.div>
      </motion.div>
    </motion.div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Zone: Arsenal
// ─────────────────────────────────────────────────────────────────────────────
export default function Zone1_Skills() {
  const { currentZone } = useScrollController();
  const isActive = currentZone === 1;

  return (
    <section
      id="zone-1"
      className="w-screen h-screen flex-shrink-0 relative flex flex-col items-center justify-center overflow-hidden"
      style={{ background: "transparent" }}
    >
      {/* Section label — top center, matches mohitvirli "EXPERIENCE" label style */}
      <AnimatePresence>
        {isActive && (
          <motion.div
            key="arsenal-header"
            initial={{ opacity: 0, y: -15 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -15 }}
            transition={{ duration: 0.6, delay: 0.1 }}
            style={{
              position: "absolute",
              top: "clamp(1.5rem, 4vh, 3rem)",
              left: "50%",
              transform: "translateX(-50%)",
              zIndex: 30,
              textAlign: "center",
              pointerEvents: "none",
            }}
          >
            {"ARSENAL".split("").map((char, i) => (
              <motion.span
                key={i}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.15 + i * 0.05, duration: 0.4 }}
                style={{
                  display: "inline-block",
                  fontFamily: "var(--font-sans)",
                  fontSize: "clamp(1rem, 2vw, 1.5rem)",
                  fontWeight: 700,
                  letterSpacing: "0.35em",
                  color: "#111",
                  textShadow: "0 1px 4px rgba(255,255,255,0.6)",
                }}
              >
                {char}
              </motion.span>
            ))}
          </motion.div>
        )}
      </AnimatePresence>

      {/* Card grid — 2×2 layout, hugs the left and right, space in center for Luffy on Sunny */}
      <div
        style={{
          position: "absolute",
          inset: 0,
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          padding: "0 clamp(1.5rem, 4vw, 5rem)",
          pointerEvents: "none",
          zIndex: 20,
        }}
      >
        {/* Left column — 2 cards */}
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            gap: "clamp(1rem, 2.5vh, 2rem)",
            pointerEvents: "auto",
          }}
        >
          {SKILLS.slice(0, 2).map((skill, i) => (
            <SkillTile
              key={skill.id}
              skill={skill}
              index={i}
              activeId={null}
              isZoneActive={isActive}
            />
          ))}
        </div>

        {/* Right column — 2 cards */}
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            gap: "clamp(1rem, 2.5vh, 2rem)",
            pointerEvents: "auto",
          }}
        >
          {SKILLS.slice(2, 4).map((skill, i) => (
            <SkillTile
              key={skill.id}
              skill={skill}
              index={i + 2}
              activeId={null}
              isZoneActive={isActive}
            />
          ))}
        </div>
      </div>

      {/* Poneglyph */}
      <PoneglyphStone
        zoneId="zone-1-poneglyph"
        className="absolute top-[10%] right-[5%] z-[60]"
      />
    </section>
  );
}
