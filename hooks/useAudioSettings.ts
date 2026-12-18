"use client";

import { useCallback } from "react";
import { useAudio } from "./useAudio";

export function useAudioSettings() {
  const { settings, setChannelLevel, setMuted } = useAudio();

  const setMasterVolume = useCallback(
    (v: number) => setChannelLevel("master", v),
    [setChannelLevel]
  );
  const setMusicVolume = useCallback(
    (v: number) => setChannelLevel("music", v),
    [setChannelLevel]
  );
  const setAmbienceVolume = useCallback(
    (v: number) => setChannelLevel("ambience", v),
    [setChannelLevel]
  );
  const setSfxVolume = useCallback(
    (v: number) => setChannelLevel("sfx", v),
    [setChannelLevel]
  );
  const setNarrationVolume = useCallback(
    (v: number) => setChannelLevel("narration", v),
    [setChannelLevel]
  );
  const setSfxEnabled = useCallback(
    (enabled: boolean) => setChannelLevel("sfx", enabled ? 0.55 : 0),
    [setChannelLevel]
  );

  return {
    masterVolume: settings.master,
    musicVolume: settings.music,
    ambienceVolume: settings.ambience,
    sfxVolume: settings.sfx,
    narrationVolume: settings.narration,
    muted: settings.muted,
    sfxEnabled: settings.sfx > 0.01,
    setMasterVolume,
    setMusicVolume,
    setAmbienceVolume,
    setSfxVolume,
    setNarrationVolume,
    setMuted,
    setSfxEnabled,
  };
}
