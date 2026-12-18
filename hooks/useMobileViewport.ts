"use client";

import { useEffect, useState } from "react";
import {
  mobileViewportController,
  MobileViewportSnapshot,
} from "@/lib/viewport/orientationController";

const INITIAL_SSR_SNAPSHOT: MobileViewportSnapshot = {
  isMobileDevice: false,
  isLandscape: true,
  isPortraitBlocked: false,
  portraitOverride: false,
  width: 1280,
  height: 720,
  fullscreenSupported: false,
  isFullscreen: false,
};

export function useMobileViewport(): MobileViewportSnapshot {
  const [snap, setSnap] = useState<MobileViewportSnapshot>(INITIAL_SSR_SNAPSHOT);

  useEffect(() => {
    setSnap(mobileViewportController.getSnapshot());
    return mobileViewportController.subscribe(setSnap);
  }, []);

  return snap;
}
