"use client";

import React from "react";
import { motion } from "framer-motion";
import { useScrollController } from "../ScrollController";
import { RotateCcw } from "lucide-react";

const ZONE_LABELS = ["01 VOYAGE", "02 ARSENAL", "03 ARCHIVE", "04 HORIZON", "05 CONTACT"];

interface NavbarProps {
  totalZones?: number;
}

export default function Navbar({ totalZones = 5 }: NavbarProps) {
  const { currentZone, scrollToZone } = useScrollController();

  return (
    <motion.nav
      id="main-navbar"
      initial={{ opacity: 0, y: -20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.5, delay: 0.3 }}
      style={{
        position: "fixed",
        top: "1.5rem",
        right: "5.5rem", // Leaves room for AudioController at right: 1.5rem
        zIndex: 9985,
        display: "flex",
        alignItems: "center",
        pointerEvents: "none",
      }}
    >
      <div
        style={{
          background: "#fcf9f2", // Parchment cream
          borderRadius: 4,
          padding: "0.2rem 0.5rem",
          display: "flex",
          gap: "1rem",
          alignItems: "center",
          border: "1px solid rgba(139, 115, 85, 0.4)",
          boxShadow: "0 4px 12px rgba(0,0,0,0.15), inset 0 0 10px rgba(139,115,85,0.1)",
          pointerEvents: "auto",
        }}
      >
        {Array.from({ length: totalZones }).map((_, i) => {
          const isActive = currentZone === i;
          return (
            <button
              key={i}
              id={`nav-zone-${i}`}
              onClick={() => scrollToZone(i)}
              title={`Zone ${i}`}
              className="relative group"
              style={{
                background: "none",
                border: "none",
                cursor: "pointer",
                fontFamily: "var(--font-serif)",
                fontSize: "0.75rem",
                color: isActive ? "#8b1e1e" : "#5a4d42", // Red if active, brown if not
                fontWeight: isActive ? 800 : 500,
                letterSpacing: "0.05em",
                transition: "all 0.25s",
                padding: "0.5rem 0.5rem",
              }}
            >
              {ZONE_LABELS[i]}
              {/* Active Underline */}
              {isActive && (
                <div style={{
                  position: "absolute",
                  bottom: "2px",
                  left: "10%",
                  width: "80%",
                  height: "2px",
                  background: "#8b1e1e",
                  borderRadius: 2
                }} />
              )}
            </button>
          );
        })}
      </div>
    </motion.nav>
  );
}
