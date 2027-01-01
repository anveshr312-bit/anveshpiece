"use client";

import React, { useState, useEffect, useRef, useCallback } from "react";
import dynamic from "next/dynamic";
import { ShipStateProvider } from "@/components/3d/ShipStateManager";
import { ThematicHUD } from "@/components/ui/ThematicHUD";
import { NauticalScrollBar } from "@/components/ui/NauticalScrollBar";

import { PrologueTransition } from "@/components/journey/PrologueTransition";
import {
  useJourneyPhase,
  useJourneyReadiness,
  useActiveEncounter,
  useVoyageSave,
  useSkypieaAscent,
  JourneyPhase,
  journeyManager,
} from "@/components/waves/systems/JourneyManager";
import {
  DESTINATIONS, findDestinationNearProgress,
  resolveDestinationStatus,
  DestinationDefinition,
} from "@/lib/journey/destinations";
import { hasValidContinueProgress } from "@/lib/journey/voyageStorage";
import { audioManager } from "@/lib/audio/AudioManager";
import { useMobileViewport } from "@/hooks/useMobileViewport";
import { mobileViewportController } from "@/lib/viewport/orientationController";
import { graphicsQuality } from "@/components/waves/systems/GraphicsQuality";
import { SkyArrival } from "./SkyArrival";
import { PerfOverlay } from "@/components/debug/PerfOverlay";
const Portfolio2DFallback = dynamic(
  () => import("@/components/fallback/Portfolio2DFallback").then((m) => m.Portfolio2DFallback),
  { ssr: false }
);

// The menu and its options panel aren't needed to draw the loading shell.
const MainMenu = dynamic(() => import("@/components/menu/MainMenu").then(m => m.MainMenu), {
  ssr: false,
});
// Re-run the import inside the loader, before React caches a rejected promise.
async function loadWorld() {
  const delays = [350, 1200];
  for (let attempt = 0; ; attempt++) {
    try {
      return await import("@/components/waves/UnifiedWorld");
    } catch (error) {
      if (!(error instanceof Error) || error.name !== "ChunkLoadError" || attempt >= delays.length) {
        throw error;
      }
      await new Promise(resolve => window.setTimeout(resolve, delays[attempt]));
    }
  }
}
const UnifiedWorld = dynamic(() => loadWorld(), {
  ssr: false,
});
const PrologueOverlay = dynamic(() => import("@/components/PrologueOverlay"), {
  ssr: false,
});
const DestinationEncounter = dynamic(
  () =>
    import("@/components/encounters/DestinationEncounter").then(
      (m) => m.DestinationEncounter
    ),
  { ssr: false }
);
const DestinationChart = dynamic(
  () =>
    import("@/components/navigation/DestinationChart").then(
      (m) => m.DestinationChart
    ),
  { ssr: false }
);

// Measure travel in stops so both short and long crossings take three wheel ticks.
const orderedDestinations = DESTINATIONS.flatMap(({ progressRange: r }) =>
  r ? [{ start: r[0], end: r[1], mid: (r[0] + r[1]) / 2 }] : []
).sort((a, b) => a.mid - b.mid);
const stops = [0, ...orderedDestinations.map((d) => d.mid), 1];

// Thresholds for Burst next-island targeting (total circuit ≈ 9325m):
// Skip an island if you are already inside its zone, within ~300m of its entry edge,
// or within ~513m of its center so Burst always leaps past the island right in front of you.
const NEAR_ISLAND_EDGE_T = 0.032;
const MIN_BURST_JUMP_T = 0.055;

function computeNextBurstTarget(currentProgress: number): number {
  const lap = Math.floor(currentProgress);
  const t = currentProgress - lap;

  // Build candidate stops spanning this lap and the start of the next lap for clean wrap-around.
  const candidates = [
    ...orderedDestinations.map((d) => ({ start: d.start, end: d.end, target: d.mid })),
    { start: 1.0 - NEAR_ISLAND_EDGE_T * 0.5, end: 1.02, target: 1.0 },
    ...orderedDestinations.map((d) => ({
      start: 1 + d.start,
      end: 1 + d.end,
      target: 1 + d.mid,
    })),
  ];

  const chosen = candidates.find((c) => {
    const insideRange = t >= c.start && t <= c.end;
    const rightBeforeEdge = t < c.start && c.start - t < NEAR_ISLAND_EDGE_T;
    const tooCloseToTarget = c.target - t < MIN_BURST_JUMP_T;
    return !insideRange && !rightBeforeEdge && !tooCloseToTarget && c.target > t;
  });

  return lap + (chosen ? chosen.target : 1 + stops[1]);
}

function advance(progress:number, steps:number) {
  const lap=Math.floor(progress), t=progress-lap, n=stops.length-1;
  const i=stops.findIndex(v=>v>t)-1;
  const next=i+(t-stops[i])/(stops[i+1]-stops[i])+steps;
  const whole=Math.floor(next/n), local=next-whole*n, j=Math.floor(local);
  return lap+whole+stops[j]+(local-j)*(stops[j+1]-stops[j]);
}

export function PortfolioRuntime() {
  const progressRef = useRef(0);
  const sailingProgressRef = useRef(0);
  const logicalProgressRef = useRef(0);
  const lastStateProgress = useRef(0);

  const [sailingProgress, setSailingProgress] = useState(0);
  const [worldMounted, setWorldMounted] = useState(false);
  const [cooldown, setCooldown] = useState(0);
  const [isChartOpen, setIsChartOpen] = useState(false);
  const [hasScrolledOnce, setHasScrolledOnce] = useState(false);
  const [showScrollHint, setShowScrollHint] = useState(false);
  const [slowFallback2D, setSlowFallback2D] = useState(false);

  useEffect(() => {
    return graphicsQuality.subscribeFallback((v) => setSlowFallback2D(v));
  }, []);

  const journeyPhase = useJourneyPhase();
  const readiness = useJourneyReadiness();
  const activeEncounter = useActiveEncounter();
  const voyageSave = useVoyageSave();
  const skypieaAscent = useSkypieaAscent();
  const viewport = useMobileViewport();
  const isSkypieaBusy = skypieaAscent !== "idle";

  const isPortraitBlocked = viewport.isPortraitBlocked;

  const isMainMenu = journeyPhase === JourneyPhase.MAIN_MENU;
  const isDeparture = journeyPhase === JourneyPhase.DEPARTURE;
  const isEnteringMist = journeyPhase === JourneyPhase.ENTERING_MIST;
  const isPrologueActive = journeyPhase === JourneyPhase.PROLOGUE;
  const isLeavingMist = journeyPhase === JourneyPhase.LEAVING_MIST;
  const shouldMountPrologue = isEnteringMist || isPrologueActive || isLeavingMist;
  const isExploring =
    journeyPhase === JourneyPhase.EXPLORING || journeyPhase === JourneyPhase.FREE_ROAM;
  const isEncounterOpen = journeyPhase === JourneyPhase.DESTINATION_ENCOUNTER;

  const canContinue = hasValidContinueProgress(voyageSave);

  // Sync orientation pause into JourneyManager + AudioManager immediately on rotation
  useEffect(() => {
    journeyManager.setOrientationPaused(isPortraitBlocked);
    audioManager.setOrientationPaused(isPortraitBlocked);
  }, [isPortraitBlocked]);

  // Mount WebGL canvas only once SSR shell paints AND viewport is not portrait-blocked
  useEffect(() => {
    if (worldMounted) return;
    const initialSnap = mobileViewportController.getSnapshot();
    if (initialSnap.isPortraitBlocked) return;

    const start = () => setWorldMounted(true);
    if (performance.getEntriesByName("first-contentful-paint").length) {
      start();
      return;
    }
    if (typeof PerformanceObserver !== "undefined" &&
        PerformanceObserver.supportedEntryTypes?.includes("paint")) {
      const observer = new PerformanceObserver(entries => {
        if (entries.getEntriesByName("first-contentful-paint").length) start();
      });
      observer.observe({type: "paint", buffered: true});
      // Some embedded browsers advertise paint timing but never send it.
      const fallback = window.setTimeout(start, 1800);
      return () => { observer.disconnect(); window.clearTimeout(fallback); };
    }
    let id = requestAnimationFrame(() => { id = requestAnimationFrame(start); });
    return () => cancelAnimationFrame(id);
  }, [isPortraitBlocked, worldMounted]);

  useEffect(() => {
    if (typeof window !== "undefined") {
      if ("scrollRestoration" in history) {
        history.scrollRestoration = "manual";
      }
      window.scrollTo(0, 0);
    }
  }, []);

  // Show subtle one-time "Scroll to sail" hint upon first arrival in EXPLORING
  useEffect(() => {
    if (isExploring && !hasScrolledOnce) {
      setShowScrollHint(true);
    } else if (!isExploring) {
      setShowScrollHint(false);
      setIsChartOpen(false);
    }
  }, [isExploring, hasScrolledOnce]);

  // Unlock audio cleanly on first global pointer/keyboard gesture
  useEffect(() => {
    const onGesture = () => {
      audioManager.unlock();
    };
    window.addEventListener("pointerdown", onGesture, { once: true, passive: true });
    window.addEventListener("keydown", onGesture, { once: true });
    return () => {
      window.removeEventListener("pointerdown", onGesture);
      window.removeEventListener("keydown", onGesture);
    };
  }, []);

  // Sync audio scene mode when entering Main Menu directly from intro or WebGL fallback
  useEffect(() => {
    if (isMainMenu) {
      audioManager.setSceneMode("main-menu");
    }
  }, [isMainMenu]);

  const wheel = useRef({time:-Infinity, amount:0});
  const applyScrollDelta = useCallback(
    (deltaProgressPx: number) => {
      if (!isExploring || isChartOpen || isPortraitBlocked || journeyManager.skypieaAscent !== "idle") return;

      if (!hasScrolledOnce && Math.abs(deltaProgressPx) > 8) {
        setHasScrolledOnce(true);
        setShowScrollHint(false);
      }

      if (journeyManager.inFlight) return;
      logicalProgressRef.current = advance(logicalProgressRef.current, Math.max(-1/3,Math.min(1/3,deltaProgressPx/300)));
      const progress = logicalProgressRef.current;

      sailingProgressRef.current = progress;
      journeyManager.setSailingProgress(progress);

      if (Math.abs(progress - lastStateProgress.current) > 0.006) {
        lastStateProgress.current = progress;
        setSailingProgress(progress);
      }
    },
    [isExploring, isChartOpen, isPortraitBlocked, hasScrolledOnce]
  );

  // Synchronize all progress state when LEAVING_MIST hands over to EXPLORING
  const handleMistExitComplete = useCallback((syncedProgress: number) => {
    logicalProgressRef.current = syncedProgress;
    sailingProgressRef.current = syncedProgress;
    lastStateProgress.current = syncedProgress;
    setSailingProgress(syncedProgress);
  }, []);

  const handleSetSail = useCallback(() => {
    audioManager.unlock();
    setHasScrolledOnce(false);
    logicalProgressRef.current = 0;
    sailingProgressRef.current = 0;
    lastStateProgress.current = 0;
    setSailingProgress(0);
    journeyManager.beginSetSail();
  }, []);

  const handleContinueVoyage = useCallback(() => {
    audioManager.unlock();
    const resumed = journeyManager.beginContinueVoyage();
    logicalProgressRef.current = resumed;
    sailingProgressRef.current = resumed;
    lastStateProgress.current = resumed;
    setSailingProgress(resumed);
  }, []);

  const handleOpenProfessionalPortfolio = useCallback(() => {
    audioManager.unlock();
    journeyManager.openDestinationEncounter({
      destinationId: "professional-portfolio",
      encounterId: "professional-portfolio",
      returnProgress: sailingProgressRef.current,
      fromMenu: true,
    });
  }, []);

  const handleReturnToMenu = useCallback(() => {
    audioManager.unlock();
    audioManager.playSfx("menu-back");
    setIsChartOpen(false);
    logicalProgressRef.current = 0;
    sailingProgressRef.current = 0;
    lastStateProgress.current = 0;
    setSailingProgress(0);
    journeyManager.returnToMainMenu();
  }, []);

  const handlePrologueComplete = useCallback(() => {
    journeyManager.completePrologue(sailingProgressRef.current);
  }, []);

  const handleSelectDestination = useCallback(
    (dest: DestinationDefinition) => {
      setIsChartOpen(false);

      if (dest.id === "main-ocean") {
        audioManager.playSfx("sail");
        return;
      }

      if (dest.id === "prologue") {
        journeyManager.beginPrologueReplay();
        return;
      }

      if (dest.id === "skypiea") {
        if (dest.progressRange) {
          const mid = (dest.progressRange[0] + dest.progressRange[1]) * 0.5;
          const lap = Math.floor(Math.max(0, logicalProgressRef.current));
          const target = lap + mid;
          logicalProgressRef.current = target;
          sailingProgressRef.current = target;
          lastStateProgress.current = target;
          setSailingProgress(target);
          journeyManager.setSailingProgress(target);
          journeyManager.startSkypieaAscent(journeyManager.shipHeading);
        } else {
          journeyManager.startSkypieaAscent(journeyManager.shipHeading);
        }
        return;
      }

      const status = resolveDestinationStatus(dest, voyageSave.discoveredPoneglyphs);
      if (status !== "available" && dest.encounterId) {
        // Move gently toward destination coordinates if defined, preserving voyage continuity
        if (dest.progressRange) {
          const mid = (dest.progressRange[0] + dest.progressRange[1]) * 0.5;
          const lap = Math.floor(Math.max(0, logicalProgressRef.current));
          const target = lap + mid;
          logicalProgressRef.current = target;
          sailingProgressRef.current = target;
          lastStateProgress.current = target;
          setSailingProgress(target);
        }

        journeyManager.openDestinationEncounter({
          destinationId: dest.id,
          encounterId: dest.encounterId,
          returnProgress: sailingProgressRef.current,
          fromMenu: false,
        });
      }
    },
    [voyageSave.discoveredPoneglyphs]
  );

  // Contextual destination discovery along the open-sea circuit (non-intrusive)
  const nearbyDestination = isExploring
    ? findDestinationNearProgress(sailingProgress, voyageSave.discoveredPoneglyphs)
    : null;
  const canPromptNearby =
    nearbyDestination &&
    nearbyDestination.encounterId &&
    journeyManager.canTriggerApproachPrompt(nearbyDestination.id);

  const openNearbyEncounter = useCallback(() => {
    if (!nearbyDestination || !nearbyDestination.encounterId) return;
    audioManager.unlock();
    if (nearbyDestination.id === "skypiea") {
      audioManager.playSfx("menu-confirm");
      journeyManager.startSkypieaAscent(journeyManager.shipHeading);
      return;
    }
    journeyManager.openDestinationEncounter({
      destinationId: nearbyDestination.id,
      encounterId: nearbyDestination.encounterId,
      returnProgress: sailingProgressRef.current,
      fromMenu: false,
    });
  }, [nearbyDestination]);

  const launchBurst = useCallback(() => {
    if (isChartOpen || isPortraitBlocked || !journeyManager.launchBurst()) return;
    const start = logicalProgressRef.current;
    const end = computeNextBurstTarget(start);
    journeyManager.burstFrom = journeyManager.sailingProgress;
    journeyManager.burstTo = end;
    logicalProgressRef.current = sailingProgressRef.current = end;
    lastStateProgress.current = end;
    setSailingProgress(end);
    setHasScrolledOnce(true);
    setShowScrollHint(false);
    setCooldown(8);
  }, [isChartOpen, isPortraitBlocked]);

  useEffect(() => {
    if (!isExploring) { setCooldown(0); return; }
    if (!cooldown) return;
    const id = window.setTimeout(() => {
      setCooldown(Math.max(0, Math.ceil((journeyManager.burstAt + 8000 - performance.now()) / 1000)));
    }, 1000);
    return () => window.clearTimeout(id);
  }, [cooldown,isExploring]);

  // Exploration input listeners — strictly active only in EXPLORING and unblocked orientation
  useEffect(() => {
    if (!isExploring || isPortraitBlocked || isSkypieaBusy) return;

    let momentumRaf: number | null = null;
    const cancelMomentum = () => {
      if (momentumRaf !== null) {
        cancelAnimationFrame(momentumRaf);
        momentumRaf = null;
      }
    };

    const handleWheel = (e: WheelEvent) => {
      if (isChartOpen) return;
      e.preventDefault();
      cancelMomentum();
      let dy = e.deltaY;
      if (e.deltaMode === 1) dy *= 33;
      else if (e.deltaMode === 2) dy *= 600;
      // Cap a continuous trackpad fling, including its inertial tail.
      const now=performance.now(), w=wheel.current;
      if(now-w.time>145 || w.amount*dy<0) w.amount=0;
      w.time=now;
      const pixels=Math.sign(dy)*Math.min(Math.abs(dy)*1.25,100-Math.abs(w.amount));
      w.amount+=pixels;
      if(pixels) applyScrollDelta(pixels);
    };

    let swipeIgnore = false;
    let swipeAxis: "x" | "y" | null = null;
    let startX = 0;
    let startY = 0;
    let lastX = 0;
    let lastY = 0;
    let lastTimeMs = 0;
    let smoothedVx = 0;

    const handleTouchStart = (e: TouchEvent) => {
      cancelMomentum();
      if (isChartOpen || e.touches.length === 0) {
        swipeIgnore = true;
        return;
      }
      const targetEl = e.target instanceof Element ? e.target : null;
      if (
        targetEl?.closest(
          'button, a, input, [role="dialog"], [role="region"], [role="menu"], [data-ui-interactive="true"]'
        )
      ) {
        swipeIgnore = true;
        return;
      }
      swipeIgnore = false;
      swipeAxis = null;
      startX = e.touches[0].clientX;
      startY = e.touches[0].clientY;
      lastX = startX;
      lastY = startY;
      lastTimeMs = performance.now();
      smoothedVx = 0;
    };

    const handleTouchMove = (e: TouchEvent) => {
      if (swipeIgnore || isChartOpen || e.touches.length === 0) return;
      const now = performance.now();
      const cx = e.touches[0].clientX;
      const cy = e.touches[0].clientY;

      if (!swipeAxis) {
        const totalDx = Math.abs(cx - startX);
        const totalDy = Math.abs(cy - startY);
        if (totalDx > 6 || totalDy > 6) {
          swipeAxis = totalDx >= totalDy ? "x" : "y";
        }
      }

      if (e.cancelable) {
        e.preventDefault();
      }

      const dtSec = Math.max((now - lastTimeMs) / 1000, 0.004);
      // Swiping left (lastX - cx > 0) advances voyage; swiping right reverses
      const stepDeltaPx =
        swipeAxis === "y" ? (lastY - cy) * 1.45 : (lastX - cx) * 1.55;

      const instVx = stepDeltaPx / dtSec;
      smoothedVx = smoothedVx * 0.45 + instVx * 0.55;

      lastX = cx;
      lastY = cy;
      lastTimeMs = now;

      if (Math.abs(stepDeltaPx) > 0.1) {
        applyScrollDelta(stepDeltaPx);
      }
    };

    const handleTouchEnd = () => {
      if (swipeIgnore || isChartOpen) return;
      // Apply smooth momentum glide if gesture ended with clear velocity
      if (Math.abs(smoothedVx) > 85) {
        let velocity = Math.max(-2800, Math.min(2800, smoothedVx));
        let prev = performance.now();
        const glide = (now: number) => {
          const dt = Math.min((now - prev) / 1000, 0.05);
          prev = now;
          velocity *= Math.exp(-5.4 * dt);
          if (Math.abs(velocity) < 14) {
            momentumRaf = null;
            return;
          }
          applyScrollDelta(velocity * dt);
          momentumRaf = requestAnimationFrame(glide);
        };
        momentumRaf = requestAnimationFrame(glide);
      }
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (isChartOpen) return;
      if (e.code === "KeyB" && !e.repeat && !e.altKey && !e.ctrlKey && !e.metaKey) {
        e.preventDefault();
        cancelMomentum();
        launchBurst();
      } else if (e.key === "ArrowDown" || e.key === "PageDown" || e.key === " ") {
        e.preventDefault();
        applyScrollDelta(e.key === "PageDown" ? 350 : 90);
      } else if (e.key === "ArrowUp" || e.key === "PageUp") {
        e.preventDefault();
        applyScrollDelta(e.key === "PageUp" ? -350 : -90);
      } else if (e.key === "m" || e.key === "M") {
        e.preventDefault();
        audioManager.unlock();
        audioManager.playSfx("menu-move");
        setIsChartOpen(true);
      } else if ((e.key === "e" || e.key === "E") && canPromptNearby && !journeyManager.inFlight) {
        e.preventDefault();
        openNearbyEncounter();
      } else if (e.key === "Escape") {
        e.preventDefault();
        handleReturnToMenu();
      }
    };

    window.addEventListener("wheel", handleWheel, { passive: false });
    window.addEventListener("touchstart", handleTouchStart, { passive: true });
    window.addEventListener("touchmove", handleTouchMove, { passive: false });
    window.addEventListener("touchend", handleTouchEnd, { passive: true });
    window.addEventListener("touchcancel", handleTouchEnd, { passive: true });
    window.addEventListener("keydown", handleKeyDown);

    return () => {
      cancelMomentum();
      window.removeEventListener("wheel", handleWheel);
      window.removeEventListener("touchstart", handleTouchStart);
      window.removeEventListener("touchmove", handleTouchMove);
      window.removeEventListener("touchend", handleTouchEnd);
      window.removeEventListener("touchcancel", handleTouchEnd);
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [
    isExploring,
    isSkypieaBusy,
    isPortraitBlocked,
    isChartOpen,
    applyScrollDelta,
    launchBurst,
    canPromptNearby,
    openNearbyEncounter,
    handleReturnToMenu,
  ]);

  const handlePhaseChange = useCallback(() => {
    // Phase tracked cleanly inside WorldController
  }, []);

  const hasWebglFailure = Boolean(readiness.webglError) || slowFallback2D;

  if (hasWebglFailure) {
    return (
      <>
        <PerfOverlay />
        <Portfolio2DFallback
          reason={
            slowFallback2D
              ? "Switched to 2D chart after sustained <20 FPS in Lite mode."
              : readiness.webglError || "WebGL graphics unavailable on this browser."
          }
          onRetry3D={() => {
            setSlowFallback2D(false);
            journeyManager.setWebglError(null);
            graphicsQuality.setQualityMode("lite");
          }}
        />
      </>
    );
  }

  return (
    <ShipStateProvider>
      <PerfOverlay />
      <ThematicHUD />

      {worldMounted ? (
        <UnifiedWorld
          progressRef={progressRef}
          sailingProgressRef={sailingProgressRef}
          isFreeRoam={false}
          pausedByPanel={isChartOpen || isEncounterOpen || isPrologueActive}
          onPhaseChange={handlePhaseChange}
          onMistExitComplete={handleMistExitComplete}
        />
      ) : null}

      {isSkypieaBusy && <SkyArrival phase={skypieaAscent} blocked={isPortraitBlocked} />}

      {/* Main Menu (hidden/dissolved during Departure, Mist, Prologue, Exploring, Encounters) */}
      {(readiness.earthReady || isMainMenu || hasWebglFailure) && <MainMenu
        isOpen={(isMainMenu || hasWebglFailure) && !isEncounterOpen}
        isTransitioningOut={isDeparture}
        canContinue={canContinue}
        onContinueVoyage={handleContinueVoyage}
        onSetSail={handleSetSail}
        onOpenProfessionalPortfolio={handleOpenProfessionalPortfolio}
      />}

      {/* Atmospheric Mist Layer bridging Entering Mist -> Prologue -> Leaving Mist */}
      <PrologueTransition />

      {/* Controlled Prologue Chapter (chunk pre-warmed in ENTERING_MIST, active in PROLOGUE) */}
      {shouldMountPrologue && (
        <PrologueOverlay
          active={isPrologueActive}
          paused={isPortraitBlocked}
          onComplete={handlePrologueComplete}
          onSkip={handlePrologueComplete}
        />
      )}

      {/* Unfinished / Locked Destination Encounters (lazy-loaded on demand) */}
      {isEncounterOpen && !isPortraitBlocked && (
        <DestinationEncounter
          session={activeEncounter}
          onDismiss={(action) => journeyManager.dismissDestinationEncounter(action)}
        />
      )}

      {/* Exploration HUD: Menu return + Log Pose Chart toggle + Contextual approach */}
      {isExploring && !isPortraitBlocked && !isSkypieaBusy && (
        <>
          {!isChartOpen && (
            <div
              className="voyage-toolbar fixed z-[35] flex items-center gap-2 select-none"
              style={{
                top: "max(14px, env(safe-area-inset-top, 0px))",
                left: "max(20px, env(safe-area-inset-left, 0px))",
              }}
            >
              <button
                type="button"
                onClick={handleReturnToMenu}
                aria-label="Return to main menu"
                className="min-h-[44px] px-1.5 flex items-center gap-2 font-ui text-xs tracking-[0.16em] uppercase text-[#F4E8D0]/80 hover:text-[#FFF1CE] transition-colors cursor-pointer focus-visible:outline focus-visible:outline-1 focus-visible:outline-[#D6AB58]"
                style={{ textShadow: "0 1px 6px rgba(6, 18, 34, 0.72)" }}
              >
                <span aria-hidden="true" className="text-[#D6AB58]">‹</span>
                <span>Menu</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  audioManager.unlock();
                  audioManager.playSfx("menu-move");
                  setIsChartOpen(true);
                }}
                aria-label="Open Log Pose Sea Chart"
                aria-expanded={isChartOpen}
                className="min-h-[44px] px-2 flex items-center gap-2 font-ui text-xs tracking-[0.16em] uppercase text-[#F4E8D0]/85 hover:text-[#FFF1CE] transition-colors cursor-pointer focus-visible:outline focus-visible:outline-1 focus-visible:outline-[#D6AB58]"
                style={{ textShadow: "0 1px 6px rgba(6, 18, 34, 0.72)" }}
              >
                <span aria-hidden="true" className="text-[#D6AB58]">◈</span>
                <span>Log Pose</span>
              </button>

              {viewport.isMobileDevice && viewport.fullscreenSupported && (
                <button
                  type="button"
                  onClick={() => {
                    audioManager.unlock();
                    audioManager.playSfx("menu-move");
                    void mobileViewportController.toggleFullscreenLandscape();
                  }}
                  aria-label={viewport.isFullscreen ? "Exit fullscreen" : "Enter fullscreen"}
                  className="min-h-[44px] px-2 flex items-center gap-1.5 font-ui text-xs tracking-[0.14em] uppercase text-[#F4E8D0]/75 hover:text-[#FFF1CE] transition-colors cursor-pointer focus-visible:outline focus-visible:outline-1 focus-visible:outline-[#D6AB58]"
                  style={{ textShadow: "0 1px 6px rgba(6, 18, 34, 0.72)" }}
                >
                  <span aria-hidden="true" className="text-[#D6AB58]">
                    {viewport.isFullscreen ? "✕" : "⛶"}
                  </span>
                  <span>
                    {viewport.isFullscreen ? "Exit Fullscreen" : "Fullscreen"}
                  </span>
                </button>
              )}
            </div>
          )}

          {isChartOpen && (
            <DestinationChart
              isOpen={isChartOpen}
              discoveredPoneglyphs={voyageSave.discoveredPoneglyphs}
              onClose={() => setIsChartOpen(false)}
              onSelectDestination={handleSelectDestination}
            />
          )}

          {/* Non-intrusive contextual approach affordance */}
          {!isChartOpen && journeyPhase === JourneyPhase.EXPLORING && (
            <button type="button" className="voyage-control fixed z-[35] min-h-[44px] font-ui cursor-pointer disabled:cursor-default"
              style={{right:"max(14px,env(safe-area-inset-right))",top:"max(14px,env(safe-area-inset-top))"}}
              aria-label="Coup de Burst" aria-keyshortcuts="B" title="Coup de Burst (B)"
              onClick={launchBurst} disabled={cooldown>0}>
              {cooldown ? `Burst · ${cooldown}s` : viewport.isMobileDevice ? "Burst" : "Burst · B"}
            </button>
          )}
          {canPromptNearby && cooldown <= 6 && !isChartOpen && nearbyDestination && (
            <button
              type="button"
              onClick={openNearbyEncounter}
              className="voyage-control voyage-prompt fixed left-1/2 -translate-x-1/2 z-[35] min-h-[44px] px-5 py-2 flex items-center gap-3 font-ui text-xs md:text-sm tracking-[0.14em] uppercase text-[#FFF1CE] whitespace-nowrap transition-opacity cursor-pointer focus-visible:outline focus-visible:outline-1 focus-visible:outline-[#D6AB58]"
              style={{
                bottom: "max(18px, calc(env(safe-area-inset-bottom, 0px) + 10px))",

                textShadow: "0 1px 8px rgba(6, 18, 34, 0.85)",
              }}
            >
              <span className="text-[#D6AB58]">◈</span>
              <span>
                {nearbyDestination.id === "skypiea"
                  ? "Visit Skypiea — Ride Knock Up Stream"
                  : `${nearbyDestination.title} — ${
                      resolveDestinationStatus(
                        nearbyDestination,
                        voyageSave.discoveredPoneglyphs
                      ) === "locked"
                        ? "Inspect Route"
                        : "Investigate"
                    }`}
              </span>
            </button>
          )}

          {/* Subtle one-time first-sail hint, fades away after first scroll/swipe */}
          <div
            aria-hidden="true"
            className="fixed left-1/2 -translate-x-1/2 z-30 pointer-events-none font-ui text-xs tracking-[0.22em] uppercase text-[#F4E8D0]/80 whitespace-nowrap transition-opacity duration-500 ease-out"
            style={{
              opacity: showScrollHint && !canPromptNearby && !isChartOpen ? 1 : 0,
              bottom: "max(18px, calc(env(safe-area-inset-bottom, 0px) + 10px))",
              textShadow: "0 1px 6px rgba(6, 18, 34, 0.82)",
            }}
          >
            {viewport.isMobileDevice ? "Swipe to sail" : "Scroll to sail"}
          </div>
        </>
      )}

      <NauticalScrollBar
        isVisible={isExploring && !isPortraitBlocked && !isSkypieaBusy}
        sailingProgress={sailingProgress}
        onScrollDelta={applyScrollDelta}
      />
    </ShipStateProvider>
  );
}
