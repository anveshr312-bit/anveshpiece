"use client";

export interface VoyageSave {
  version: number;
  prologueCompleted: boolean;
  sailingProgress: number;
  discoveredDestinations: string[];
  discoveredPoneglyphs: string[];
  lastVisitedAt: number;
}

const STORAGE_KEY = "op_voyage_save_v1";
const CURRENT_VERSION = 1;

function createDefaultSave(): VoyageSave {
  return {
    version: CURRENT_VERSION,
    prologueCompleted: false,
    sailingProgress: 0,
    discoveredDestinations: [],
    discoveredPoneglyphs: [],
    lastVisitedAt: 0,
  };
}

function sanitizeStringArray(val: unknown): string[] {
  if (!Array.isArray(val)) return [];
  return Array.from(new Set(val.filter((item): item is string => typeof item === "string" && item.length > 0)));
}

export function loadVoyageSave(): VoyageSave {
  if (typeof window === "undefined") return createDefaultSave();
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return createDefaultSave();
    const parsed = JSON.parse(raw) as Partial<VoyageSave>;
    if (!parsed || typeof parsed !== "object" || parsed.version !== CURRENT_VERSION) {
      return createDefaultSave();
    }
    const progress =
      typeof parsed.sailingProgress === "number" && Number.isFinite(parsed.sailingProgress)
        ? Math.max(0, parsed.sailingProgress)
        : 0;
    return {
      version: CURRENT_VERSION,
      prologueCompleted: Boolean(parsed.prologueCompleted),
      sailingProgress: progress,
      discoveredDestinations: sanitizeStringArray(parsed.discoveredDestinations),
      discoveredPoneglyphs: sanitizeStringArray(parsed.discoveredPoneglyphs),
      lastVisitedAt:
        typeof parsed.lastVisitedAt === "number" && Number.isFinite(parsed.lastVisitedAt)
          ? parsed.lastVisitedAt
          : 0,
    };
  } catch {
    return createDefaultSave();
  }
}

export function writeVoyageSave(save: VoyageSave): void {
  if (typeof window === "undefined") return;
  try {
    const payload: VoyageSave = {
      version: CURRENT_VERSION,
      prologueCompleted: Boolean(save.prologueCompleted),
      sailingProgress: Number.isFinite(save.sailingProgress) ? Math.max(0, save.sailingProgress) : 0,
      discoveredDestinations: sanitizeStringArray(save.discoveredDestinations),
      discoveredPoneglyphs: sanitizeStringArray(save.discoveredPoneglyphs),
      lastVisitedAt: Date.now(),
    };
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
  } catch {
    // Ignore storage quota or private-browsing restrictions
  }
}

export function updateVoyageSave(updater: (current: VoyageSave) => VoyageSave): VoyageSave {
  const next = updater(loadVoyageSave());
  writeVoyageSave(next);
  return next;
}

export function hasValidContinueProgress(save: VoyageSave): boolean {
  return save.prologueCompleted && save.sailingProgress > 0.001;
}
