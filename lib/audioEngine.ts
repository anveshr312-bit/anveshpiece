"use client";

import { audioManager } from "@/lib/audio/AudioManager";

/**
 * Compatibility adapter over the centralized GameAudioManager.
 */
export const audioEngine = {
  unlock: () => audioManager.unlock(),
  get masterVolume() {
    const s = audioManager.getSettings();
    return s.muted ? 0 : s.master;
  },
  get sfxEnabled() {
    const s = audioManager.getSettings();
    return !s.muted && s.sfx > 0.01;
  },
  setMasterVolume: (vol: number) => audioManager.setChannelLevel("master", vol),
  setSfxEnabled: (enabled: boolean) =>
    audioManager.setChannelLevel("sfx", enabled ? 0.55 : 0),
  playSelectTick: () => audioManager.playSfx("menu-move"),
  playConfirmChime: () => audioManager.playSfx("menu-confirm"),
  playReturnTick: () => audioManager.playSfx("menu-back"),
  getSnapshot: () => {
    const s = audioManager.getSettings();
    return {
      masterVolume: s.master,
      sfxEnabled: s.sfx > 0.01,
    };
  },
  subscribe: (fn: () => void) => audioManager.subscribe(fn),
};
