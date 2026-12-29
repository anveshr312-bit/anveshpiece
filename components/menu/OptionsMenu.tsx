"use client";

import React, { useEffect, useState, useCallback } from "react";
import {
  useGraphicsQuality,
  graphicsQuality,
  QualityMode,
  ReducedMotionMode,
} from "@/hooks/useGraphicsSettings";
import { useAudioSettings } from "@/hooks/useAudioSettings";
import { useMobileViewport } from "@/hooks/useMobileViewport";
import { mobileViewportController } from "@/lib/viewport/orientationController";
import { audioManager } from "@/lib/audio/AudioManager";
import styles from "./MainMenu.module.css";

interface OptionsMenuProps {
  onBack: () => void;
}

const QUALITY_MODES: QualityMode[] = ["auto", "high", "medium", "low", "lite"];
const MOTION_MODES: ReducedMotionMode[] = ["system", "on", "off"];

export function OptionsMenu({ onBack }: OptionsMenuProps) {
  const { qualityMode, resolvedTier, reducedMotionMode } = useGraphicsQuality();
  const {
    masterVolume,
    musicVolume,
    ambienceVolume,
    sfxVolume,
    narrationVolume,
    muted,
    setMasterVolume,
    setMusicVolume,
    setAmbienceVolume,
    setSfxVolume,
    setNarrationVolume,
    setMuted,
  } = useAudioSettings();

  const { fullscreenSupported, isFullscreen } = useMobileViewport();
  const [fullscreenStatus, setFullscreenStatus] = useState<string | null>(null);

  useEffect(() => {
    setFullscreenStatus(null);
  }, [isFullscreen]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        audioManager.playSfx("menu-back");
        onBack();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onBack]);

  const cycleQuality = useCallback(() => {
    audioManager.unlock();
    audioManager.playSfx("menu-move");
    const next = QUALITY_MODES[(QUALITY_MODES.indexOf(qualityMode) + 1) % QUALITY_MODES.length];
    graphicsQuality.setQualityMode(next);
  }, [qualityMode]);

  const cycleMotion = useCallback(() => {
    audioManager.unlock();
    audioManager.playSfx("menu-move");
    const next =
      MOTION_MODES[(MOTION_MODES.indexOf(reducedMotionMode) + 1) % MOTION_MODES.length];
    graphicsQuality.setReducedMotionMode(next);
  }, [reducedMotionMode]);

  const toggleMute = useCallback(() => {
    audioManager.unlock();
    const next = !muted;
    setMuted(next);
    if (!next) audioManager.playSfx("menu-move");
  }, [muted, setMuted]);

  const toggleFullscreen = useCallback(async () => {
    audioManager.unlock();
    audioManager.playSfx("menu-move");
    if (!fullscreenSupported) {
      setFullscreenStatus("Unsupported");
      return;
    }
    const entered = await mobileViewportController.toggleFullscreenLandscape();
    if (!entered && !document.fullscreenElement && !isFullscreen) {
      setFullscreenStatus("Unavailable");
    }
  }, [fullscreenSupported, isFullscreen]);

  const qualityLabel =
    qualityMode === "auto"
      ? `Auto (${resolvedTier})`
      : qualityMode.charAt(0).toUpperCase() + qualityMode.slice(1);

  const motionLabel =
    reducedMotionMode === "system"
      ? "System"
      : reducedMotionMode === "on"
        ? "On"
        : "Off";

  return (
    <div className={styles.submenuPanel} role="region" aria-label="Options">
      <h2 className={styles.submenuHeading}>Options</h2>

      <div className={styles.optionsListGrid}>
        <div className={styles.optionRow}>
          <label htmlFor="opt-master-vol">Master</label>
          <div className="flex items-center gap-2">
            <input
              id="opt-master-vol"
              type="range"
              min={0}
              max={100}
              step={5}
              value={Math.round(masterVolume * 100)}
              onChange={(e) => setMasterVolume(Number(e.target.value) / 100)}
              className={styles.volumeSlider}
            />
            <span className="w-9 text-right tabular-nums text-[#FFF1CE]">
              {Math.round(masterVolume * 100)}%
            </span>
          </div>
        </div>

        <div className={styles.optionRow}>
          <label htmlFor="opt-music-vol">Music</label>
          <div className="flex items-center gap-2">
            <input
              id="opt-music-vol"
              type="range"
              min={0}
              max={100}
              step={5}
              value={Math.round(musicVolume * 100)}
              onChange={(e) => setMusicVolume(Number(e.target.value) / 100)}
              className={styles.volumeSlider}
            />
            <span className="w-9 text-right tabular-nums text-[#FFF1CE]">
              {Math.round(musicVolume * 100)}%
            </span>
          </div>
        </div>

        <div className={styles.optionRow}>
          <label htmlFor="opt-ambience-vol">Ambience</label>
          <div className="flex items-center gap-2">
            <input
              id="opt-ambience-vol"
              type="range"
              min={0}
              max={100}
              step={5}
              value={Math.round(ambienceVolume * 100)}
              onChange={(e) => setAmbienceVolume(Number(e.target.value) / 100)}
              className={styles.volumeSlider}
            />
            <span className="w-9 text-right tabular-nums text-[#FFF1CE]">
              {Math.round(ambienceVolume * 100)}%
            </span>
          </div>
        </div>

        <div className={styles.optionRow}>
          <label htmlFor="opt-sfx-vol">Effects</label>
          <div className="flex items-center gap-2">
            <input
              id="opt-sfx-vol"
              type="range"
              min={0}
              max={100}
              step={5}
              value={Math.round(sfxVolume * 100)}
              onChange={(e) => setSfxVolume(Number(e.target.value) / 100)}
              className={styles.volumeSlider}
            />
            <span className="w-9 text-right tabular-nums text-[#FFF1CE]">
              {Math.round(sfxVolume * 100)}%
            </span>
          </div>
        </div>

        <div className={styles.optionRow}>
          <label htmlFor="opt-narration-vol">Narration</label>
          <div className="flex items-center gap-2">
            <input
              id="opt-narration-vol"
              type="range"
              min={0}
              max={100}
              step={5}
              value={Math.round(narrationVolume * 100)}
              onChange={(e) => setNarrationVolume(Number(e.target.value) / 100)}
              className={styles.volumeSlider}
            />
            <span className="w-9 text-right tabular-nums text-[#FFF1CE]">
              {Math.round(narrationVolume * 100)}%
            </span>
          </div>
        </div>

        <div className={styles.optionRow}>
          <span>Mute All</span>
          <button
            type="button"
            onClick={toggleMute}
            className={styles.optionButton}
            aria-pressed={muted}
          >
            {muted ? "Muted" : "Unmuted"}
          </button>
        </div>

        <div className={styles.optionRow}>
          <span>Graphics Quality</span>
          <button
            type="button"
            onClick={cycleQuality}
            className={styles.optionButton}
          >
            {qualityLabel}
          </button>
        </div>

        <div className={styles.optionRow}>
          <span>Reduced Motion</span>
          <button
            type="button"
            onClick={cycleMotion}
            className={styles.optionButton}
          >
            {motionLabel}
          </button>
        </div>

        <div className={styles.optionRow}>
          <span>Fullscreen</span>
          <button
            type="button"
            onClick={toggleFullscreen}
            disabled={!fullscreenSupported}
            className={`${styles.optionButton} ${
              !fullscreenSupported ? "opacity-55 cursor-not-allowed" : ""
            }`}
          >
            {fullscreenStatus ?? (!fullscreenSupported ? "Unavailable" : isFullscreen ? "Exit" : "Enter")}
          </button>
        </div>
      </div>

      <button
        type="button"
        autoFocus
        onClick={() => {
          audioManager.playSfx("menu-back");
          onBack();
        }}
        className={styles.backButton}
      >
        <span aria-hidden="true" className="text-[#D6AB58]">‹</span>
        <span>Back</span>
      </button>
    </div>
  );
}
