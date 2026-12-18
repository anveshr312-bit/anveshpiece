"use client";

import React, { useRef, useState, useCallback, useEffect } from "react";

interface NauticalScrollBarProps {
  sailingProgress: number;
  onScrollDelta: (deltaY: number) => void;
  isVisible: boolean;
}

export function NauticalScrollBar({
  sailingProgress,
  onScrollDelta,
  isVisible,
}: NauticalScrollBarProps) {
  const trackRef = useRef<HTMLDivElement>(null);
  const isDraggingRef = useRef(false);
  const lastPointerYRef = useRef(0);
  const [isHovered, setIsHovered] = useState(false);
  const [trackHeight, setTrackHeight] = useState(0);

  useEffect(() => {
    if (!isVisible) return;
    const measure = () => {
      if (trackRef.current) {
        setTrackHeight(trackRef.current.clientHeight);
      }
    };
    measure();
    window.addEventListener("resize", measure, { passive: true });
    window.visualViewport?.addEventListener("resize", measure, { passive: true });

    let ro: ResizeObserver | null = null;
    if (typeof ResizeObserver !== "undefined" && trackRef.current) {
      ro = new ResizeObserver(measure);
      ro.observe(trackRef.current);
    }

    return () => {
      window.removeEventListener("resize", measure);
      window.visualViewport?.removeEventListener("resize", measure);
      ro?.disconnect();
    };
  }, [isVisible]);

  // Normalize progress to current circuit [0, 1)
  const cycle = ((sailingProgress % 1.0) + 1.0) % 1.0;
  const circuitNum = Math.floor(Math.max(0, sailingProgress)) + 1;

  const thumbHeight = Math.max(trackHeight * 0.14, 44);
  const scrollableRange = Math.max(0, trackHeight - thumbHeight);
  const thumbOffsetPx = cycle * scrollableRange;

  const handlePointerDown = useCallback((e: React.PointerEvent) => {
    e.preventDefault();
    isDraggingRef.current = true;
    lastPointerYRef.current = e.clientY;
    (e.target as HTMLElement).setPointerCapture(e.pointerId);
  }, []);

  const handlePointerMove = useCallback(
    (e: React.PointerEvent) => {
      if (!isDraggingRef.current || !trackRef.current) return;
      const dy = e.clientY - lastPointerYRef.current;
      lastPointerYRef.current = e.clientY;

      const currentTrackH = trackRef.current.clientHeight;
      const currentThumbH = Math.max(currentTrackH * 0.12, 60);
      const range = currentTrackH - currentThumbH;

      if (range > 0) {
        const deltaProgress = (dy / range) * 3200;
        onScrollDelta(deltaProgress);
      }
    },
    [onScrollDelta]
  );

  const handlePointerUp = useCallback((e: React.PointerEvent) => {
    if (isDraggingRef.current) {
      isDraggingRef.current = false;
      try {
        (e.target as HTMLElement).releasePointerCapture(e.pointerId);
      } catch {
        // Ignore release errors
      }
    }
  }, []);

  if (!isVisible) return null;

  return (
    <div
      ref={trackRef}
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
      aria-label="Voyage progress scrollbar"
      data-ui-interactive="true"
      className="fixed top-0 bottom-0 w-2.5 z-40 flex flex-col justify-start select-none pointer-events-auto"
      style={{
        right: "env(safe-area-inset-right, 0px)",
        background: "rgba(4, 13, 24, 0.72)",
        borderLeft: "1px solid rgba(214, 171, 88, 0.22)",
        backdropFilter: "blur(4px)",
      }}
    >
      {isHovered && circuitNum > 1 && (
        <div className="absolute right-4 top-1/2 -translate-y-1/2 pointer-events-none px-2.5 py-1 bg-[#0B2238]/90 border border-[#D6AB58]/40 text-[11px] font-ui tracking-[0.14em] text-[#FFF1CE] uppercase whitespace-nowrap">
          Voyage #{circuitNum}
        </div>
      )}

      <div
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        className="w-full rounded-full cursor-grab active:cursor-grabbing will-change-transform"
        style={{
          height: `${thumbHeight}px`,
          transform: `translate3d(0, ${thumbOffsetPx}px, 0)`,
          background: "linear-gradient(180deg, #D6AB58 0%, #A47735 100%)",
          border: "1px solid rgba(255, 241, 206, 0.45)",
        }}
      />
    </div>
  );
}
