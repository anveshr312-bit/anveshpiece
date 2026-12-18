"use client";

export interface MobileViewportSnapshot {
  isMobileDevice: boolean;
  isLandscape: boolean;
  isPortraitBlocked: boolean;
  portraitOverride: boolean;
  width: number;
  height: number;
  fullscreenSupported: boolean;
  isFullscreen: boolean;
}

type Listener = (snap: MobileViewportSnapshot) => void;

const PORTRAIT_OVERRIDE_KEY = "op_portrait_override_v1";

function matchMediaSafe(query: string): boolean {
  if (typeof window === "undefined" || !window.matchMedia) return false;
  try {
    return window.matchMedia(query).matches;
  } catch {
    return false;
  }
}

function readViewportSize(): { width: number; height: number } {
  if (typeof window === "undefined") return { width: 1280, height: 720 };
  const vv = window.visualViewport;
  const width = Math.round(vv?.width ?? window.innerWidth ?? document.documentElement.clientWidth ?? 1280);
  const height = Math.round(vv?.height ?? window.innerHeight ?? document.documentElement.clientHeight ?? 720);
  return { width: Math.max(width, 1), height: Math.max(height, 1) };
}

/**
 * Detects touch-first mobile/tablet hardware using pointer, hover, touch points,
 * and physical screen short edge — never classifying a narrow desktop mouse window as mobile.
 */
function detectIsMobileDevice(): boolean {
  if (typeof window === "undefined") return false;

  const coarsePrimary = matchMediaSafe("(pointer: coarse)");
  const hoverNone = matchMediaSafe("(hover: none)");
  const anyCoarse = matchMediaSafe("(any-pointer: coarse)");
  const fineHoverDesktop = matchMediaSafe("(pointer: fine) and (hover: hover)");
  const touchPoints = typeof navigator !== "undefined" ? navigator.maxTouchPoints || 0 : 0;

  const screenW = window.screen?.width || window.innerWidth;
  const screenH = window.screen?.height || window.innerHeight;
  const shortScreenSide = Math.min(screenW, screenH);

  // Typical phones & tablets have coarse pointer or no hover capability + touch points
  if ((coarsePrimary || hoverNone) && touchPoints > 0) {
    return true;
  }

  // Fallback for touch-emulated environments where fine pointer isn't primary desktop mouse
  if (!fineHoverDesktop && anyCoarse && touchPoints > 0 && shortScreenSide <= 1024) {
    return true;
  }

  return false;
}

function detectIsLandscape(width: number, height: number): boolean {
  if (typeof window === "undefined") return true;
  if (width !== height) {
    return width > height;
  }
  return matchMediaSafe("(orientation: landscape)");
}

function readFullscreenSupported(): boolean {
  if (typeof document === "undefined") return false;
  const doc = document as Document & { webkitFullscreenEnabled?: boolean };
  return Boolean(doc.fullscreenEnabled || doc.webkitFullscreenEnabled);
}

function readIsFullscreen(): boolean {
  if (typeof document === "undefined") return false;
  const doc = document as Document & { webkitFullscreenElement?: Element | null };
  return Boolean(doc.fullscreenElement || doc.webkitFullscreenElement);
}

class MobileViewportController {
  private initialized = false;
  private isMobileDevice = false;
  private isLandscape = true;
  private portraitOverride = false;
  private width = 1280;
  private height = 720;
  private fullscreenSupported = false;
  private isFullscreen = false;

  private stabilizeTimer: number | null = null;
  private resizeObserver: ResizeObserver | null = null;
  private listeners = new Set<Listener>();
  private fullscreenAttempted = false;

  public ensureInit() {
    if (this.initialized || typeof window === "undefined") return;
    this.initialized = true;

    try {
      this.portraitOverride = window.sessionStorage.getItem(PORTRAIT_OVERRIDE_KEY) === "1";
    } catch {
      this.portraitOverride = false;
    }

    const { width, height } = readViewportSize();
    this.width = width;
    this.height = height;
    this.isMobileDevice = detectIsMobileDevice();
    this.isLandscape = detectIsLandscape(width, height);
    this.fullscreenSupported = readFullscreenSupported();
    this.isFullscreen = readIsFullscreen();

    const mqOrientation = window.matchMedia?.("(orientation: landscape)");
    const mqPointer = window.matchMedia?.("(pointer: coarse)");

    const scheduleEval = (immediateOnPortrait = true) => {
      const nextDims = readViewportSize();
      const nextMobile = detectIsMobileDevice();
      const nextLandscape = detectIsLandscape(nextDims.width, nextDims.height);

      // Pause immediately when turning into portrait on a mobile device so GPU/audio halt at once
      if (immediateOnPortrait && nextMobile && !nextLandscape && this.isLandscape) {
        if (this.stabilizeTimer !== null) {
          window.clearTimeout(this.stabilizeTimer);
          this.stabilizeTimer = null;
        }
        this.width = nextDims.width;
        this.height = nextDims.height;
        this.isMobileDevice = nextMobile;
        this.isLandscape = false;
        this.notify();
        return;
      }

      // Wait briefly for browser toolbars & visualViewport dimensions to stabilize into landscape
      if (this.stabilizeTimer !== null) {
        window.clearTimeout(this.stabilizeTimer);
      }
      this.stabilizeTimer = window.setTimeout(() => {
        this.stabilizeTimer = null;
        const settled = readViewportSize();
        const settledMobile = detectIsMobileDevice();
        const settledLandscape = detectIsLandscape(settled.width, settled.height);
        const changed =
          this.width !== settled.width ||
          this.height !== settled.height ||
          this.isMobileDevice !== settledMobile ||
          this.isLandscape !== settledLandscape;

        this.width = settled.width;
        this.height = settled.height;
        this.isMobileDevice = settledMobile;
        this.isLandscape = settledLandscape;
        if (changed) {
          this.notify();
        }
      }, 130);
    };

    const onImmediateResize = () => scheduleEval(true);
    window.addEventListener("resize", onImmediateResize, { passive: true });
    window.addEventListener("orientationchange", onImmediateResize, { passive: true });
    window.visualViewport?.addEventListener("resize", onImmediateResize, { passive: true });
    window.screen?.orientation?.addEventListener?.("change", onImmediateResize);
    mqOrientation?.addEventListener?.("change", onImmediateResize);
    mqPointer?.addEventListener?.("change", onImmediateResize);

    if (typeof ResizeObserver !== "undefined" && document.documentElement) {
      this.resizeObserver = new ResizeObserver(() => scheduleEval(true));
      this.resizeObserver.observe(document.documentElement);
    }

    const onFullscreenChange = () => {
      const fs = readIsFullscreen();
      if (this.isFullscreen !== fs) {
        this.isFullscreen = fs;
        if (!fs) {
          try {
            (window.screen?.orientation as ScreenOrientation & { unlock?: () => void })?.unlock?.();
          } catch {
            // Ignore unsupported orientation unlock
          }
        }
        this.notify();
      }
    };

    document.addEventListener("fullscreenchange", onFullscreenChange);
    document.addEventListener("webkitfullscreenchange", onFullscreenChange);
  }

  public getSnapshot(): MobileViewportSnapshot {
    this.ensureInit();
    const isPortraitBlocked =
      this.isMobileDevice && !this.isLandscape && !this.portraitOverride;
    return {
      isMobileDevice: this.isMobileDevice,
      isLandscape: this.isLandscape,
      isPortraitBlocked,
      portraitOverride: this.portraitOverride,
      width: this.width,
      height: this.height,
      fullscreenSupported: this.fullscreenSupported,
      isFullscreen: this.isFullscreen,
    };
  }

  public setPortraitOverride(allow: boolean) {
    this.ensureInit();
    if (this.portraitOverride === allow) return;
    this.portraitOverride = allow;
    try {
      if (allow) window.sessionStorage.setItem(PORTRAIT_OVERRIDE_KEY, "1");
      else window.sessionStorage.removeItem(PORTRAIT_OVERRIDE_KEY);
    } catch {
      // Ignore storage restriction
    }
    this.notify();
  }

  /**
   * Optional user-gesture fullscreen & landscape orientation lock.
   * Rejections on unsupported browsers (e.g. iOS Safari) are swallowed gracefully without retry loops.
   */
  public async toggleFullscreenLandscape(): Promise<boolean> {
    this.ensureInit();
    if (!this.fullscreenSupported) return false;
    this.fullscreenAttempted = true;

    const docEl = document.documentElement as HTMLElement & {
      webkitRequestFullscreen?: () => Promise<void> | void;
    };
    const doc = document as Document & {
      webkitExitFullscreen?: () => Promise<void> | void;
      webkitFullscreenElement?: Element | null;
    };

    try {
      if (!readIsFullscreen()) {
        if (docEl.requestFullscreen) {
          await docEl.requestFullscreen({ navigationUI: "hide" } as FullscreenOptions);
        } else if (docEl.webkitRequestFullscreen) {
          await docEl.webkitRequestFullscreen();
        }
        if (this.isMobileDevice) {
          try {
            const orient = window.screen?.orientation as
              | (ScreenOrientation & { lock?: (orientation: string) => Promise<void> })
              | undefined;
            if (orient && typeof orient.lock === "function") {
              await orient.lock("landscape");
            }
          } catch {
            // Browser rejected lock or does not support ScreenOrientation.lock in this context
          }
        }
        return true;
      } else {
        if (document.exitFullscreen) {
          await document.exitFullscreen();
        } else if (doc.webkitExitFullscreen) {
          await doc.webkitExitFullscreen();
        }
        return false;
      }
    } catch {
      return false;
    }
  }

  public hasAttemptedFullscreen(): boolean {
    return this.fullscreenAttempted;
  }

  public subscribe(listener: Listener): () => void {
    this.ensureInit();
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private notify() {
    const snap = this.getSnapshot();
    this.listeners.forEach((l) => l(snap));
  }
}

export const mobileViewportController = new MobileViewportController();
