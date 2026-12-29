"use client";

import { useEffect, useState } from "react";

export type QualityMode = "auto" | "low" | "medium" | "high";
export type ResolvedQualityTier = "low" | "medium" | "high";
export type ReducedMotionMode = "system" | "on" | "off";

export interface QualityBudget {
  tier: ResolvedQualityTier;
  dpr: [number, number];
  waterResolution: number;
  cloudSegments: number;
  starsCount: number;
  globeSegments: [number, number];
  anisotropy: number;
  oceanCloudDensity: number;
}

export const QUALITY_BUDGETS: Record<ResolvedQualityTier, QualityBudget> = {
  low: {
    tier: "low",
    dpr: [0.75, 1.0],
    waterResolution: 128,
    cloudSegments: 6,
    starsCount: 1500,
    globeSegments: [48, 24],
    anisotropy: 2,
    oceanCloudDensity: 0.75,
  },
  medium: {
    tier: "medium",
    dpr: [0.85, 1.25],
    waterResolution: 256,
    cloudSegments: 10,
    starsCount: 2800,
    globeSegments: [64, 32],
    anisotropy: 4,
    oceanCloudDensity: 0.9,
  },
  high: {
    tier: "high",
    dpr: [1.0, 1.25],
    waterResolution: 384,
    cloudSegments: 12,
    starsCount: 3500,
    globeSegments: [80, 40],
    anisotropy: 4,
    oceanCloudDensity: 0.95,
  },
};

const STORAGE_KEY = "op_graphics_settings_v1";

interface PersistedSettings {
  qualityMode: QualityMode;
  reducedMotionMode: ReducedMotionMode;
}

function detectInitialTier(): ResolvedQualityTier {
  if (typeof window === "undefined") return "medium";
  const cores = navigator.hardwareConcurrency || 4;
  const mem = (navigator as Navigator & { deviceMemory?: number }).deviceMemory;
  const isTouch = window.matchMedia?.("(pointer: coarse)")?.matches ?? false;

  if (cores <= 2 || (typeof mem === "number" && mem <= 2)) {
    return "low";
  }
  if (isTouch || cores <= 4 || (typeof mem === "number" && mem <= 4)) {
    return "medium";
  }
  return "high";
}

function readSystemReducedMotion(): boolean {
  if (typeof window === "undefined" || !window.matchMedia) return false;
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

class GraphicsQualityController {
  public qualityMode: QualityMode = "auto";
  public resolvedTier: ResolvedQualityTier = "medium";
  public reducedMotionMode: ReducedMotionMode = "system";
  public systemReducedMotion: boolean = false;

  private initialized = false;
  private listeners = new Set<() => void>();

  // Rolling steady-state frame monitor for Auto mode
  private frameWindow: number[] = [];
  private lastAdaptationMs = 0;
  private steadyStateSinceMs = 0;

  private ensureInit() {
    if (this.initialized || typeof window === "undefined") return;
    this.initialized = true;
    this.systemReducedMotion = readSystemReducedMotion();
    this.resolvedTier = detectInitialTier();

    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<PersistedSettings>;
        if (
          parsed.qualityMode === "auto" ||
          parsed.qualityMode === "low" ||
          parsed.qualityMode === "medium" ||
          parsed.qualityMode === "high"
        ) {
          this.qualityMode = parsed.qualityMode;
          if (parsed.qualityMode !== "auto") {
            this.resolvedTier = parsed.qualityMode;
          }
        }
        if (
          parsed.reducedMotionMode === "system" ||
          parsed.reducedMotionMode === "on" ||
          parsed.reducedMotionMode === "off"
        ) {
          this.reducedMotionMode = parsed.reducedMotionMode;
        }
      }
    } catch {
      // Ignore storage read errors
    }

    if (window.matchMedia) {
      const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
      const handler = (e: MediaQueryListEvent) => {
        this.systemReducedMotion = e.matches;
        this.notify();
      };
      mq.addEventListener?.("change", handler);
    }
  }

  private persist() {
    if (typeof window === "undefined") return;
    try {
      const data: PersistedSettings = {
        qualityMode: this.qualityMode,
        reducedMotionMode: this.reducedMotionMode,
      };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
    } catch {
      // Ignore storage write errors
    }
  }

  public getSnapshot() {
    this.ensureInit();
    const effectiveReducedMotion =
      this.reducedMotionMode === "on" ||
      (this.reducedMotionMode === "system" && this.systemReducedMotion);
    return {
      qualityMode: this.qualityMode,
      resolvedTier: this.resolvedTier,
      budget: QUALITY_BUDGETS[this.resolvedTier],
      reducedMotionMode: this.reducedMotionMode,
      effectiveReducedMotion,
    };
  }

  public setQualityMode(mode: QualityMode) {
    this.ensureInit();
    this.qualityMode = mode;
    this.frameWindow = [];
    this.steadyStateSinceMs = 0;
    this.resolvedTier = mode === "auto" ? detectInitialTier() : mode;
    this.persist();
    this.notify();
  }

  public setReducedMotionMode(mode: ReducedMotionMode) {
    this.ensureInit();
    this.reducedMotionMode = mode;
    this.persist();
    this.notify();
  }

  /**
   * Feeds steady-state frame duration (ms) in Auto mode.
   * Ignores loading/shader spikes via warm-up delay, hysteresis, and 10s cooldown.
   */
  public recordSteadyFrame(deltaMs: number, isSteadyState: boolean) {
    if (this.qualityMode !== "auto" || !isSteadyState) {
      this.frameWindow = [];
      this.steadyStateSinceMs = 0;
      return;
    }

    const now = performance.now();
    if (this.steadyStateSinceMs === 0) {
      this.steadyStateSinceMs = now;
      return;
    }

    // Wait 2.0s into steady-state before measuring so initial reveal spikes do not trigger downgrade
    if (now - this.steadyStateSinceMs < 2000) return;

    // Clamp outlier spikes from tab switching
    if (deltaMs > 120) return;

    this.frameWindow.push(deltaMs);
    if (this.frameWindow.length < 90) return;

    const avgMs = this.frameWindow.reduce((a, b) => a + b, 0) / this.frameWindow.length;
    this.frameWindow = [];

    if (now - this.lastAdaptationMs < 10000) return;

    // Downgrade on sustained > 29ms (~34 FPS); upgrade only with large margin (< 17.5ms)
    if (avgMs > 29) {
      const next: ResolvedQualityTier | null =
        this.resolvedTier === "high" ? "medium" : this.resolvedTier === "medium" ? "low" : null;
      if (next) {
        this.resolvedTier = next;
        this.lastAdaptationMs = now;
        this.notify();
      }
    } else if (avgMs < 17.2 && this.resolvedTier === "low") {
      this.resolvedTier = "medium";
      this.lastAdaptationMs = now;
      this.notify();
    }
  }

  public subscribe(listener: () => void) {
    this.ensureInit();
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private notify() {
    this.listeners.forEach((l) => l());
  }
}

export const graphicsQuality = new GraphicsQualityController();

export function useGraphicsQuality() {
  const [snap, setSnap] = useState(() => graphicsQuality.getSnapshot());

  useEffect(() => {
    setSnap(graphicsQuality.getSnapshot());
    return graphicsQuality.subscribe(() => {
      setSnap(graphicsQuality.getSnapshot());
    });
  }, []);

  return snap;
}
