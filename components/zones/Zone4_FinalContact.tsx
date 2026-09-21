"use client";

import React, { useRef, useState, useEffect } from "react";
import { Mail, Instagram } from "lucide-react";
import gsap from "gsap";

// ─────────────────────────────────────────────────────────────────────────────
// Luffy SVG Fallback (lightweight 2D — used always on mobile, and as fallback)
// ─────────────────────────────────────────────────────────────────────────────
function LuffySVG({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 120 180"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      style={{ width: 90, height: 135 }}
      aria-label="Luffy giving thumbs up"
    >
      {/* Body */}
      <ellipse cx="60" cy="110" rx="28" ry="35" fill="#e63946" />
      {/* Head */}
      <circle cx="60" cy="62" r="26" fill="#f4a261" />
      {/* Eyes */}
      <ellipse cx="52" cy="60" rx="4" ry="5" fill="black" />
      <ellipse cx="68" cy="60" rx="4" ry="5" fill="black" />
      <circle cx="53" cy="58" r="1.5" fill="white" />
      <circle cx="69" cy="58" r="1.5" fill="white" />
      {/* Smile */}
      <path d="M 50 72 Q 60 82 70 72" stroke="black" strokeWidth="2.5" fill="none" strokeLinecap="round" />
      {/* Scar under left eye */}
      <line x1="52" y1="66" x2="52" y2="70" stroke="#e63946" strokeWidth="2" strokeLinecap="round" />
      {/* Straw hat */}
      <ellipse cx="60" cy="38" rx="34" ry="7" fill="#f5c518" />
      <ellipse cx="60" cy="36" rx="20" ry="16" fill="#f5c518" />
      <ellipse cx="60" cy="38" rx="34" ry="5" fill="#c9a000" opacity="0.5" />
      <rect x="40" y="29" width="40" height="3" rx="2" fill="#e63946" />
      {/* Arm — stretched right (thumbs up gesture) */}
      <rect x="85" y="95" width="28" height="9" rx="5" fill="#f4a261" />
      {/* Thumb up fist */}
      <ellipse cx="118" cy="94" rx="9" ry="10" fill="#f4a261" />
      <rect x="113" y="82" width="7" height="14" rx="4" fill="#f4a261" />
      {/* Left arm */}
      <rect x="7" y="95" width="26" height="9" rx="5" fill="#f4a261" />
      {/* Legs */}
      <rect x="44" y="140" width="12" height="30" rx="6" fill="#233d7b" />
      <rect x="64" y="140" width="12" height="30" rx="6" fill="#233d7b" />
    </svg>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Bottle SVG
// ─────────────────────────────────────────────────────────────────────────────
function BottleSVG({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 60 120" xmlns="http://www.w3.org/2000/svg" className={className} style={{ width: 48, height: 96 }} aria-label="Bottle">
      {/* Bottle neck */}
      <rect x="23" y="5" width="14" height="20" rx="4" fill="#7fb3c8" opacity="0.85" />
      {/* Cork */}
      <rect x="24" y="2" width="12" height="8" rx="3" fill="#c8a86b" />
      {/* Bottle body */}
      <ellipse cx="30" cy="80" rx="22" ry="40" fill="#7fb3c8" opacity="0.75" />
      {/* Highlight */}
      <ellipse cx="22" cy="65" rx="5" ry="15" fill="white" opacity="0.2" />
      {/* Rolled paper inside */}
      <ellipse cx="30" cy="75" rx="8" ry="12" fill="#f4e6c8" opacity="0.8" />
    </svg>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Zone4 FinalContact
// ─────────────────────────────────────────────────────────────────────────────
export default function Zone4_FinalContact() {
  const [form, setForm] = useState({ name: "", email: "", message: "" });
  const [isAnimating, setIsAnimating] = useState(false);
  const [showLuffy, setShowLuffy] = useState(false);
  const [luffyOpacity, setLuffyOpacity] = useState(0);
  const [statusMsg, setStatusMsg] = useState<{ type: "success" | "error"; text: string } | null>(null);
  const [isMobile, setIsMobile] = useState(false);
  
  const sectionRef = useRef<HTMLElement>(null);
  const paperRef = useRef<HTMLDivElement>(null);
  const bottleRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const check = () => setIsMobile(window.innerWidth < 768);
    check();
    window.addEventListener("resize", check);
    return () => window.removeEventListener("resize", check);
  }, []);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    setForm((prev) => ({ ...prev, [e.target.name]: e.target.value }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isAnimating) return;

    setIsAnimating(true);
    setStatusMsg(null);

    // GSAP Timeline
    const tl = gsap.timeline({
      onComplete: () => {
        setIsAnimating(false);
        setForm({ name: "", email: "", message: "" });
        setStatusMsg({ type: "success", text: "Message sent across the sea! ✦" });
        setTimeout(() => setStatusMsg(null), 3000);
      }
    });

    // t=0: paper scaleY
    tl.to(paperRef.current, { scaleY: 0.1, duration: 0.3, ease: "power2.inOut" }, 0);

    // t=0.3s: translate paper into bottle
    tl.to(paperRef.current, { y: 60, opacity: 0, duration: 0.3, ease: "power2.in" }, 0.3);

    // t=0.6s: bottle translateX + rotate
    tl.to(bottleRef.current, { x: 300, rotate: -30, opacity: 0, duration: 0.6, ease: "power2.in" }, 0.6);

    // t=0.8s: render Luffy
    tl.call(() => setShowLuffy(true), [], 0.8);

    // t=1.0s: Luffy fade in
    tl.to(".luffy-container", { opacity: 1, duration: 0.3 }, 1.0);

    // t=1.5s: Luffy fade out
    tl.to(".luffy-container", { opacity: 0, duration: 0.3 }, 1.5);
    tl.call(() => setShowLuffy(false), [], 1.8);
  };

  return (
    <section
      id="zone-4"
      ref={sectionRef}
      className="w-screen h-screen flex-shrink-0 relative flex items-center justify-center overflow-hidden"
    >
      {/* Background — sunset gradient + image */}
      <div className="absolute inset-0">
        <img
          src="/images/zone10bg.webp"
          alt="Final Contact Background"
          className="w-full h-full object-cover"
          style={{ opacity: 0.4 }}
        />
        <div className="absolute inset-0 zone4-sunset" style={{ opacity: 0.75 }} />
      </div>

      {/* Content */}
      <div
        style={{
          position: "relative",
          zIndex: 10,
          display: "flex",
          gap: "4rem",
          alignItems: "flex-start",
          width: "100%",
          maxWidth: 980,
          padding: "0 2rem",
        }}
        className="zone4-layout"
      >
        <div style={{ flex: 1, minWidth: 0 }}>
          <h2 style={{ fontFamily: "var(--font-serif)", fontSize: "clamp(2rem,4vw,3rem)", color: "white", marginBottom: "2rem" }}>
            Get in Touch
          </h2>
          <form onSubmit={handleSubmit} style={{ display: "flex", flexDirection: "column", gap: "1rem", maxWidth: 440 }}>
            <input
              type="text"
              name="name"
              value={form.name}
              onChange={handleChange}
              placeholder="Name"
              required
              disabled={isAnimating}
              style={{
                background: "rgba(255,255,255,0.06)",
                border: "1px solid rgba(255,255,255,0.2)",
                padding: "0.8rem",
                color: "white",
                borderRadius: 4,
              }}
            />
            <input
              type="email"
              name="email"
              value={form.email}
              onChange={handleChange}
              placeholder="Email"
              required
              disabled={isAnimating}
              style={{
                background: "rgba(255,255,255,0.06)",
                border: "1px solid rgba(255,255,255,0.2)",
                padding: "0.8rem",
                color: "white",
                borderRadius: 4,
              }}
            />
            <textarea
              name="message"
              value={form.message}
              onChange={handleChange}
              placeholder="Message"
              rows={4}
              required
              disabled={isAnimating}
              style={{
                background: "rgba(255,255,255,0.06)",
                border: "1px solid rgba(255,255,255,0.2)",
                padding: "0.8rem",
                color: "white",
                borderRadius: 4,
                resize: "none",
              }}
            />
            <button
              type="submit"
              disabled={isAnimating}
              style={{
                background: "#fbbf24",
                color: "#0a192f",
                padding: "1rem",
                border: "none",
                fontWeight: 700,
                cursor: isAnimating ? "not-allowed" : "pointer",
                borderRadius: 4,
              }}
            >
              {isAnimating ? "Sending..." : "Send Message"}
            </button>
          </form>
          {statusMsg && (
            <p style={{ color: statusMsg.type === "success" ? "#fbbf24" : "#f87171", marginTop: "1rem" }}>
              {statusMsg.text}
            </p>
          )}
        </div>

        {/* Animation Stage */}
        <div style={{ flex: 1, position: "relative", height: 400, display: "flex", alignItems: "center", justifyContent: "center" }}>
          {/* Paper */}
          <div ref={paperRef} style={{ position: "absolute", zIndex: 2 }}>
            <svg viewBox="0 0 60 80" style={{ width: 60, height: 80 }}>
              <rect x="5" y="5" width="50" height="70" fill="#f4e6c8" rx="4" />
              <line x1="15" y1="20" x2="45" y2="20" stroke="#c8a86b" strokeWidth="2" />
              <line x1="15" y1="35" x2="45" y2="35" stroke="#c8a86b" strokeWidth="2" />
              <line x1="15" y1="50" x2="40" y2="50" stroke="#c8a86b" strokeWidth="2" />
            </svg>
          </div>

          {/* Bottle */}
          <div ref={bottleRef} style={{ position: "absolute", zIndex: 1 }}>
            <BottleSVG />
          </div>

          {/* Luffy */}
          {showLuffy && (
            <div className="luffy-container" style={{ opacity: 0, position: "absolute", zIndex: 3 }}>
              {isMobile ? (
                <LuffySVG />
              ) : (
                <iframe
                  src="https://sketchfab.com/models/c8b0d4948813489f9c6980678cdaea46/embed?autostart=1&ui_controls=0&ui_infos=0&transparent=1"
                  style={{ width: 300, height: 300, border: 0 }}
                  allow="autoplay; fullscreen; vr"
                />
              )}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
