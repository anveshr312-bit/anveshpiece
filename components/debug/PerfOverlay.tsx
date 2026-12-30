"use client";

import React, { useEffect, useState } from "react";

export interface PerfMetrics {
  fps: number;
  worstMs: number;
  avgMs: number;
  draws: number;
  tris: number;
  textures: number;
  geometries: number;
  heapMB: number | null;
  tier: string;
  assetTier?: string;
  phase: string;
  lostCount: number;
  errors: number;
  hitches?: number;
  tierChanges?: number;
}

const DEFAULT_METRICS: PerfMetrics = {
  fps: 0,
  worstMs: 0,
  avgMs: 0,
  draws: 0,
  tris: 0,
  textures: 0,
  geometries: 0,
  heapMB: null,
  tier: "auto",
  assetTier: "auto",
  phase: "",
  lostCount: 0,
  errors: 0,
  hitches: 0,
  tierChanges: 0,
};

function getWin(): (Window & { __anveshPerf?: PerfMetrics; __anveshLost?: number; __anveshErr?: number }) | null {
  return typeof window === "undefined" ? null : (window as unknown as Window & { __anveshPerf?: PerfMetrics; __anveshLost?: number; __anveshErr?: number });
}

export function recordContextLost() {
  const w = getWin();
  if (w) w.__anveshLost = (w.__anveshLost || 0) + 1;
}

export function recordPerfError() {
  const w = getWin();
  if (w) w.__anveshErr = (w.__anveshErr || 0) + 1;
}

export function isPerfEnabled(): boolean {
  if (typeof window === "undefined") return false;
  try {
    return new URLSearchParams(window.location.search).get("perf") === "1";
  } catch {
    return false;
  }
}

/** Pure DOM overlay (zero Three.js imports) shown strictly when `?perf=1` is present. */
export function PerfOverlay() {
  const [enabled, setEnabled] = useState(false);
  const [metrics, setMetrics] = useState<PerfMetrics>(DEFAULT_METRICS);

  useEffect(() => {
    if (!isPerfEnabled()) return;
    setEnabled(true);
    const id = window.setInterval(() => {
      const snap = getWin()?.__anveshPerf;
      if (snap) setMetrics({ ...snap });
    }, 500);
    return () => window.clearInterval(id);
  }, []);

  if (!enabled) return null;

  return (
    <aside
      aria-label="Performance telemetry"
      className="fixed bottom-12 left-3 z-[9999] pointer-events-none select-none font-mono text-[11px] leading-tight text-[#FFF1CE] px-2.5 py-2 rounded"
      style={{ background: "rgba(6, 16, 28, 0.86)", border: "1px solid rgba(214, 171, 88, 0.45)" }}
    >
      <div>FPS: <b>{metrics.fps}</b> · avg {metrics.avgMs}ms · worst {metrics.worstMs}ms</div>
      <div>Draws: <b>{metrics.draws}</b> · Tris: <b>{(metrics.tris / 1000).toFixed(1)}k</b></div>
      <div>Tex: {metrics.textures} · Geo: {metrics.geometries}{metrics.heapMB !== null ? ` · Heap: ${metrics.heapMB}MB` : ""}</div>
      <div>Tier: <b>{metrics.tier}</b> (assets: {metrics.assetTier || metrics.tier}) · {metrics.phase}</div>
      <div>Hitches&gt;100ms: {metrics.hitches || 0} · TierΔ: {metrics.tierChanges || 0}</div>
      {(metrics.lostCount > 0 || metrics.errors > 0) && (
        <div className="text-[#ff8a7a]">CtxLost: {metrics.lostCount} · Err: {metrics.errors}</div>
      )}
    </aside>
  );
}
