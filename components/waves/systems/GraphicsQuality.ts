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

export interface TierChangeEvent {
  tMs: number;
  from: ResolvedQualityTier;
  to: ResolvedQualityTier;
  reason: string;
  avgMs?: number;
  p95Ms?: number;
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
    dpr: [0.75, 0.9],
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
    mirrorEveryNFrames: 4, // Runtime-adjusted mirror cadence without recreating Water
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
    mirrorEveryNFrames: 2,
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
const TIER_ORDER: ResolvedQualityTier[] = ["lite", "low", "medium", "high"];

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

function isOldEnvironment(
  gpuRenderer?: string,
  maxTextureSize?: number,
  isWebGL2?: boolean
): boolean {
  const ua = typeof navigator !== "undefined" ? navigator.userAgent || "" : "";
  const isWin7 = /Windows NT 6\.1/i.test(ua);
  return (
    isWin7 ||
    isWebGL2 === false ||
    (typeof maxTextureSize === "number" && maxTextureSize < 4096) ||
    Boolean(gpuRenderer && OLD_GPU_RE.test(gpuRenderer))
  );
}

function detectInitialTier(
  gpuRenderer?: string,
  maxTextureSize?: number,
  isWebGL2?: boolean
): ResolvedQualityTier {
  if (typeof window === "undefined") return "medium";
  if (readLiteQueryParam()) return "lite";

  const cores = navigator.hardwareConcurrency || 4;
  const mem = (navigator as Navigator & { deviceMemory?: number }).deviceMemory;
  const isTouch = window.matchMedia?.("(pointer: coarse)")?.matches ?? false;

  if (isOldEnvironment(gpuRenderer, maxTextureSize, isWebGL2)) return "lite";
  if (cores <= 2 || (typeof mem === "number" && mem <= 2)) return "lite";
  if (isTouch || cores <= 4 || (typeof mem === "number" && mem <= 4)) return "medium";
  return "high";
}

function readSystemReducedMotion(): boolean {
  if (typeof window === "undefined" || !window.matchMedia) return false;
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

class GraphicsQualityController {
  public qualityMode: QualityMode = "auto";
  public resolvedTier: ResolvedQualityTier = "medium";
  /**
   * Locked ONCE at startup so runtime auto-tier changes NEVER swap GLB model files
   * or tear down/recreate the Water mirror render target mid-voyage.
   */
  public assetTier: ResolvedQualityTier = "medium";
  public initialCapTier: ResolvedQualityTier = "high";
  public isModernDesktopGpu = true;
  public reducedMotionMode: ReducedMotionMode = "system";
  public systemReducedMotion = false;
  public gpuRenderer = "";
  public maxTextureSize = 4096;
  public isWebGL2 = true;
  public liteUnder20Fallback = false;
  public tierLog: TierChangeEvent[] = [];

  private initialized = false;
  private assetTierLocked = false;
  private listeners = new Set<() => void>();
  private fallbackListeners = new Set<(fallback: boolean) => void>();

  // Loading / shader-compile busy counter — recordSteadyFrame ignores busy frames + 3s after
  private busyCount = 0;
  private activeBusyReasons = new Map<string, number>();
  private lastBusyEndMs = 0;

  // Rolling steady-state hysteresis counters
  private frameWindow: number[] = [];
  private windowElapsedMs = 0;
  private badWindowStreak = 0;
  private goodWindowStreak = 0;
  private lastAdaptationMs = 0;
  private liteSlowSinceMs = 0;

  private ensureInit() {
    if (this.initialized || typeof window === "undefined") return;
    this.initialized = true;
    this.systemReducedMotion = readSystemReducedMotion();
    const detected = detectInitialTier();
    this.resolvedTier = detected;
    this.assetTier = detected;
    this.initialCapTier = detected;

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
            this.assetTier = parsed.qualityMode;
            this.initialCapTier = parsed.qualityMode;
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
      this.assetTier = "lite";
      this.initialCapTier = "lite";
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
    this.syncWindowTierLog();
  }

  private syncWindowTierLog() {
    if (typeof window === "undefined") return;
    (window as unknown as { __anveshTierLog?: TierChangeEvent[] }).__anveshTierLog = this.tierLog;
  }

  private logTierChange(from: ResolvedQualityTier, to: ResolvedQualityTier, reason: string, avgMs?: number, p95Ms?: number) {
    if (from === to) return;
    const ev: TierChangeEvent = {
      tMs: typeof performance !== "undefined" ? Math.round(performance.now()) : 0,
      from,
      to,
      reason,
      ...(avgMs !== undefined ? { avgMs: Math.round(avgMs * 10) / 10 } : {}),
      ...(p95Ms !== undefined ? { p95Ms: Math.round(p95Ms * 10) / 10 } : {}),
    };
    this.tierLog.push(ev);
    this.syncWindowTierLog();
  }

  /** Called by loaders/compilers so auto-tiering ignores asset decode & shader-compile frames. */
  public beginBusy(reason: string) {
    this.busyCount += 1;
    this.activeBusyReasons.set(reason, (this.activeBusyReasons.get(reason) || 0) + 1);
    this.frameWindow = [];
    this.windowElapsedMs = 0;
    this.badWindowStreak = 0;
    this.goodWindowStreak = 0;
  }

  public endBusy(reason: string) {
    if (this.busyCount > 0) this.busyCount -= 1;
    const cur = this.activeBusyReasons.get(reason) || 0;
    if (cur <= 1) this.activeBusyReasons.delete(reason);
    else this.activeBusyReasons.set(reason, cur - 1);
    this.lastBusyEndMs = typeof performance !== "undefined" ? performance.now() : 0;
  }

  public getBusyReason(): string | null {
    if (this.busyCount > 0) {
      const first = this.activeBusyReasons.keys().next().value;
      return first || "loading";
    }
    if (this.lastBusyEndMs > 0 && typeof performance !== "undefined") {
      const since = performance.now() - this.lastBusyEndMs;
      if (since < 3000) return "post-load-settle";
    }
    return null;
  }

  public isBusy(): boolean {
    return this.getBusyReason() !== null;
  }

  /** Called once WebGL context is created so GPU string, max tex size & WebGL2 caps lock initial assetTier. */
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

    const isTouch =
      typeof window !== "undefined" && (window.matchMedia?.("(pointer: coarse)")?.matches ?? false);
    this.isModernDesktopGpu = !isTouch && !isOldEnvironment(this.gpuRenderer, this.maxTextureSize, this.isWebGL2);

    if (this.qualityMode === "auto") {
      const detected = detectInitialTier(this.gpuRenderer, this.maxTextureSize, this.isWebGL2);
      this.initialCapTier = detected;
      if (!this.assetTierLocked) {
        this.assetTierLocked = true;
        if (TIER_ORDER.indexOf(detected) < TIER_ORDER.indexOf(this.resolvedTier)) {
          const prev = this.resolvedTier;
          this.resolvedTier = detected;
          this.assetTier = detected;
          this.logTierChange(prev, detected, `gpu-cap:${this.gpuRenderer || "unknown"}`);
          this.notify();
        } else {
          this.assetTier = this.resolvedTier;
        }
      }
    } else {
      this.assetTierLocked = true;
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
      assetTier: this.assetTier,
      budget: QUALITY_BUDGETS[this.resolvedTier],
      assetBudget: QUALITY_BUDGETS[this.assetTier],
      reducedMotionMode: this.reducedMotionMode,
      effectiveReducedMotion,
      gpuRenderer: this.gpuRenderer,
    };
  }

  public setQualityMode(mode: QualityMode) {
    this.ensureInit();
    const prev = this.resolvedTier;
    this.qualityMode = mode;
    this.frameWindow = [];
    this.windowElapsedMs = 0;
    this.badWindowStreak = 0;
    this.goodWindowStreak = 0;
    this.liteSlowSinceMs = 0;
    const next =
      mode === "auto"
        ? detectInitialTier(this.gpuRenderer, this.maxTextureSize, this.isWebGL2)
        : mode;
    this.resolvedTier = next;
    // Explicit user change updates asset tier preference (persisted across reload)
    this.assetTier = next;
    this.initialCapTier = next;
    this.logTierChange(prev, next, `user:${mode}`);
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
   * Feeds steady-state frame duration (ms) in Auto mode:
   * - Ignores ALL frames while loading/compiling AND for 3s after.
   * - Downgrades ONLY after 3 bad windows in a row.
   * - NEVER auto-drops a modern desktop GPU to "lite" (floor = "low").
   * - Recovers slowly upward (5 consecutive good windows + 15s cooldown) without flip-flopping.
   */
  public recordSteadyFrame(deltaMs: number, isSteadyState: boolean) {
    if (!isSteadyState || (typeof document !== "undefined" && document.hidden)) {
      this.frameWindow = [];
      this.windowElapsedMs = 0;
      this.badWindowStreak = 0;
      this.goodWindowStreak = 0;
      this.liteSlowSinceMs = 0;
      return;
    }

    // Ignore loading/compiling frames and 3s post-load settle window
    if (this.isBusy()) {
      this.frameWindow = [];
      this.windowElapsedMs = 0;
      return;
    }

    // Ignore extreme tab-return freezes
    if (deltaMs <= 0 || deltaMs > 2500) return;

    const now = performance.now();
    this.frameWindow.push(deltaMs);
    this.windowElapsedMs += deltaMs;

    // Evaluate ~2.5s windows (minimum 20 frames or 2.5s elapsed)
    if (this.windowElapsedMs < 2500 && this.frameWindow.length < 75) return;

    const sorted = [...this.frameWindow].sort((a, b) => a - b);
    const avgMs = this.frameWindow.reduce((a, b) => a + b, 0) / this.frameWindow.length;
    const p95Ms = sorted[Math.floor(sorted.length * 0.95)] || avgMs;
    this.frameWindow = [];
    this.windowElapsedMs = 0;

    // Lite-to-2D emergency fallback only if Auto started on Lite and stays < 20 FPS
    if (this.resolvedTier === "lite") {
      if (this.qualityMode === "auto" && !this.isModernDesktopGpu && avgMs > 55) {
        if (this.liteSlowSinceMs === 0) {
          this.liteSlowSinceMs = now;
        } else if (now - this.liteSlowSinceMs >= 6000 && !this.liteUnder20Fallback) {
          this.liteUnder20Fallback = true;
          this.fallbackListeners.forEach((l) => l(true));
        }
      } else {
        this.liteSlowSinceMs = 0;
      }
      return;
    }

    if (this.qualityMode !== "auto") return;

    const isBadWindow = avgMs > 36 || p95Ms > 180;
    const isGoodWindow = avgMs < 19 && p95Ms < 32;

    if (isBadWindow) {
      this.badWindowStreak += 1;
      this.goodWindowStreak = 0;
    } else if (isGoodWindow) {
      this.goodWindowStreak += 1;
      this.badWindowStreak = 0;
    } else {
      // Hysteresis deadband: do not flip-flop
      this.badWindowStreak = 0;
      this.goodWindowStreak = 0;
    }

    // Downgrade ONLY after 3 consecutive bad windows + 6s cooldown
    if (this.badWindowStreak >= 3 && now - this.lastAdaptationMs >= 6000) {
      const floorTier: ResolvedQualityTier = this.isModernDesktopGpu ? "low" : "lite";
      const curIdx = TIER_ORDER.indexOf(this.resolvedTier);
      const floorIdx = TIER_ORDER.indexOf(floorTier);
      if (curIdx > floorIdx) {
        const next = TIER_ORDER[curIdx - 1];
        const prev = this.resolvedTier;
        this.resolvedTier = next;
        this.badWindowStreak = 0;
        this.lastAdaptationMs = now;
        this.logTierChange(prev, next, "3-bad-windows", avgMs, p95Ms);
        this.notify();
      }
      return;
    }

    // Slow recovery upward after 5 consecutive good windows + 15s cooldown (capped at initialCapTier)
    if (this.goodWindowStreak >= 5 && now - this.lastAdaptationMs >= 15000) {
      const curIdx = TIER_ORDER.indexOf(this.resolvedTier);
      const capIdx = TIER_ORDER.indexOf(this.initialCapTier);
      if (curIdx < capIdx) {
        const next = TIER_ORDER[curIdx + 1];
        const prev = this.resolvedTier;
        this.resolvedTier = next;
        this.goodWindowStreak = 0;
        this.lastAdaptationMs = now;
        this.logTierChange(prev, next, "5-good-windows-recovery", avgMs, p95Ms);
        this.notify();
      }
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
