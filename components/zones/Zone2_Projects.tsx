"use client";

import React, { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Github, ExternalLink, X } from "lucide-react";
import { PoneglyphStone } from "../PoneglyphSystem";

// ─────────────────────────────────────────────────────────────────────────────
// Migrated project data from Zone8_Project
// ─────────────────────────────────────────────────────────────────────────────
const PROJECTS = [
  {
    id: 1,
    title: "Thousand Sunny",
    version: "Portfolio V1",
    bounty: "1,500,000,000",
    description:
      '"This project taught me how to think about user experience as a journey, not just a collection of screens. I focused on storytelling, interaction, and smooth navigation using modern frontend tools."',
    tech: ["Next.js 14", "TypeScript", "TailwindCSS", "Framer Motion", "GSAP"],
    challenges:
      "Implementing smooth horizontal scroll with GSAP while keeping mobile performance acceptable required significant architectural decisions and testing.",
    learnings:
      "Narrative-driven UI design, performance budgets, and the importance of designing for mobile first even when building a desktop-focused experience.",
    links: {
      code: "https://github.com/anveshr312-bit/onepiece-portfolio-anvesh",
      live: "https://anvesh-rathore-portfolio.pages.dev",
    },
    rotate: -2,
    image: "/images/zone8/poster_frame.webp",
  },
  {
    id: 2,
    title: "Mystery Vessel",
    version: "Unidentified",
    bounty: "???",
    description:
      "An upcoming project currently in the planning phase. This space is reserved for an idea I want to execute with stronger fundamentals, clearer scope, and real-world usefulness.",
    tech: ["To be determined"],
    challenges: "Defining scope and choosing the right stack for the problem.",
    learnings: "Planning and problem definition are engineering skills too.",
    links: { code: null, live: null, note: "Not deployed yet" },
    rotate: 1.5,
    image: "/images/zone8/wanted_poster_1.webp",
  },
  {
    id: 3,
    title: "Classified",
    version: "Top Secret",
    bounty: "???",
    description:
      "A future experimental project reserved for when my skills mature further. Intended to push beyond comfort zones and explore more complex ideas.",
    tech: ["Reserved"],
    challenges: "Skill growth and building prerequisites.",
    learnings: "Depth, complexity, and long-term thinking.",
    links: { code: null, live: null, note: "Not deployed yet" },
    rotate: 2.5,
    image: "/images/zone8/wanted_poster_2.webp",
  },
];

// ─────────────────────────────────────────────────────────────────────────────
// Component
// ─────────────────────────────────────────────────────────────────────────────
export default function Zone2_Projects() {
  const [activeId, setActiveId] = useState<number | null>(null);

  const handlePosterClick = (id: number) => {
    setActiveId((prev) => (prev === id ? null : id));
  };

  const activeProject = PROJECTS.find((p) => p.id === activeId) ?? null;

  return (
    <section
      id="zone-2"
      className="w-screen h-screen flex-shrink-0 relative flex items-center justify-center overflow-hidden"
      style={{ background: "transparent" }}
    >
      {/* Background */}
      <div className="absolute inset-0 pointer-events-none">
        <img
          src="/images/zone8/background.webp"
          alt="Marine Archive"
          className="w-full h-full object-cover opacity-20"
        />
        <div className="absolute inset-0 bg-[#083e57]/30" />
      </div>

      {/* Header */}
      <div
        style={{
          position: "absolute",
          top: "2rem",
          left: "50%",
          transform: "translateX(-50%)",
          textAlign: "center",
          zIndex: 10,
          background: "rgba(0, 0, 0, 0.4)",
          backdropFilter: "blur(8px)",
          padding: "1rem 2rem",
          borderRadius: "16px",
          border: "1px solid rgba(255,255,255,0.1)",
          boxShadow: "0 8px 32px rgba(0,0,0,0.3)",
        }}
      >
        <p style={{ fontFamily: "var(--font-serif)", color: "rgba(251,191,36,0.8)", fontSize: "0.75rem", letterSpacing: "0.2em", textTransform: "uppercase" }}>
          Marine Archive
        </p>
        <h2 style={{ fontFamily: "var(--font-serif)", color: "white", fontSize: "clamp(1.8rem,3vw,2.5rem)", margin: 0, textShadow: "0 2px 10px rgba(0,0,0,0.8)" }}>
          Projects
        </h2>
      </div>

      {/* Poster Board */}
      <div
        style={{
          position: "relative",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          gap: "2rem",
          zIndex: 10,
          padding: "0 2rem",
          pointerEvents: "none", // Allow clicks to pass through gaps
        }}
      >
        {PROJECTS.map((project) => {
          const isActive = activeId === project.id;
          const isBlurred = activeId !== null && !isActive;

          return (
            <motion.div
              key={project.id}
              id={`project-poster-${project.id}`}
              onClick={() => handlePosterClick(project.id)}
              style={{
                rotate: project.rotate,
                cursor: "pointer",
                width: "clamp(160px, 18vw, 240px)",
                aspectRatio: "3/4.2",
                flexShrink: 0,
                position: "relative",
                borderRadius: 4,
                overflow: "hidden",
                boxShadow: "0 8px 32px rgba(0,0,0,0.5)",
                pointerEvents: "auto", // Keep posters interactive
              }}
              animate={{
                scale: isActive ? 1.15 : 1,
                opacity: isBlurred ? 0.35 : 1,
                filter: isBlurred ? "blur(2px)" : "blur(0px)",
                zIndex: isActive ? 30 : 10,
              }}
              whileHover={!isActive ? { scale: 1.05 } : {}}
              transition={{ duration: 0.3 }}
            >
              {/* Poster image */}
              <img
                src={project.image}
                alt={project.title}
                style={{ width: "100%", height: "100%", objectFit: "cover" }}
              />
              {/* Title overlay */}
              <div
                style={{
                  position: "absolute",
                  bottom: 0,
                  left: 0,
                  right: 0,
                  background: "linear-gradient(to top, rgba(0,0,0,0.85), transparent)",
                  padding: "1rem 0.75rem 0.75rem",
                }}
              >
                <p style={{ color: "#fbbf24", fontFamily: "var(--font-serif)", fontSize: "0.85rem", fontWeight: 700, margin: 0 }}>
                  {project.title}
                </p>
                <p style={{ color: "rgba(255,255,255,0.5)", fontFamily: "var(--font-serif)", fontSize: "0.7rem", margin: "2px 0 0" }}>
                  ฿{project.bounty}
                </p>
              </div>
            </motion.div>
          );
        })}
      </div>

      {/* Ship Log Panel — slides in from right */}
      <div
        className={`ship-log-panel ${activeProject ? "open" : "closed"}`}
        style={{
          position: "absolute",
          top: 0,
          right: 0,
          width: "clamp(300px, 40vw, 480px)",
          height: "100%",
          background: "linear-gradient(135deg, #F7EFE2 0%, #EDE0D0 100%)",
          zIndex: 40,
          padding: "2rem",
          display: "flex",
          flexDirection: "column",
          overflowY: "auto",
        }}
      >
        {activeProject && (
          <AnimatePresence mode="wait">
            <motion.div
              key={activeProject.id}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.25 }}
            >
              {/* Close button */}
              <button
                id="ship-log-close"
                onClick={() => setActiveId(null)}
                style={{
                  position: "absolute",
                  top: "1rem",
                  right: "1rem",
                  background: "none",
                  border: "none",
                  cursor: "pointer",
                  color: "#0B2340",
                  opacity: 0.5,
                }}
                aria-label="Close panel"
              >
                <X size={20} />
              </button>

              <div style={{ borderBottom: "2px solid rgba(11,35,64,0.12)", paddingBottom: "1rem", marginBottom: "1rem" }}>
                <p style={{ fontFamily: "var(--font-serif)", color: "#D8A84A", fontSize: "0.7rem", letterSpacing: "0.15em", textTransform: "uppercase" }}>
                  Ship Log · Vol.{activeProject.id}
                </p>
                <h3 style={{ fontFamily: "var(--font-serif)", color: "#0B2340", fontSize: "1.6rem", margin: "0.25rem 0 0" }}>
                  {activeProject.title}
                </h3>
                <p style={{ fontFamily: "var(--font-serif)", color: "rgba(11,35,64,0.6)", fontSize: "0.85rem", fontStyle: "italic" }}>
                  {activeProject.version}
                </p>
              </div>

              {/* Description */}
              <p style={{ fontFamily: "var(--font-serif)", color: "#0B2340", fontSize: "0.95rem", lineHeight: 1.7, marginBottom: "1.25rem" }}>
                {activeProject.description}
              </p>

              {/* Tech */}
              <div style={{ marginBottom: "1rem" }}>
                <h4 style={{ fontFamily: "var(--font-sans)", color: "#0B2340", fontSize: "0.75rem", textTransform: "uppercase", letterSpacing: "0.12em", marginBottom: "0.5rem" }}>
                  Tech Stack
                </h4>
                <div style={{ display: "flex", flexWrap: "wrap", gap: "0.4rem" }}>
                  {activeProject.tech.map((t) => (
                    <span
                      key={t}
                      style={{
                        background: "rgba(11,35,64,0.08)",
                        border: "1px solid rgba(11,35,64,0.15)",
                        borderRadius: 4,
                        padding: "2px 8px",
                        fontSize: "0.75rem",
                        fontFamily: "var(--font-sans)",
                        color: "#0B2340",
                      }}
                    >
                      {t}
                    </span>
                  ))}
                </div>
              </div>

              {/* Challenges */}
              <div style={{ marginBottom: "1rem" }}>
                <h4 style={{ fontFamily: "var(--font-sans)", color: "#0B2340", fontSize: "0.75rem", textTransform: "uppercase", letterSpacing: "0.12em", marginBottom: "0.4rem" }}>
                  Challenges
                </h4>
                <p style={{ fontFamily: "var(--font-serif)", color: "rgba(11,35,64,0.75)", fontSize: "0.88rem", lineHeight: 1.6 }}>
                  {activeProject.challenges}
                </p>
              </div>

              {/* Learnings */}
              <div style={{ marginBottom: "1.5rem" }}>
                <h4 style={{ fontFamily: "var(--font-sans)", color: "#0B2340", fontSize: "0.75rem", textTransform: "uppercase", letterSpacing: "0.12em", marginBottom: "0.4rem" }}>
                  Learnings
                </h4>
                <p style={{ fontFamily: "var(--font-serif)", color: "rgba(11,35,64,0.75)", fontSize: "0.88rem", lineHeight: 1.6 }}>
                  {activeProject.learnings}
                </p>
              </div>

              {/* Buttons */}
              <div style={{ display: "flex", gap: "0.75rem" }}>
                {activeProject.links.code ? (
                  <a
                    href={activeProject.links.code}
                    target="_blank"
                    rel="noopener noreferrer"
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: "6px",
                      background: "#0B2340",
                      color: "#F7EFE2",
                      padding: "0.5rem 1.25rem",
                      fontSize: "0.78rem",
                      fontFamily: "var(--font-sans)",
                      fontWeight: 700,
                      textTransform: "uppercase",
                      borderRadius: 4,
                      textDecoration: "none",
                    }}
                  >
                    <Github size={13} /> Code
                  </a>
                ) : (
                  <button disabled style={{ opacity: 0.35, display: "flex", alignItems: "center", gap: 6, padding: "0.5rem 1.25rem", fontSize: "0.78rem", fontFamily: "var(--font-sans)", fontWeight: 700, textTransform: "uppercase", borderRadius: 4, border: "1px solid rgba(11,35,64,0.2)", background: "transparent", color: "#0B2340", cursor: "not-allowed" }}>
                    <Github size={13} /> Code
                  </button>
                )}
                {activeProject.links.live ? (
                  <a
                    href={activeProject.links.live}
                    target="_blank"
                    rel="noopener noreferrer"
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: "6px",
                      border: "2px solid #0B2340",
                      color: "#0B2340",
                      padding: "0.5rem 1.25rem",
                      fontSize: "0.78rem",
                      fontFamily: "var(--font-sans)",
                      fontWeight: 700,
                      textTransform: "uppercase",
                      borderRadius: 4,
                      textDecoration: "none",
                    }}
                  >
                    <ExternalLink size={13} /> Live
                  </a>
                ) : (
                  <button disabled style={{ opacity: 0.35, display: "flex", alignItems: "center", gap: 6, padding: "0.5rem 1.25rem", fontSize: "0.78rem", fontFamily: "var(--font-sans)", fontWeight: 700, textTransform: "uppercase", borderRadius: 4, border: "1px solid rgba(11,35,64,0.2)", background: "transparent", color: "#0B2340", cursor: "not-allowed" }}>
                    <ExternalLink size={13} /> Live
                  </button>
                )}
              </div>
            </motion.div>
          </AnimatePresence>
        )}
      </div>

      {/* Poneglyph — hidden behind project board */}
      <PoneglyphStone zoneId="zone-2-poneglyph" />
    </section>
  );
}
