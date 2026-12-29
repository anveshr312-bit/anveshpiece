"use client";

import { useEffect, useState } from "react";

export type QualityMode = "auto" | "lite" | "low" | "medium" | "high";
export type ResolvedQualityTier = "lite" | "low" | "medium" | "high";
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
  antialias: boolean;
  shadows: boolean;
  envMap: boolean;
  godRays: boolean;
  particles: boolean;
  mirrorEveryNFrames: number;
  fpsCap: number; // 0 = uncapped
  skipIntro: boolean;
  allowPortPreload: boolean;
}

export const QUALITY_BUDGETS: Record<ResolvedQualityTier, QualityBudget> = {
  lite: {
    tier: "lite",
    dpr: [0.66, 0.75],
    waterResolution: 0, // No mirror reflection pass in Lite mode
    cloudSegments: 0,
    starsCount: 0,
    globeSegments: [16, 12],
    anisotropy: 1,
    oceanCloudDensity: 0,
    antialias: false,
    shadows: false,
    envMap: false,
    godRays: false,
    particles: false,
    mirrorEveryNFrames: 0,
    fpsCap: 30,
    skipIntro: true,
    allowPortPreload: false,
  },
  low: {
    tier: "low",
    dpr: [0.75, 1.0],
    waterResolution: 128,
    cloudSegments: 6,
    starsCount: 1200,
    globeSegments: [48, 24],
    anisotropy: 2,
    oceanCloudDensity: 0.7,
    antialias: false,
    shadows: false,
    envMap: true,
    godRays: false,
    particles: true,
    mirrorEveryNFrames: 4, // Update mirror every 4th frame at 128px, ship only
    fpsCap: 0,
    skipIntro: false,
    allowPortPreload: false,
  },
  medium: {
    tier: "medium",
    dpr: [0.85, 1.15],
    waterResolution: 256,
    cloudSegments: 10,
    starsCount: 2400,
    globeSegments: [64, 32],
    anisotropy: 4,
    oceanCloudDensity: 0.9,
    antialias: true,
    shadows: true,
    envMap: true,
    godRays: false,
    particles: true,
    mirrorEveryNFrames: 1,
    fpsCap: 0,
    skipIntro: false,
    allowPortPreload: true,
  },
  high: {
    tier: "high",
    dpr: [1.0, 1.25],
    waterResolution: 384,
    cloudSegments: 12,
    starsCount: 3200,
    globeSegments: [80, 40],
    anisotropy: 4,
    oceanCloudDensity: 0.95,
    antialias: true,
    shadows: true,
    envMap: true,
    godRays: true,
    particles: true,
    mirrorEveryNFrames: 1,
    fpsCap: 0,
    skipIntro: false,
    allowPortPreload: true,
  },
};

const STORAGE_KEY = "op_graphics_settings_v1";

interface PersistedSettings {
  qualityMode: QualityMode;
  reducedMotionMode: ReducedMotionMode;
}

const OLD_GPU_RE =
  /intel.*(?:hd\s*(?:2000|2500|3000|4000|4200|4400|4600|5000|5500|610|620|510|520|graphics)|gma)|swiftshader|llvmpipe|software|basic render driver|radeon hd\s*[23456]\d{3}|geforce\s*(?:gt?\s*[23456]\d{2}|8\d{3}|9\d{3})/i;

function readLiteQueryParam(): boolean {
  if (typeof window === "undefined") return false;
  try {
    return new URLSearchParams(window.location.search).get("lite") === "1";
  } catch {
    return false;
  }
}

function detectInitialTier(
  gpuRenderer?: string,
  maxTextureSize?: number,
  isWebGL2?: boolean
): ResolvedQualityTier {
  if (typeof window === "undefined") return "medium";
  if (readLiteQueryParam()) return "lite";

  const ua = navigator.userAgent || "";
  const isWin7 = /Windows NT 6\.1/i.test(ua);
  const cores = navigator.hardwareConcurrency || 4;
  const mem = (navigator as Navigator & { deviceMemory?: number }).deviceMemory;
  const isTouch = window.matchMedia?.("(pointer: coarse)")?.matches ?? false;

  if (
    isWin7 ||
    isWebGL2 === false ||
    (typeof maxTextureSize === "number" && maxTextureSize < 4096) ||
    (gpuRenderer && OLD_GPU_RE.test(gpuRenderer))
  ) {
    return "lite";
  }
  if (cores <= 2 || (typeof mem === "number" && mem <= 2)) {
    return "lite";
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
  public systemReducedMotion = false;
  public gpuRenderer = "";
  public maxTextureSize = 4096;
  public isWebGL2 = true;
  public liteUnder20Fallback = false;

  private initialized = false;
  private listeners = new Set<() => void>();
  private fallbackListeners = new Set<(fallback: boolean) => void>();

  // Rolling frame-time monitor for Auto mode & Lite-to-2D fallback
  private frameWindow: number[] = [];
  private windowElapsedMs = 0;
  private lastAdaptationMs = 0;
  private steadyStateSinceMs = 0;
  private liteSlowSinceMs = 0;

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
          parsed.qualityMode === "lite" ||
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

    // ?lite=1 explicitly forces and remembers Lite mode
    if (readLiteQueryParam()) {
      this.qualityMode = "lite";
      this.resolvedTier = "lite";
      this.persist();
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

  /** Called once WebGL context is created so GPU string, max tex size & WebGL2 caps inform Auto tier. */
  public setRendererCaps(gl: WebGLRenderingContext | WebGL2RenderingContext) {
    this.ensureInit();
    try {
      this.isWebGL2 =
        typeof WebGL2RenderingContext !== "undefined" && gl instanceof WebGL2RenderingContext;
      this.maxTextureSize = Number(gl.getParameter(gl.MAX_TEXTURE_SIZE)) || 4096;
      const ext = gl.getExtension("WEBGL_debug_renderer_info");
      if (ext) {
        this.gpuRenderer = String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) || "");
      } else {
        this.gpuRenderer = String(gl.getParameter(gl.RENDERER) || "");
      }
    } catch {
      // Keep safe defaults
    }

    if (this.qualityMode === "auto") {
      const detected = detectInitialTier(this.gpuRenderer, this.maxTextureSize, this.isWebGL2);
      const order: ResolvedQualityTier[] = ["lite", "low", "medium", "high"];
      if (order.indexOf(detected) < order.indexOf(this.resolvedTier)) {
        this.resolvedTier = detected;
        this.notify();
      }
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
      gpuRenderer: this.gpuRenderer,
    };
  }

  public setQualityMode(mode: QualityMode) {
    this.ensureInit();
    this.qualityMode = mode;
    this.frameWindow = [];
    this.windowElapsedMs = 0;
    this.steadyStateSinceMs = 0;
    this.liteSlowSinceMs = 0;
    this.resolvedTier =
      mode === "auto"
        ? detectInitialTier(this.gpuRenderer, this.maxTextureSize, this.isWebGL2)
        : mode;
    if (this.liteUnder20Fallback && mode !== "auto") {
      this.liteUnder20Fallback = false;
      this.fallbackListeners.forEach((l) => l(false));
    }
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
   * Feeds frame duration (ms) in Auto mode (or Lite fallback monitoring).
   * Counts slow frames (ignores only tab-return spikes > 2500ms) and reacts within ~3 seconds:
   * high -> medium -> low -> lite (and triggers 2D fallback if Lite stays < 20 FPS).
   */
  public recordSteadyFrame(deltaMs: number, isSteadyState: boolean) {
    if (!isSteadyState || (typeof document !== "undefined" && document.hidden)) {
      this.frameWindow = [];
      this.windowElapsedMs = 0;
      this.steadyStateSinceMs = 0;
      this.liteSlowSinceMs = 0;
      return;
    }

    // Ignore only extreme tab-return freezes
    if (deltaMs <= 0 || deltaMs > 2500) return;

    const now = performance.now();
    if (this.steadyStateSinceMs === 0) {
      this.steadyStateSinceMs = now;
      return;
    }

    // Brief 1.0s settle so first reveal frame does not double-trigger
    if (now - this.steadyStateSinceMs < 1000) return;

    this.frameWindow.push(deltaMs);
    this.windowElapsedMs += deltaMs;

    // React within ~2.6s (even at 5-10 FPS, only 12-25 frames needed!)
    if (this.windowElapsedMs < 2600 && this.frameWindow.length < 75) return;

    const sorted = [...this.frameWindow].sort((a, b) => a - b);
    const avgMs = this.frameWindow.reduce((a, b) => a + b, 0) / this.frameWindow.length;
    const p95Ms = sorted[Math.floor(sorted.length * 0.95)] || avgMs;
    this.frameWindow = [];
    this.windowElapsedMs = 0;

    // If Lite itself stays below 20 FPS (>50ms avg) for sustained periods, notify 2D fallback (auto mode only)
    if (this.resolvedTier === "lite") {
      if (this.qualityMode === "auto" && avgMs > 55) {
        if (this.liteSlowSinceMs === 0) {
          this.liteSlowSinceMs = now;
        } else if (now - this.liteSlowSinceMs >= 5000 && !this.liteUnder20Fallback) {
          this.liteUnder20Fallback = true;
          this.fallbackListeners.forEach((l) => l(true));
        }
      } else {
        this.liteSlowSinceMs = 0;
      }
      return;
    }

    if (this.qualityMode !== "auto") return;
    if (now - this.lastAdaptationMs < 3000) return;

    // Downgrade promptly on sustained <28 FPS (avg > 36ms) or frequent hitches (p95 > 180ms)
    if (avgMs > 36 || p95Ms > 180) {
      const next: ResolvedQualityTier | null =
        this.resolvedTier === "high"
          ? "medium"
          : this.resolvedTier === "medium"
            ? "low"
            : this.resolvedTier === "low"
              ? "lite"
              : null;
      if (next) {
        this.resolvedTier = next;
        this.lastAdaptationMs = now;
        this.notify();
      }
    } else if (avgMs < 18 && p95Ms < 30 && this.resolvedTier === "low") {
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

  public subscribeFallback(listener: (fallback: boolean) => void) {
    this.fallbackListeners.add(listener);
    return () => {
      this.fallbackListeners.delete(listener);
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
