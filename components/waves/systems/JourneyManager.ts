import { useEffect, useState } from "react";
import * as THREE from "three";

export enum JourneyPhase {
  LOADING_DESCENT = "LOADING_DESCENT", // 0.0 -> 0.7
  HOLDING_PATTERN = "HOLDING_PATTERN", // Holds at 0.7
  BREAKTHROUGH = "BREAKTHROUGH", // 0.7 -> 1.0
  ASSEMBLY = "ASSEMBLY", // 1.0, wait for Sunny & Logo
  HERO_UI = "HERO_UI", // Assembly finished, show UI
  FREE_ROAM = "FREE_ROAM", // Fully interactive
}

type Listener = (phase: JourneyPhase) => void;
type EarthListener = (ready: boolean) => void;

class JourneyController {
  public phase: JourneyPhase = JourneyPhase.LOADING_DESCENT;
  public progress: number = 0; // 0 to 1
  public assetsLoaded: boolean = false;
  public earthReady: boolean = false;
  public shipPosition: THREE.Vector3 = new THREE.Vector3(100, -1, -250);
  public shipDirection: THREE.Vector2 = new THREE.Vector2(-1, 0); // default: moving left
  public shipMoving: boolean = false;
  private listeners: Set<Listener> = new Set();
  private earthListeners: Set<EarthListener> = new Set();

  setPhase(newPhase: JourneyPhase) {
    if (this.phase === newPhase) return;
    this.phase = newPhase;
    this.notify();
  }

  setAssetsLoaded(loaded: boolean) {
    this.assetsLoaded = loaded;
  }

  setEarthReady(ready: boolean) {
    if (this.earthReady === ready) return;
    this.earthReady = ready;
    this.earthListeners.forEach((l) => l(this.earthReady));
  }

  subscribe(listener: Listener) {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  subscribeEarthReady(listener: EarthListener) {
    this.earthListeners.add(listener);
    return () => {
      this.earthListeners.delete(listener);
    };
  }

  private notify() {
    this.listeners.forEach((l) => l(this.phase));
  }
}

export const journeyManager = new JourneyController();

export function useJourneyPhase() {
  const [phase, setPhase] = useState(journeyManager.phase);

  useEffect(() => {
    return journeyManager.subscribe(setPhase);
  }, []);

  return phase;
}

export function useEarthReady() {
  const [ready, setReady] = useState(journeyManager.earthReady);

  useEffect(() => {
    return journeyManager.subscribeEarthReady(setReady);
  }, []);

  return ready;
}
