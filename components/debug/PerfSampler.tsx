"use client";

import { useRef } from "react";
import { useThree, useFrame } from "@react-three/fiber";
import { graphicsQuality } from "@/components/waves/systems/GraphicsQuality";
import { journeyManager } from "@/components/waves/systems/JourneyManager";
import type { PerfMetrics } from "./PerfOverlay";

export interface HitchEvent {
  tMs: number;
  dtMs: number;
  phase: string;
  tier: string;
  cause: string;
  draws: number;
  tris: number;
}

/** Lightweight R3F sampler — publishes stats, tier changes & >100ms hitches with cause. Zero React setState per frame. */
export function PerfSampler() {
  const { gl } = useThree();
  const accumRef = useRef({ frames: 0, sumMs: 0, worstMs: 0, lastReport: 0, lastTs: 0, lastBurstAt: -Infinity });

  useFrame(() => {
    const now = performance.now();
    const acc = accumRef.current;
    if (acc.lastTs === 0) {
      acc.lastTs = now;
      acc.lastReport = now;
      return;
    }
    const dt = now - acc.lastTs;
    acc.lastTs = now;

    if (dt > 0 && dt < 15000) {
      acc.frames += 1;
      acc.sumMs += dt;
      if (dt > acc.worstMs) acc.worstMs = dt;

      if (dt > 100) {
        const busy = graphicsQuality.getBusyReason();
        const burstRecent = Math.abs(now - journeyManager.burstAt) < 1200;
        const cause = busy
          ? busy
          : burstRecent
            ? "burst-flight"
            : journeyManager.phase === "LOADING_DESCENT" || journeyManager.phase === "HOLDING_PATTERN"
              ? "intro-load"
              : gl.info.render.triangles > 350000
                ? "heavy-frame-gpu"
                : "cpu-or-gc";
        const w = window as unknown as { __anveshHitches?: HitchEvent[] };
        if (!w.__anveshHitches) w.__anveshHitches = [];
        w.__anveshHitches.push({
          tMs: Math.round(now),
          dtMs: Math.round(dt),
          phase: journeyManager.phase,
          tier: graphicsQuality.resolvedTier,
          cause,
          draws: gl.info.render.calls,
          tris: gl.info.render.triangles,
        });
      }
    }

    if (now - acc.lastReport >= 500) {
      const avg = acc.frames > 0 ? acc.sumMs / acc.frames : 0;
      const mem = (performance as Performance & { memory?: { usedJSHeapSize: number } }).memory;
      const w = window as unknown as {
        __anveshPerf?: PerfMetrics;
        __anveshLost?: number;
        __anveshErr?: number;
        __anveshHitches?: HitchEvent[];
      };
      w.__anveshPerf = {
        fps: avg > 0 ? Math.round(1000 / avg) : 0,
        avgMs: Math.round(avg * 10) / 10,
        worstMs: Math.round(acc.worstMs * 10) / 10,
        draws: gl.info.render.calls,
        tris: gl.info.render.triangles,
        textures: gl.info.memory.textures,
        geometries: gl.info.memory.geometries,
        heapMB: mem ? Math.round(mem.usedJSHeapSize / 1048576) : null,
        tier: graphicsQuality.resolvedTier,
        assetTier: graphicsQuality.assetTier,
        phase: journeyManager.phase,
        lostCount: w.__anveshLost || 0,
        errors: w.__anveshErr || 0,
        hitches: w.__anveshHitches?.length || 0,
        tierChanges: graphicsQuality.tierLog.length,
      };
      acc.frames = 0;
      acc.sumMs = 0;
      acc.worstMs = 0;
      acc.lastReport = now;
    }
  });

  return null;
}
