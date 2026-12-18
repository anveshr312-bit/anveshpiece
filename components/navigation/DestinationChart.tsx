"use client";

import React, { useEffect } from "react";
import {
  getChartDestinations,
  resolveDestinationStatus,
  DestinationDefinition,
} from "@/lib/journey/destinations";
import { audioManager } from "@/lib/audio/AudioManager";

interface DestinationChartProps {
  isOpen: boolean;
  discoveredPoneglyphs: string[];
  onClose: () => void;
  onSelectDestination: (dest: DestinationDefinition) => void;
}

export function DestinationChart({
  isOpen,
  discoveredPoneglyphs,
  onClose,
  onSelectDestination,
}: DestinationChartProps) {
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        audioManager.playSfx("menu-back");
        onClose();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const destinations = getChartDestinations();

  return (
    <div
      role="region"
      aria-label="Sea Chart"
      className="fixed inset-y-0 left-0 z-40 w-[min(410px,88dvw)] flex flex-col justify-center select-none"
      style={{
        paddingTop: "max(16px, env(safe-area-inset-top, 0px))",
        paddingBottom: "max(16px, env(safe-area-inset-bottom, 0px))",
        paddingLeft: "max(22px, env(safe-area-inset-left, 0px))",
        paddingRight: "22px",
        background:
          "linear-gradient(90deg, rgba(7, 20, 38, 0.88) 0%, rgba(10, 28, 50, 0.68) 72%, rgba(10, 28, 50, 0) 100%)",
      }}
    >
      <h2 className="font-display text-xl md:text-3xl font-semibold text-[#FFF1CE] tracking-[0.02em] mb-2.5 md:mb-4">
        Log Pose Chart
      </h2>

      <ul className="flex flex-col gap-0.5 md:gap-1.5 max-h-[calc(100dvh-132px)] overflow-y-auto pr-2">
        {destinations.map((dest) => {
          const status = resolveDestinationStatus(dest, discoveredPoneglyphs);
          const statusText =
            status === "available"
              ? "Available"
              : status === "locked"
                ? "Locked"
                : "Charting";
          const statusColor =
            status === "available"
              ? "text-[#66BBD3]"
              : status === "locked"
                ? "text-[#E08B7D]"
                : "text-[#D6AB58]/90";

          return (
            <li key={dest.id}>
              <button
                type="button"
                onClick={() => {
                  audioManager.unlock();
                  audioManager.playSfx("menu-move");
                  onSelectDestination(dest);
                }}
                className="w-full min-h-[44px] py-1.5 px-2 -mx-2 flex items-center justify-between gap-3 text-left transition-transform hover:translate-x-1 cursor-pointer focus-visible:outline focus-visible:outline-1 focus-visible:outline-[#D6AB58]"
              >
                <div className="min-w-0">
                  <div className="font-display text-lg text-[#F6ECD5] leading-tight truncate">
                    {dest.title}
                  </div>
                  <div className="font-ui text-xs tracking-[0.08em] text-[#DCE1DD]/65 truncate">
                    {dest.seaName}
                    {status === "locked" && dest.unlockRequirements?.[0]
                      ? ` · ${dest.unlockRequirements[0]}`
                      : ""}
                  </div>
                </div>
                <span
                  className={`shrink-0 font-ui text-[11px] uppercase tracking-[0.14em] ${statusColor}`}
                >
                  {statusText}
                </span>
              </button>
            </li>
          );
        })}
      </ul>

      <button
        type="button"
        autoFocus
        onClick={() => {
          audioManager.playSfx("menu-back");
          onClose();
        }}
        className="mt-5 self-start min-h-[44px] pr-4 flex items-center gap-2 font-display text-xl font-semibold text-[#FFF1CE] hover:text-[#D6AB58] transition-colors cursor-pointer focus-visible:outline focus-visible:outline-1 focus-visible:outline-[#D6AB58]"
      >
        <span aria-hidden="true" className="text-[#D6AB58]">‹</span>
        <span>Back to Sea</span>
      </button>
    </div>
  );
}
