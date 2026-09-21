"use client";

import React, {
  useRef,
  useEffect,
  createContext,
  useContext,
  useState,
  useCallback,
} from "react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { MotionValue, useMotionValue } from "framer-motion";

gsap.registerPlugin(ScrollTrigger);

// ─────────────────────────────────────────────────────────────────────────────
// Module-level mutable state — bridges the R3F Canvas boundary
// (R3F <Canvas> creates a separate React reconciler, so React context from
// outside the Canvas is invisible to components inside it. This module-level
// object is directly importable by CameraRig without needing context.)
// Same pattern as OceanState in waterMath.ts.
// ─────────────────────────────────────────────────────────────────────────────
export const ScrollState = {
  progress: 0,
};

// ─────────────────────────────────────────────────────────────────────────────
// Context
// ─────────────────────────────────────────────────────────────────────────────
interface ScrollControllerCtx {
  scrollToZone: (index: number) => void;
  currentZone: number;
  totalZones: number;
  isMobile: boolean;
  scrollProgressRef: React.MutableRefObject<number>;
  scrollProgressMV: MotionValue<number>;
}

const ScrollCtx = createContext<ScrollControllerCtx>({
  scrollToZone: () => {},
  currentZone: 0,
  totalZones: 5,
  isMobile: false,
  scrollProgressRef: { current: 0 },
  scrollProgressMV: null as unknown as MotionValue,
});

export const useScrollController = () => useContext(ScrollCtx);

// ─────────────────────────────────────────────────────────────────────────────
// Component
// ─────────────────────────────────────────────────────────────────────────────
interface Props {
  children: React.ReactNode;  // scroll track zones
  overlay?: React.ReactNode;  // fixed overlays that need the context (e.g. Navbar)
  totalZones?: number;
}

export default function ScrollController({ children, overlay, totalZones = 5 }: Props) {
  const trackRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLDivElement>(null);
  const wrapperRef = useRef<HTMLDivElement>(null);
  const [currentZone, setCurrentZone] = useState(0);
  const scrollProgressRef = useRef(0);
  const scrollProgressMV = useMotionValue(0);
  const [isMobile, setIsMobile] = useState(false);

  // Runtime mobile detection (not just CSS breakpoint)
  useEffect(() => {
    const check = () => setIsMobile(window.innerWidth < 768);
    check();
    window.addEventListener("resize", check);
    return () => window.removeEventListener("resize", check);
  }, []);

  // ── GSAP setup ──────────────────────────────────────────────────────────────
  useEffect(() => {
    if (typeof window === "undefined") return;
    
    // Kill existing triggers before structural change
    ScrollTrigger.getAll().forEach((t) => t.kill());

    if (isMobile) {
      if (trackRef.current) {
        gsap.set(trackRef.current, { clearProps: "all" });
      }
      return;
    }

    const ctx = gsap.context(() => {
      const track = trackRef.current;
      const trigger = triggerRef.current;
      const wrapper = wrapperRef.current;
      if (!track || !trigger || !wrapper) return;

      const containerWidth = totalZones * window.innerWidth;
      gsap.set(track, { width: containerWidth });

      ScrollTrigger.create({
        trigger: trigger,
        start: "top top",
        end: () => `+=${containerWidth - window.innerWidth}`,
        scrub: true,
        pin: wrapper, // Use ref for stable pinning
        pinType: "fixed",
        pinSpacing: true,
        anticipatePin: 1,
        snap: {
          snapTo: 1 / (totalZones - 1),
          duration: { min: 0.2, max: 0.8 },
          delay: 0.1, // Wait 100ms after scrolling stops before snapping
          ease: "power1.inOut"
        },
        onUpdate: (self) => {
          const x = -(self.progress * (containerWidth - window.innerWidth));
          gsap.to(track, { x, duration: 0, overwrite: true });
          setCurrentZone(Math.round(self.progress * (totalZones - 1)));
          scrollProgressRef.current = self.progress;
          scrollProgressMV.set(self.progress);
          ScrollState.progress = self.progress;
        },
      });
    }, triggerRef);

    return () => ctx.revert(); // Safely cleanup everything
  }, [isMobile, totalZones]);

  // ── Navigation ──────────────────────────────────────────────────────────────
  const scrollToZone = useCallback(
    (index: number) => {
      const i = Math.max(0, Math.min(index, totalZones - 1));
      if (isMobile) {
        const zone = document.getElementById(`zone-${i}`);
        if (zone) zone.scrollIntoView({ behavior: "smooth" });
        return;
      }
      const containerWidth = totalZones * window.innerWidth;
      const totalScrollable = containerWidth - window.innerWidth;
      const targetScrollY = (i / (totalZones - 1)) * totalScrollable;
      
      // Cinematic transitions (Voyage↔Arsenal) get a longer, softer animation
      // so the Catmull-Rom camera fly-over has time to play out
      const isCinematic = (currentZoneRef.current === 0 && i === 1) || (currentZoneRef.current === 1 && i === 0);
      const duration = isCinematic ? 2.5 : 1.2;
      const ease = isCinematic ? "power1.inOut" : "power2.inOut";
      
      const startY = { y: window.scrollY };
      gsap.to(startY, {
        y: targetScrollY,
        duration,
        ease,
        onUpdate: () => {
          window.scrollTo(0, startY.y);
        }
      });
    },
    [isMobile, totalZones]
  );

  // ── Scroll Clamping (One zone per scroll) ──────────────────────────────────
  const isAnimatingRef = useRef(false);
  const currentZoneRef = useRef(0);
  const lastWheelTimeRef = useRef<number>(0);
  
  // Keep ref up to date to avoid dependency cycle in the listener
  useEffect(() => {
    currentZoneRef.current = currentZone;
  }, [currentZone]);

  useEffect(() => {
    if (typeof window === "undefined" || isMobile) return;

    const handleWheel = (e: WheelEvent) => {
      // Allow default scroll if we're not inside the 3D scrollable area 
      // (e.g. if there's regular content below the 3D canvas)
      if (e.ctrlKey) return; // Allow zooming

      e.preventDefault();

      // Ignore microscopic scroll events (the trackpad ghost inertia tail)
      // An intentional swipe typically generates deltaY > 30.
      if (Math.abs(e.deltaY) < 20) return;

      const now = Date.now();
      const timeSinceLastWheel = now - lastWheelTimeRef.current;
      lastWheelTimeRef.current = now;

      // Since we filtered out the ghost tail, any events that happen rapidly 
      // are part of a single physical, intentional swipe.
      if (timeSinceLastWheel < 50) return;

      if (isAnimatingRef.current) return;

      const direction = Math.sign(e.deltaY);
      if (direction === 0) return;

      const nextZone = currentZoneRef.current + direction;
      
      if (nextZone >= 0 && nextZone < totalZones) {
        isAnimatingRef.current = true;
        scrollToZone(nextZone);
        
        // Cinematic transitions need a longer cooldown to match the animation
        const isCinematic = (currentZoneRef.current === 0 && nextZone === 1) || (currentZoneRef.current === 1 && nextZone === 0);
        const cooldown = isCinematic ? 2800 : 1200;
        setTimeout(() => {
          isAnimatingRef.current = false;
        }, cooldown); 
      }
    };

    let touchStartY = 0;
    const handleTouchStart = (e: TouchEvent) => {
      touchStartY = e.touches[0].clientY;
    };
    
    const handleTouchMove = (e: TouchEvent) => {
      e.preventDefault(); // Prevent native scroll
      if (isAnimatingRef.current) return;

      const touchY = e.touches[0].clientY;
      const deltaY = touchStartY - touchY;
      
      // Minimum swipe distance threshold
      if (Math.abs(deltaY) < 30) return;

      const direction = Math.sign(deltaY);
      const nextZone = currentZoneRef.current + direction;
      
      if (nextZone >= 0 && nextZone < totalZones) {
        isAnimatingRef.current = true;
        scrollToZone(nextZone);
        setTimeout(() => {
          isAnimatingRef.current = false;
        }, 1200);
      }
      touchStartY = touchY; // Reset
    };

    window.addEventListener("wheel", handleWheel, { passive: false });
    window.addEventListener("touchstart", handleTouchStart, { passive: false });
    window.addEventListener("touchmove", handleTouchMove, { passive: false });

    return () => {
      window.removeEventListener("wheel", handleWheel);
      window.removeEventListener("touchstart", handleTouchStart);
      window.removeEventListener("touchmove", handleTouchMove);
    };
  }, [isMobile, totalZones, scrollToZone]);

  return (
    <ScrollCtx.Provider value={{ scrollToZone, currentZone, totalZones, isMobile, scrollProgressRef, scrollProgressMV }}>
      {/* Fixed overlays (Navbar, etc.) — in context but outside the scroll track */}
      {overlay}

      <div 
        ref={triggerRef} 
        className={isMobile ? "w-screen pointer-events-none" : "gsap-scroll-trigger pointer-events-none"} 
        style={isMobile ? {} : { height: `${totalZones * 100}vh` }}
      >
        <div ref={wrapperRef} className={isMobile ? "pointer-events-auto relative z-[20]" : "gsap-scroll-wrapper pointer-events-auto relative z-[20]"}>
          <div ref={trackRef} className={isMobile ? "" : "gsap-zones-track h-screen flex"}>
            {children}
          </div>
        </div>
      </div>
    </ScrollCtx.Provider>
  );
}

