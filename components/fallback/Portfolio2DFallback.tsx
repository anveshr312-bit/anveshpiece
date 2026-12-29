"use client";

import React, { useState } from "react";
import { DESTINATIONS, DestinationDefinition } from "@/lib/journey/destinations";
import { ENCOUNTERS } from "@/lib/journey/encounters";

// Zero Three.js / WebGL dependencies — pure HTML/CSS/SVG fallback for unsupported browsers,
// lost WebGL contexts, or sustained <20 FPS in Lite mode.
const PORT_PINS: Array<{ id: string; xPct: number; yPct: number }> = [
  { id: "main-ocean", xPct: 50, yPct: 52 },
  { id: "water-7", xPct: 33, yPct: 48 },
  { id: "marineford", xPct: 46, yPct: 36 },
  { id: "egghead", xPct: 68, yPct: 34 },
  { id: "loguetown", xPct: 22, yPct: 62 },
  { id: "skypiea", xPct: 58, yPct: 22 },
  { id: "fishman-island", xPct: 54, yPct: 68 },
  { id: "professional-portfolio", xPct: 78, yPct: 66 },
];

export function Portfolio2DFallback({
  reason,
  onRetry3D,
}: {
  reason?: string | null;
  onRetry3D?: () => void;
}) {
  const [selectedId, setSelectedId] = useState<string>("water-7");
  const selectedDest: DestinationDefinition | undefined = DESTINATIONS.find(
    (d) => d.id === selectedId
  );
  const selectedEncounter = selectedDest?.encounterId
    ? ENCOUNTERS[selectedDest.encounterId]
    : null;

  return (
    <main
      className="min-h-[100dvh] w-full bg-[#091829] text-[#F4E8D0] flex flex-col justify-between p-4 md:p-8"
      style={{ fontFamily: "var(--font-display, Georgia, serif)" }}
    >
      <header className="flex flex-wrap items-center justify-between gap-3 max-w-6xl w-full mx-auto">
        <div>
          <h1 className="text-2xl md:text-3xl tracking-wide text-[#FFF1CE]">
            Anvesh Rathore — Grand Line Chart
          </h1>
          <p className="text-xs md:text-sm text-[#DCE1DD]/80 mt-1">
            {reason || "2D navigation mode active for smooth performance on this device."}
          </p>
        </div>
        {onRetry3D && (
          <button
            type="button"
            onClick={onRetry3D}
            className="px-4 py-2 text-xs uppercase tracking-[0.16em] text-[#FFF1CE] border border-[#D6AB58]/60 hover:bg-[#D6AB58]/15 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#D6AB58] cursor-pointer"
          >
            Try 3D View
          </button>
        )}
      </header>

      <section
        aria-label="Interactive world map"
        className="max-w-6xl w-full mx-auto my-6 grid grid-cols-1 lg:grid-cols-3 gap-6 items-start"
      >
        <div className="lg:col-span-2 relative overflow-hidden border border-[#D6AB58]/35 bg-[#0B2238] aspect-[16/9]">
          <img
            src="/images/optimized/world-map-v1.webp"
            alt="One Piece inspired world map"
            className="w-full h-full object-cover opacity-75"
          />
          <div
            aria-hidden="true"
            className="absolute inset-0 pointer-events-none"
            style={{
              background:
                "radial-gradient(ellipse at center, rgba(11,34,56,0.12) 0%, rgba(9,24,41,0.58) 100%)",
            }}
          />
          {PORT_PINS.map((pin) => {
            const dest = DESTINATIONS.find((d) => d.id === pin.id);
            if (!dest) return null;
            const active = selectedId === pin.id;
            return (
              <button
                key={pin.id}
                type="button"
                onClick={() => setSelectedId(pin.id)}
                aria-pressed={active}
                aria-label={`${dest.title} (${dest.status})`}
                className="absolute -translate-x-1/2 -translate-y-1/2 flex flex-col items-center gap-1 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#FFF1CE] cursor-pointer"
                style={{ left: `${pin.xPct}%`, top: `${pin.yPct}%` }}
              >
                <span
                  className="block w-3.5 h-3.5 rotate-45 border transition-transform"
                  style={{
                    background: active ? "#FFF1CE" : "#D6AB58",
                    borderColor: "#091829",
                    transform: active ? "scale(1.25) rotate(45deg)" : "rotate(45deg)",
                  }}
                />
                <span
                  className="px-1.5 py-0.5 text-[10px] md:text-xs whitespace-nowrap tracking-wide"
                  style={{
                    background: active ? "rgba(11,34,56,0.95)" : "rgba(11,34,56,0.78)",
                    color: active ? "#FFF1CE" : "#F4E8D0",
                    border: active ? "1px solid #D6AB58" : "1px solid rgba(214,171,88,0.28)",
                  }}
                >
                  {dest.title.split(" / ")[0]}
                </span>
              </button>
            );
          })}
        </div>

        <article className="border border-[#D6AB58]/35 bg-[#0B2238]/90 p-5 flex flex-col gap-3 min-h-[260px]">
          {selectedDest && (
            <>
              <div className="text-[11px] uppercase tracking-[0.2em] text-[#D6AB58]">
                {selectedDest.seaName} · {selectedDest.coordinatesLabel}
              </div>
              <h2 className="text-xl text-[#FFF1CE]">{selectedDest.title}</h2>
              {selectedEncounter ? (
                <>
                  <p className="text-base text-[#FFF1CE]/95">{selectedEncounter.title}</p>
                  <div className="text-sm text-[#DCE1DD]/90 space-y-1.5">
                    {selectedEncounter.dialogue.map((line, i) => (
                      <p key={i}>{line}</p>
                    ))}
                  </div>
                  <p className="text-xs uppercase tracking-[0.14em] text-[#D6AB58]/90 mt-2">
                    {selectedEncounter.availabilityNote}
                  </p>
                </>
              ) : (
                <p className="text-sm text-[#DCE1DD]/90">
                  Status: <strong className="text-[#FFF1CE]">{selectedDest.status}</strong>. Select any marked port on the map or use Tab / Enter to explore destinations.
                </p>
              )}
            </>
          )}
        </article>
      </section>

      <footer className="max-w-6xl w-full mx-auto flex flex-wrap items-center justify-between gap-2 text-xs text-[#DCE1DD]/70">
        <span>Use Tab and Enter to browse all destinations.</span>
        <span>v{process.env.NEXT_PUBLIC_APP_VERSION || "0.1.0"}</span>
      </footer>
    </main>
  );
}
