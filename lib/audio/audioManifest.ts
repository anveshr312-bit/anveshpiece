"use client";
import { assetPath } from "@/lib/assetPath";

export type AudioChannelId = "music" | "ambience" | "sfx" | "narration";

export interface AudioAssetEntry {
  id: string;
  channel: AudioChannelId;
  kind: "file" | "procedural";
  path: string | null;
  available: boolean;
  loop: boolean;
  defaultGain: number;
  creator: string;
  license: string;
  attribution: string;
  notes?: string;
}

/**
 * Authoritative audio manifest.
 * External music tracks remain gracefully disabled (path: null, available: false)
 * until verified royalty-free / original files are added under public/audio/.
 */
export const AUDIO_MANIFEST: Record<string, AudioAssetEntry> = {
  "prologue-narration": {
    id: "prologue-narration",
    channel: "narration",
    kind: "file",
    path: assetPath("/Prologue.mp3"),
    available: true,
    loop: false,
    defaultGain: 0.72,
    creator: "Portfolio Owner Supplied",
    license: "User-Supplied Asset",
    attribution: "Supplied /Prologue.mp3 (includes mixed backing score)",
  },
  "skypiea-music": {
    id: "skypiea-music", channel: "music", kind: "file",
    path: assetPath("/sounds/skypiea-win.mp3"), available: true, loop: true, defaultGain: .76,
    creator: "One Piece OST", license: "User-supplied, publication rights unverified",
    attribution: "We Did It, Huge Win!",
  },
  "main-menu-music": {
    id: "main-menu-music",
    channel: "music",
    kind: "file",
    path: null,
    available: false,
    loop: true,
    defaultGain: 1.0,
    creator: "Not bundled",
    license: "Pending verified royalty-free track",
    attribution: "Drop a verified loop at public/audio/music/main-menu.ogg and enable here",
  },
  "exploration-music": {
    id: "exploration-music",
    channel: "music",
    kind: "file",
    path: null,
    available: false,
    loop: true,
    defaultGain: 1.0,
    creator: "Not bundled",
    license: "Pending verified royalty-free track",
    attribution: "Drop a verified loop at public/audio/music/exploration.ogg and enable here",
  },
  "ocean-ambience": {
    id: "ocean-ambience",
    channel: "ambience",
    kind: "procedural",
    path: null,
    available: true,
    loop: true,
    defaultGain: 1.0,
    creator: "In-repo Web Audio synthesis",
    license: "Project Original",
    attribution: "Procedural stereo surf, wind, distant hull creak, and seabird bed",
  },
  "ui-and-world-sfx": {
    id: "ui-and-world-sfx",
    channel: "sfx",
    kind: "procedural",
    path: null,
    available: true,
    loop: false,
    defaultGain: 1.0,
    creator: "In-repo Web Audio synthesis",
    license: "Project Original",
    attribution: "Procedural wooden ticks, compass detents, departure swell, and encounter cues",
  },
};

export function getAudioAsset(id: string): AudioAssetEntry | undefined {
  return AUDIO_MANIFEST[id];
}
