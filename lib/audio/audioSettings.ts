"use client";

export interface AudioChannelSettings {
  master: number;
  music: number;
  ambience: number;
  sfx: number;
  narration: number;
  muted: boolean;
}

export const DEFAULT_AUDIO_SETTINGS: AudioChannelSettings = {
  master: 0.7,
  music: 0.35,
  ambience: 0.45,
  sfx: 0.55,
  narration: 0.9,
  muted: false,
};

const STORAGE_KEY = "op_audio_channels_v1";
const LEGACY_STORAGE_KEY = "op_audio_settings_v1";

function clamp01(val: unknown, fallback: number): number {
  if (typeof val !== "number" || !Number.isFinite(val)) return fallback;
  return Math.min(Math.max(val, 0), 1);
}

export function loadAudioSettings(): AudioChannelSettings {
  if (typeof window === "undefined") return { ...DEFAULT_AUDIO_SETTINGS };
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const p = JSON.parse(raw) as Partial<AudioChannelSettings>;
      return {
        master: clamp01(p.master, DEFAULT_AUDIO_SETTINGS.master),
        music: clamp01(p.music, DEFAULT_AUDIO_SETTINGS.music),
        ambience: clamp01(p.ambience, DEFAULT_AUDIO_SETTINGS.ambience),
        sfx: clamp01(p.sfx, DEFAULT_AUDIO_SETTINGS.sfx),
        narration: clamp01(p.narration, DEFAULT_AUDIO_SETTINGS.narration),
        muted: Boolean(p.muted),
      };
    }

    // Migrate previous single-master volume setting cleanly if present
    const legacyRaw = window.localStorage.getItem(LEGACY_STORAGE_KEY);
    if (legacyRaw) {
      const leg = JSON.parse(legacyRaw) as { masterVolume?: number; sfxEnabled?: boolean };
      return {
        ...DEFAULT_AUDIO_SETTINGS,
        master: clamp01(leg.masterVolume, DEFAULT_AUDIO_SETTINGS.master),
        sfx: leg.sfxEnabled === false ? 0 : DEFAULT_AUDIO_SETTINGS.sfx,
      };
    }
  } catch {
    // Ignore storage read errors
  }
  return { ...DEFAULT_AUDIO_SETTINGS };
}

export function saveAudioSettings(settings: AudioChannelSettings): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // Ignore storage write errors
  }
}
