"use client";

import React, { useEffect, useRef, useState } from "react";

/**
 * CaptainLogLoader — same structure as GlobalLoader but styled as a separate
 * "Captain's Log" branded loader. Triggered only before CaptainLogModule opens.
 */
export default function CaptainLogLoader({ onDone }: { onDone: () => void }) {
  const [progress, setProgress] = useState(0);
  const [visible, setVisible] = useState(true);

  useEffect(() => {
    let current = 0;
    const interval = setInterval(() => {
      current += Math.random() * 15 + 5;
      if (current >= 100) {
        current = 100;
        setProgress(100);
        clearInterval(interval);
        setTimeout(() => {
          setVisible(false);
          setTimeout(onDone, 400);
        }, 250);
      } else {
        setProgress(Math.floor(current));
      }
    }, 100);
    return () => clearInterval(interval);
  }, [onDone]);

  return (
    <div
      className={`global-loader ${!visible ? "fade-out" : ""}`}
      style={{ background: "linear-gradient(135deg, #1a0a0a 0%, #2d1010 100%)" }}
      aria-label="Loading Captain's Log"
    >
      <div style={{ fontSize: 48 }}>📜</div>
      <p
        style={{
          color: "rgba(251,191,36,0.9)",
          fontFamily: "var(--font-serif)",
          fontSize: "0.85rem",
          letterSpacing: "0.2em",
          textTransform: "uppercase",
          marginTop: "1rem",
        }}
      >
        Deciphering Captain&apos;s Log…
      </p>
      <div className="loader-bar-track" role="progressbar" aria-valuenow={progress} aria-valuemin={0} aria-valuemax={100}>
        <div
          className="loader-bar-fill"
          style={{
            width: `${progress}%`,
            background: "linear-gradient(90deg, #ef4444, #dc2626)",
          }}
        />
      </div>
      <p style={{ color: "rgba(255,255,255,0.3)", fontSize: "0.7rem", marginTop: "0.75rem", fontFamily: "monospace" }}>
        {progress}%
      </p>
    </div>
  );
}
