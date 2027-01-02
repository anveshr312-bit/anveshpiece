"use client";

import { useEffect, useState } from "react";
import {
  loadVoyageSave,
  updateVoyageSave,
  hasValidContinueProgress,
  VoyageSave,
} from "@/lib/journey/voyageStorage";

export enum JourneyPhase {
  LOADING_DESCENT = "LOADING_DESCENT",
  HOLDING_PATTERN = "HOLDING_PATTERN",
  BREAKTHROUGH = "BREAKTHROUGH",
  ASSEMBLY = "ASSEMBLY",
  MAIN_MENU = "MAIN_MENU",
  DEPARTURE = "DEPARTURE",
  ENTERING_MIST = "ENTERING_MIST",
  PROLOGUE = "PROLOGUE",
  LEAVING_MIST = "LEAVING_MIST",
  EXPLORING = "EXPLORING",
  DESTINATION_ENCOUNTER = "DESTINATION_ENCOUNTER",
  PAUSED = "PAUSED",
  // Legacy compatibility aliases
  HERO_UI = "MAIN_MENU",
  FREE_ROAM = "FREE_ROAM",
}

export interface ReadinessSnapshot {
  earthReady: boolean;
  earthError: boolean;
  sunnyReady: boolean;
  sunnyError: boolean;
  fooshaReady: boolean;
  fooshaError: boolean;
  water7Ready: boolean;
  oceanReady: boolean;
  titleReady: boolean;
  shadersReady: boolean;
  webglError: string | null;
  menuReady: boolean;
  heroAssetsReady: boolean;
}

export interface EncounterSession {
  destinationId: string;
  encounterId: string;
  returnProgress: number;
  fromMenu: boolean;
}

type PhaseListener = (phase: JourneyPhase) => void;
type ReadinessListener = (snap: ReadinessSnapshot) => void;
type SailingListener = (progress: number) => void;
type MistListener = (intensity: number) => void;
type EncounterListener = (encounter: EncounterSession | null) => void;
type SaveListener = (save: VoyageSave) => void;
type OrientationPauseListener = (paused: boolean) => void;
export type SkypieaAscentState = "idle" | "preparing" | "swapping" | "ascending" | "arrival" | "island" | "descending";
type SkypieaAscentListener = (state: SkypieaAscentState) => void;

const INTRO_SEEN_SESSION_KEY = "op_intro_seen_session_v1";

class JourneyController {
  public phase: JourneyPhase = JourneyPhase.LOADING_DESCENT;
  public progress = 0;
  public sailingProgress = 0;
  public burstAt = -Infinity;
  public burstLift = 0;
  public burstFrom = 0;
  public burstTo = 0;
  // One clock for rail motion, hull lift, the camera and burst VFX.
  get burstAge() { return (performance.now()-this.burstAt)/1000-.3; }
  get inFlight() { return this.burstAge < 2; }
  get flightPosition() {
    const u = Math.max(0, Math.min(1,this.burstAge/2));
    return this.burstFrom+(this.burstTo-this.burstFrom)*u*u*(3-2*u);
  }

  launchBurst() {
    const now = performance.now();
    if (this.phase !== JourneyPhase.EXPLORING || this.orientationPaused ||
        now - this.burstAt < 8000) return false;
    this.burstAt = now;
    return true;
  }
  public sailingVelocity = 0;
  public departureStartProgress = 0;
  public mistIntensity = 0;
  public activeEncounter: EncounterSession | null = null;
  public returnToOriginPending = false;
  public orientationPaused = false;
  public voyageSave: VoyageSave = loadVoyageSave();

  // Skypiea Knock Up Stream sequence state
  public skypieaAscent: SkypieaAscentState = "idle";
  public skypieaAscentProgress = 0;
  public skypieaSwapFlash = 0;
  public skypieaMerryY = 0;
  public skypieaAnchor = { x: 0, z: 0, heading: 0 };

  // Tier-1 / Tier-2 readiness
  public earthReady = false;
  public earthError = false;
  public sunnyReady = false;
  public sunnyError = false;
  public fooshaReady = false;
  public fooshaError = false;
  public water7Ready = false;
  public oceanReady = false;
  public titleReady = false;
  public shadersReady = false;
  public webglError: string | null = null;
  public introSkipped = false;
  public menuPresented = false;

  // Cooldown map so dismissed encounters never immediately retrigger
  private encounterCooldowns = new Map<string, number>();

  // Plain objects instead of THREE.Vector3/2 so initial chunk does not bundle Three.js
  public shipPosition = { x: 43, y: -1, z: -191.2 };
  public shipHeading = 5.7;
  public shipDirection = { x: -0.5506855, y: 0.8347127 };
  public shipMoving = false;

  private lastNotifiedProgress = -1;
  private lastMistNotified = -1;
  private lastSaveWriteMs = 0;

  private phaseListeners = new Set<PhaseListener>();
  private readinessListeners = new Set<ReadinessListener>();
  private sailingListeners = new Set<SailingListener>();
  private mistListeners = new Set<MistListener>();
  private encounterListeners = new Set<EncounterListener>();
  private saveListeners = new Set<SaveListener>();
  private orientationPauseListeners = new Set<OrientationPauseListener>();
  private skypieaAscentListeners = new Set<SkypieaAscentListener>();

  public subscribeSkypieaAscent(listener: SkypieaAscentListener) {
    this.skypieaAscentListeners.add(listener);
    return () => {
      this.skypieaAscentListeners.delete(listener);
    };
  }

  public setSkypieaAscent(next: SkypieaAscentState) {
    if (this.skypieaAscent === next) return;
    this.skypieaAscent = next;
    this.skypieaAscentListeners.forEach((l) => l(next));
  }

  public startSkypieaAscent(heading = 0) {
    if (this.skypieaAscent !== "idle") return;
    this.skypieaAnchor = {
      x: this.shipPosition.x,
      z: this.shipPosition.z,
      heading,
    };
    this.skypieaAscentProgress = 0;
    this.skypieaSwapFlash = 0;
    this.skypieaMerryY = -1;
    this.setSkypieaAscent("preparing");
  }

  public reachSkyIsland() {
    if (this.skypieaAscent !== "arrival") return;
    this.skypieaAscentProgress = 1;
    this.setSkypieaAscent("island");
  }

  public descendFromSky() {
    if (this.skypieaAscent !== "island") return;
    this.skypieaAscentProgress = 0;
    this.setSkypieaAscent("descending");
  }

  public resumeBlueSea() {
    this.skypieaAscentProgress = 0;
    this.skypieaSwapFlash = 0;
    this.skypieaMerryY = 0;
    this.setSkypieaAscent("idle");
  }

  // The menu is interactive as soon as the globe, sea, title and Sunny
  // are ready. Scenery and the full fly-through have their own gate.
  public get menuReady(): boolean {
    return this.earthReady && this.oceanReady && this.titleReady && this.sunnyReady;
  }

  public get heroAssetsReady(): boolean {
    return (
      this.earthReady &&
      this.sunnyReady &&
      this.fooshaReady &&
      this.oceanReady &&
      this.titleReady &&
      this.shadersReady
    );
  }

  public get assetsLoaded(): boolean {
    return this.heroAssetsReady;
  }

  public get canContinueVoyage(): boolean {
    return hasValidContinueProgress(this.voyageSave);
  }

  public getReadinessSnapshot(): ReadinessSnapshot {
    return {
      earthReady: this.earthReady,
      earthError: this.earthError,
      sunnyReady: this.sunnyReady,
      sunnyError: this.sunnyError,
      fooshaReady: this.fooshaReady,
      fooshaError: this.fooshaError,
      water7Ready: this.water7Ready,
      oceanReady: this.oceanReady,
      titleReady: this.titleReady,
      shadersReady: this.shadersReady,
      webglError: this.webglError,
      menuReady: this.menuReady,
      heroAssetsReady: this.heroAssetsReady,
    };
  }

  public hasSeenIntroThisSession(): boolean {
    if (typeof window === "undefined") return false;
    try {
      return sessionStorage.getItem(INTRO_SEEN_SESSION_KEY) === "1";
    } catch {
      return false;
    }
  }

  public markIntroSeen() {
    if (typeof window === "undefined") return;
    try {
      sessionStorage.setItem(INTRO_SEEN_SESSION_KEY, "1");
    } catch {
      // Ignore storage errors
    }
  }

  public refreshSaveFromStorage() {
    this.voyageSave = loadVoyageSave();
    this.saveListeners.forEach((l) => l(this.voyageSave));
  }

  setPhase(newPhase: JourneyPhase) {
    if (this.phase === newPhase) return;
    this.phase = newPhase;
    if (newPhase !== JourneyPhase.EXPLORING) {
      this.burstAt = -Infinity;
      this.burstLift = 0;
    }
    if (
      newPhase === JourneyPhase.MAIN_MENU ||
      newPhase === JourneyPhase.EXPLORING
    ) {
      this.markIntroSeen();
    }
    this.phaseListeners.forEach((l) => l(this.phase));
  }

  setOrientationPaused(paused: boolean) {
    if (this.orientationPaused === paused) return;
    this.orientationPaused = paused;
    this.orientationPauseListeners.forEach((l) => l(paused));
  }

  setMistIntensity(value: number) {
    const clamped = Math.min(Math.max(value, 0), 1);
    this.mistIntensity = clamped;
    if (Math.abs(clamped - this.lastMistNotified) > 0.015 || clamped === 0 || clamped === 1) {
      this.lastMistNotified = clamped;
      this.mistListeners.forEach((l) => l(clamped));
    }
  }

  setEarthReady(ready: boolean, hasError = false) {
    if (this.earthReady === ready && this.earthError === hasError) return;
    this.earthReady = ready;
    this.earthError = hasError;
    this.notifyReadiness();
  }

  setSunnyReady(ready: boolean, hasError = false) {
    if (this.sunnyReady === ready && this.sunnyError === hasError) return;
    this.sunnyReady = ready;
    this.sunnyError = hasError;
    this.notifyReadiness();
  }

  setFooshaReady(ready: boolean, hasError = false) {
    if (this.fooshaReady === ready && this.fooshaError === hasError) return;
    this.fooshaReady = ready;
    this.fooshaError = hasError;
    this.notifyReadiness();
  }

  setWater7Ready(ready: boolean) {
    if (this.water7Ready === ready) return;
    this.water7Ready = ready;
    this.notifyReadiness();
  }

  setOceanReady(ready: boolean) {
    if (this.oceanReady === ready) return;
    this.oceanReady = ready;
    this.notifyReadiness();
  }

  setTitleReady(ready: boolean) {
    if (this.titleReady === ready) return;
    this.titleReady = ready;
    this.notifyReadiness();
  }

  setShadersReady(ready: boolean) {
    if (this.shadersReady === ready) return;
    this.shadersReady = ready;
    this.notifyReadiness();
  }

  setWebglError(message: string | null) {
    if (this.webglError === message) return;
    this.webglError = message;
    this.notifyReadiness();
  }

  requestSkipIntro() {
    this.introSkipped = true;
    this.markIntroSeen();
    if (this.menuReady) {
      this.progress = 1.0;
      this.setPhase(JourneyPhase.MAIN_MENU);
    }
  }

  /** Set Sail from Main Menu -> Departure -> Mist -> Prologue -> Exploration */
  beginSetSail() {
    if (this.phase !== JourneyPhase.MAIN_MENU) return;
    this.returnToOriginPending = false;
    this.activeEncounter = null;
    this.departureStartProgress = 0;
    this.sailingProgress = 0;
    this.sailingVelocity = 0;
    this.setMistIntensity(0);
    this.setPhase(JourneyPhase.DEPARTURE);
  }

  /** Continue saved voyage directly into exploration without replaying Prologue */
  beginContinueVoyage(): number {
    this.refreshSaveFromStorage();
    const target = Math.max(0.032, this.voyageSave.sailingProgress || 0.032);
    this.returnToOriginPending = false;
    this.activeEncounter = null;
    this.sailingProgress = target;
    this.lastNotifiedProgress = target;
    this.sailingListeners.forEach((l) => l(target));
    this.setMistIntensity(0.45);
    this.setPhase(JourneyPhase.LEAVING_MIST);
    return target;
  }

  /** Replay Prologue deliberately from exploration or Destination Chart */
  beginPrologueReplay() {
    this.setMistIntensity(0);
    this.setPhase(JourneyPhase.ENTERING_MIST);
  }

  completePrologue(atProgress: number) {
    this.voyageSave = updateVoyageSave((cur) => ({
      ...cur,
      prologueCompleted: true,
      sailingProgress: Math.max(cur.sailingProgress, atProgress),
    }));
    this.saveListeners.forEach((l) => l(this.voyageSave));
    this.setPhase(JourneyPhase.LEAVING_MIST);
  }

  completeMistExit(finalProgress: number) {
    this.setMistIntensity(0);
    this.sailingProgress = finalProgress;
    this.lastNotifiedProgress = finalProgress;
    this.sailingListeners.forEach((l) => l(finalProgress));
    this.setPhase(JourneyPhase.EXPLORING);
  }

  canTriggerApproachPrompt(destinationId: string): boolean {
    const until = this.encounterCooldowns.get(destinationId) ?? 0;
    return Date.now() >= until;
  }

  openDestinationEncounter(session: EncounterSession) {
    this.activeEncounter = session;
    this.encounterListeners.forEach((l) => l(session));
    this.voyageSave = updateVoyageSave((cur) => ({
      ...cur,
      discoveredDestinations: cur.discoveredDestinations.includes(session.destinationId)
        ? cur.discoveredDestinations
        : [...cur.discoveredDestinations, session.destinationId],
      sailingProgress: session.returnProgress,
    }));
    this.saveListeners.forEach((l) => l(this.voyageSave));
    this.setPhase(JourneyPhase.DESTINATION_ENCOUNTER);
  }

  dismissDestinationEncounter(nextAction: "explore" | "menu" | "set-sail" = "explore") {
    const closed = this.activeEncounter;
    if (closed) {
      this.encounterCooldowns.set(closed.destinationId, Date.now() + 9000);
    }
    this.activeEncounter = null;
    this.encounterListeners.forEach((l) => l(null));

    if (nextAction === "menu") {
      this.returnToMainMenu();
      return;
    }
    if (nextAction === "set-sail") {
      this.returnToOriginPending = false;
      this.sailingProgress = 0;
      this.sailingVelocity = 0;
      this.setMistIntensity(0);
      this.setPhase(JourneyPhase.DEPARTURE);
      return;
    }
    this.setPhase(JourneyPhase.EXPLORING);
  }

  returnToMainMenu() {
    this.activeEncounter = null;
    this.encounterListeners.forEach((l) => l(null));

    // Persist current exploration position before returning ship cleanly to harbor framing
    if (this.sailingProgress > 0.005) {
      this.voyageSave = updateVoyageSave((cur) => ({
        ...cur,
        sailingProgress: this.sailingProgress,
      }));
      this.saveListeners.forEach((l) => l(this.voyageSave));
    }

    this.returnToOriginPending = true;
    this.sailingProgress = 0;
    this.sailingVelocity = 0;
    this.lastNotifiedProgress = 0;
    this.progress = 1.0;
    this.setMistIntensity(0);
    this.sailingListeners.forEach((l) => l(0));
    this.setPhase(JourneyPhase.MAIN_MENU);
  }

  setSailingProgress(progress: number, velocity = 0) {
    this.sailingProgress = progress;
    this.sailingVelocity = velocity;
    if (Math.abs(progress - this.lastNotifiedProgress) > 0.005) {
      this.lastNotifiedProgress = progress;
      this.sailingListeners.forEach((l) => l(this.sailingProgress));
    }
    // Throttled save during interactive exploration (never writes every frame)
    if (this.phase === JourneyPhase.EXPLORING && progress > 0.01) {
      const now = Date.now();
      if (now - this.lastSaveWriteMs > 4000) {
        this.lastSaveWriteMs = now;
        this.voyageSave = updateVoyageSave((cur) => ({
          ...cur,
          sailingProgress: progress,
        }));
      }
    }
  }

  subscribe(listener: PhaseListener) {
    this.phaseListeners.add(listener);
    return () => {
      this.phaseListeners.delete(listener);
    };
  }

  subscribeReadiness(listener: ReadinessListener) {
    this.readinessListeners.add(listener);
    return () => {
      this.readinessListeners.delete(listener);
    };
  }

  subscribeSailing(listener: SailingListener) {
    this.sailingListeners.add(listener);
    return () => {
      this.sailingListeners.delete(listener);
    };
  }

  subscribeMist(listener: MistListener) {
    this.mistListeners.add(listener);
    return () => {
      this.mistListeners.delete(listener);
    };
  }

  subscribeEncounter(listener: EncounterListener) {
    this.encounterListeners.add(listener);
    return () => {
      this.encounterListeners.delete(listener);
    };
  }

  subscribeSave(listener: SaveListener) {
    this.saveListeners.add(listener);
    return () => {
      this.saveListeners.delete(listener);
    };
  }

  subscribeOrientationPause(listener: OrientationPauseListener) {
    this.orientationPauseListeners.add(listener);
    return () => {
      this.orientationPauseListeners.delete(listener);
    };
  }

  private notifyReadiness() {
    const snap = this.getReadinessSnapshot();
    this.readinessListeners.forEach((l) => l(snap));
  }
}

export const journeyManager = new JourneyController();

export function useJourneyPhase() {
  const [phase, setPhase] = useState(journeyManager.phase);
  useEffect(() => {
    setPhase(journeyManager.phase);
    return journeyManager.subscribe(setPhase);
  }, []);
  return phase;
}

export function useJourneyReadiness() {
  const [snap, setSnap] = useState(() => journeyManager.getReadinessSnapshot());
  useEffect(() => {
    setSnap(journeyManager.getReadinessSnapshot());
    return journeyManager.subscribeReadiness(setSnap);
  }, []);
  return snap;
}

export function useEarthReady() {
  return useJourneyReadiness().earthReady;
}

export function useSailingProgress() {
  const [progress, setProgress] = useState(journeyManager.sailingProgress);
  useEffect(() => {
    setProgress(journeyManager.sailingProgress);
    return journeyManager.subscribeSailing(setProgress);
  }, []);
  return progress;
}

export function useMistIntensity() {
  const [mist, setMist] = useState(journeyManager.mistIntensity);
  useEffect(() => {
    setMist(journeyManager.mistIntensity);
    return journeyManager.subscribeMist(setMist);
  }, []);
  return mist;
}

export function useActiveEncounter() {
  const [enc, setEnc] = useState<EncounterSession | null>(journeyManager.activeEncounter);
  useEffect(() => {
    setEnc(journeyManager.activeEncounter);
    return journeyManager.subscribeEncounter(setEnc);
  }, []);
  return enc;
}

export function useVoyageSave() {
  const [save, setSave] = useState<VoyageSave>(() => journeyManager.voyageSave);
  useEffect(() => {
    journeyManager.refreshSaveFromStorage();
    return journeyManager.subscribeSave(setSave);
  }, []);
  return save;
}

export function useOrientationPaused() {
  const [paused, setPaused] = useState(journeyManager.orientationPaused);
  useEffect(() => {
    setPaused(journeyManager.orientationPaused);
    return journeyManager.subscribeOrientationPause(setPaused);
  }, []);
  return paused;
}

export function useSkypieaAscent() {
  const [state, setState] = useState<SkypieaAscentState>(journeyManager.skypieaAscent);
  useEffect(() => {
    setState(journeyManager.skypieaAscent);
    return journeyManager.subscribeSkypieaAscent(setState);
  }, []);
  return state;
}
