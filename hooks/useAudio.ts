"use client";

import { useEffect, useState, useCallback } from "react";
import { audioManager } from "@/lib/audio/AudioManager";
import type { AudioChannelId } from "@/lib/audio/audioManifest";

export function useAudio() {
  const [settings, setSettings] = useState(() => audioManager.getSettings());

  useEffect(() => {
    setSettings(audioManager.getSettings());
    return audioManager.subscribe(() => {
      setSettings(audioManager.getSettings());
    });
  }, []);

  const setChannelLevel = useCallback((channel: "master" | AudioChannelId, value: number) => {
    audioManager.unlock();
    audioManager.setChannelLevel(channel, value);
  }, []);

  const setMuted = useCallback((muted: boolean) => {
    audioManager.unlock();
    audioManager.setMuted(muted);
  }, []);

  return {
    settings,
    setChannelLevel,
    setMuted,
  };
}
