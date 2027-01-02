"use client";

import { balloonVoice } from "./balloonVoice";

import { AUDIO_MANIFEST, AudioChannelId } from "./audioManifest";
import {
  AudioChannelSettings,
  loadAudioSettings,
  saveAudioSettings,
} from "./audioSettings";
import type { EncounterSoundId } from "@/lib/journey/encounters";

export type SfxId =
  | "thunder" | "reveal" | "timber" | "stream-rise" | "stream-spray"
  | "sky-fall" | "sky-fill" | "sky-catch" | "sky-splash"
  | "menu-move"
  | "menu-confirm"
  | "menu-back"
  | "compass"
  | "departure"
  | "sail"
  | "mist"
  | "encounter-dismiss"
  | EncounterSoundId;

export type AudioSceneMode =
  | "silent"
  | "main-menu"
  | "departure"
  | "mist"
  | "prologue"
  | "exploring"
  | "encounter";

class GameAudioManager {
  private settings: AudioChannelSettings = loadAudioSettings();
  private initialized = false;
  private unlocked = false;
  private ctx: AudioContext | null = null;

  private masterGain: GainNode | null = null;
  private musicGain: GainNode | null = null;
  private ambienceGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private narrationGain: GainNode | null = null;

  // Procedural ocean bed nodes
  private noiseBuffer: AudioBuffer | null = null;
  private ambienceRunning = false;
  private oceanFilter: BiquadFilterNode | null = null;
  private breezeFilter: BiquadFilterNode | null = null;
  private ambienceLevelGain: GainNode | null = null;
  private ambientDetailTimer: number | null = null;

  // Narration (single reused HTMLAudioElement)
  private narrationAudio: HTMLAudioElement | null = null;
  private narrationPlaying = false;
  private narrationFadeRaf: number | null = null;
  private narrationFadeFactor = 0;

  // Music streaming element (used only when manifest entry has available: true & valid path)
  private musicAudio: HTMLAudioElement | null = null;
  private currentMusicTrackId: string | null = null;
  private musicFadeFactor = 0;
  private fadeFrame = 0;
  private skyMusic: HTMLAudioElement | null = null;
  private voyageLayer: "sea"|"storm"|"hush"|"launch"|"arrival"|"island"|"return" = "sea";
  public prepareDescent() {
    // All descent sounds use Web Audio, including the spray and balloon.
    if (!this.settings.muted && this.ctx) this.getNoiseBuffer(this.ctx);
  }

  public prepareSkyAudio(){
    if(this.skyMusic || this.settings.muted)return;
    this.skyMusic=new Audio();
    this.skyMusic.preload="auto";
    this.skyMusic.src=AUDIO_MANIFEST["skypiea-music"].path!;
  }
  public setVoyageLayer(layer: GameAudioManager["voyageLayer"]){
    if(layer===this.voyageLayer)return;
    this.voyageLayer=layer;
    if(layer==="launch")this.prepareSkyAudio();
    if(layer==="arrival" && !this.settings.muted && !this.isPlaybackSuspended)this.playDistantSeaBird();
    this.applySceneMix();
  }

  private currentMode: AudioSceneMode = "silent";
  private isTabHidden = false;
  private isOrientationPaused = false;
  private lastTickMs = 0;
  private listeners = new Set<() => void>();

  private get isPlaybackSuspended(): boolean {
    return this.isTabHidden || this.isOrientationPaused;
  }

  private ensureInit() {
    if (this.initialized || typeof window === "undefined") return;
    this.initialized = true;
    this.settings = loadAudioSettings();

    document.addEventListener("visibilitychange", this.handleVisibilityChange);
  }

  private handleVisibilityChange = () => {
    if (typeof document === "undefined") return;
    this.isTabHidden = document.hidden;
    this.syncPlaybackSuspension();
  };

  public setOrientationPaused(paused: boolean) {
    this.ensureInit();
    if (this.isOrientationPaused === paused) return;
    this.isOrientationPaused = paused;
    this.syncPlaybackSuspension();
  }

  private syncPlaybackSuspension() {
    if (this.isPlaybackSuspended) {
      if (this.ctx && this.ctx.state === "running") {
        this.ctx.suspend().catch(() => {});
      }
      if (this.narrationAudio && !this.narrationAudio.paused) {
        this.narrationAudio.pause();
      }
      if (this.musicAudio && !this.musicAudio.paused) {
        this.musicAudio.pause();
      }
    } else {
      if (this.unlocked && this.ctx && this.ctx.state === "suspended") {
        this.ctx.resume().catch(() => {});
      }
      if (this.narrationPlaying && this.narrationAudio && this.narrationAudio.paused) {
        this.narrationAudio.play().catch(() => {});
      }
      if (
        this.unlocked &&
        this.musicAudio &&
        this.musicAudio.paused &&
        this.currentMusicTrackId &&
        this.currentMode !== "prologue"
      ) {
        this.musicAudio.play().catch(() => {});
      }
    }
  }

  private ensureAudioContext(): AudioContext | null {
    this.ensureInit();
    if (typeof window === "undefined") return null;

    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      try {
        this.ctx = new AudioCtx();
        this.masterGain = this.ctx.createGain();
        this.musicGain = this.ctx.createGain();
        this.ambienceGain = this.ctx.createGain();
        this.sfxGain = this.ctx.createGain();
        this.narrationGain = this.ctx.createGain();

        this.musicGain.connect(this.masterGain);
        this.ambienceGain.connect(this.masterGain);
        this.sfxGain.connect(this.masterGain);
        this.narrationGain.connect(this.masterGain);
        this.masterGain.connect(this.ctx.destination);

        this.applyGainSettings(0.02);
      } catch {
        return null;
      }
    }

    if (this.ctx.state === "suspended" && !this.isPlaybackSuspended) {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  /** Must be called synchronously inside a genuine user interaction handler */
  public unlock() {
    this.ensureInit();
    this.unlocked = true;
    const ctx = this.ensureAudioContext();
    if (ctx && !this.ambienceRunning) {
      this.startOceanAmbience(ctx);
    }
    this.applySceneMix();
  }

  private applyGainSettings(rampSec = 0.06) {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const masterVal = this.settings.muted ? 0 : this.settings.master;

    this.masterGain.gain.setTargetAtTime(masterVal, now, rampSec);
    this.musicGain?.gain.setTargetAtTime(this.settings.music, now, rampSec);
    this.ambienceGain?.gain.setTargetAtTime(this.settings.ambience, now, rampSec);
    this.sfxGain?.gain.setTargetAtTime(this.settings.sfx, now, rampSec);
    this.narrationGain?.gain.setTargetAtTime(this.settings.narration, now, rampSec);

    this.syncExternalElementVolumes();
  }

  private syncExternalElementVolumes() {
    const masterScale = this.settings.muted ? 0 : this.settings.master;
    if (this.narrationAudio) {
      const entry = AUDIO_MANIFEST["prologue-narration"];
      const base = entry ? entry.defaultGain : 0.72;
      this.narrationAudio.volume = Math.min(
        1,
        Math.max(0, masterScale * this.settings.narration * base * this.narrationFadeFactor)
      );
    }
    if (this.musicAudio) {
      this.musicAudio.volume = Math.min(
        1,
        Math.max(0, masterScale * this.settings.music * this.musicFadeFactor)
      );
    }
  }

  private getNoiseBuffer(ctx: AudioContext): AudioBuffer {
    if (this.noiseBuffer) return this.noiseBuffer;

    const length = ctx.sampleRate * 6;
    const buf = ctx.createBuffer(2, length, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const data = buf.getChannelData(ch);
      let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
      for (let i = 0; i < length; i++) {
        const white = Math.random() * 2 - 1;
        b0 = 0.99886 * b0 + white * 0.0555179;
        b1 = 0.99332 * b1 + white * 0.0750759;
        b2 = 0.96900 * b2 + white * 0.1538520;
        b3 = 0.86650 * b3 + white * 0.3104856;
        b4 = 0.55000 * b4 + white * 0.5329522;
        b5 = -0.7616 * b5 - white * 0.0168980;
        data[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.06;
        b6 = white * 0.115926;
      }
      // Crossfade last 0.3s into start for seamless loop
      const fadeSamples = Math.floor(ctx.sampleRate * 0.3);
      for (let i = 0; i < fadeSamples; i++) {
        const t = i / fadeSamples;
        const endIdx = length - fadeSamples + i;
        const mixed = data[endIdx] * (1 - t) + data[i] * t;
        data[i] = mixed;
      }
    }
    this.noiseBuffer = buf;
    return buf;
  }

  private startOceanAmbience(ctx: AudioContext) {
    if (this.ambienceRunning || !this.ambienceGain) return;
    this.ambienceRunning = true;

    const buffer = this.getNoiseBuffer(ctx);
    this.ambienceLevelGain = ctx.createGain();
    this.ambienceLevelGain.gain.value = 0.001;
    this.ambienceLevelGain.connect(this.ambienceGain);

    // Layer 1: Rolling surf swells
    const oceanSrc = ctx.createBufferSource();
    oceanSrc.buffer = buffer;
    oceanSrc.loop = true;

    this.oceanFilter = ctx.createBiquadFilter();
    this.oceanFilter.type = "lowpass";
    this.oceanFilter.frequency.value = 340;
    this.oceanFilter.Q.value = 0.7;

    const oceanGain = ctx.createGain();
    oceanGain.gain.value = 0.52;

    const lfoWave = ctx.createOscillator();
    lfoWave.frequency.value = 0.11; // ~9s ocean swell
    const lfoWaveDepth = ctx.createGain();
    lfoWaveDepth.gain.value = 140;
    lfoWave.connect(lfoWaveDepth);
    lfoWaveDepth.connect(this.oceanFilter.frequency);

    const lfoGain = ctx.createOscillator();
    lfoGain.frequency.value = 0.075;
    const lfoGainDepth = ctx.createGain();
    lfoGainDepth.gain.value = 0.14;
    lfoGain.connect(lfoGainDepth);
    lfoGainDepth.connect(oceanGain.gain);

    oceanSrc.connect(this.oceanFilter);
    this.oceanFilter.connect(oceanGain);
    oceanGain.connect(this.ambienceLevelGain);

    // Layer 2: Soft open-sea wind
    const breezeSrc = ctx.createBufferSource();
    breezeSrc.buffer = buffer;
    breezeSrc.loop = true;
    breezeSrc.playbackRate.value = 0.92;

    this.breezeFilter = ctx.createBiquadFilter();
    this.breezeFilter.type = "bandpass";
    this.breezeFilter.frequency.value = 820;
    this.breezeFilter.Q.value = 1.1;

    const breezeGain = ctx.createGain();
    breezeGain.gain.value = 0.18;

    breezeSrc.connect(this.breezeFilter);
    this.breezeFilter.connect(breezeGain);
    breezeGain.connect(this.ambienceLevelGain);

    oceanSrc.start();
    breezeSrc.start();
    lfoWave.start();
    lfoGain.start();

    this.scheduleAmbientDetails();
  }

  private scheduleAmbientDetails() {
    if (typeof window === "undefined" || this.ambientDetailTimer !== null) return;
    const scheduleNext = () => {
      const delayMs = 9500 + Math.random() * 11000;
      this.ambientDetailTimer = window.setTimeout(() => {
        this.ambientDetailTimer = null;
        if (
          this.unlocked &&
          !this.isPlaybackSuspended &&
          !this.settings.muted &&
          (this.currentMode === "main-menu" ||
            this.currentMode === "exploring" ||
            this.currentMode === "departure")
        ) {
          if(this.voyageLayer==="island")this.playDistantSeaBird();
          else if (Math.random() < 0.55) {
            this.playSubtleShipCreak();
          } else {
            this.playDistantSeaBird();
          }
        }
        scheduleNext();
      }, delayMs);
    };
    scheduleNext();
  }

  private playSubtleShipCreak() {
    if (!this.ctx || !this.ambienceGain || this.ctx.state !== "running") return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const filter = this.ctx.createBiquadFilter();
    const g = this.ctx.createGain();

    osc.type = "sawtooth";
    osc.frequency.setValueAtTime(118 + Math.random() * 18, t);
    osc.frequency.exponentialRampToValueAtTime(88, t + 0.42);

    filter.type = "bandpass";
    filter.frequency.value = 260;
    filter.Q.value = 4.5;

    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(0.025, t + 0.09);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.48);

    osc.connect(filter);
    filter.connect(g);
    g.connect(this.ambienceGain);
    osc.start(t);
    osc.stop(t + 0.52);
  }

  private playDistantSeaBird() {
    if (!this.ctx || !this.ambienceGain || this.ctx.state !== "running") return;
    const t = this.ctx.currentTime;
    const notes = [1480, 1320];
    notes.forEach((f, i) => {
      if (!this.ctx || !this.ambienceGain) return;
      const start = t + i * 0.24;
      const osc = this.ctx.createOscillator();
      const filter = this.ctx.createBiquadFilter();
      const g = this.ctx.createGain();

      osc.type = "sine";
      osc.frequency.setValueAtTime(f, start);
      osc.frequency.exponentialRampToValueAtTime(f * 0.84, start + 0.16);

      filter.type = "lowpass";
      filter.frequency.value = 1800;

      g.gain.setValueAtTime(0.0001, start);
      g.gain.linearRampToValueAtTime(0.014, start + 0.03);
      g.gain.exponentialRampToValueAtTime(0.0001, start + 0.18);

      osc.connect(filter);
      filter.connect(g);
      g.connect(this.ambienceGain);
      osc.start(start);
      osc.stop(start + 0.2);
    });
  }

  public setSceneMode(mode: AudioSceneMode, mistLevel = 0) {
    this.ensureInit();
    this.currentMode = mode;
    this.applySceneMix(mistLevel);
  }

  private applySceneMix(mistLevel = 0) {
    if (!this.ctx || !this.ambienceLevelGain || !this.oceanFilter || !this.breezeFilter) {
      return;
    }
    const now = this.ctx.currentTime;

    let targetAmbience = 0.0;
    let targetOceanFreq = 340;
    let targetBreezeFreq = 820;

    switch (this.currentMode) {
      case "silent":
        targetAmbience = 0.0;
        break;
      case "main-menu":
        targetAmbience = 0.55;
        targetOceanFreq = 360;
        targetBreezeFreq = 780;
        break;
      case "departure":
        targetAmbience = 0.78;
        targetOceanFreq = 460;
        targetBreezeFreq = 980;
        break;
      case "mist":
        targetAmbience = 0.48 - mistLevel * 0.18;
        targetOceanFreq = 360 - mistLevel * 180;
        targetBreezeFreq = 720 - mistLevel * 380;
        break;
      case "prologue":
        // Duck ambience quietly underneath the pre-mixed Prologue recording
        targetAmbience = 0.16;
        targetOceanFreq = 200;
        targetBreezeFreq = 340;
        break;
      case "exploring":
        targetAmbience = 0.72;
        targetOceanFreq = 420;
        targetBreezeFreq = 920;
        break;
      case "encounter":
        // Gentle duck when reading encounter dialogue
        targetAmbience = 0.36;
        targetOceanFreq = 280;
        targetBreezeFreq = 580;
        break;
    }

    if(this.currentMode==="exploring" || this.currentMode==="encounter"){
      switch(this.voyageLayer){
        case "storm": targetAmbience=.97; targetOceanFreq=840; targetBreezeFreq=1900; break;
        case "hush": targetAmbience=0; break;
        case "launch": targetAmbience=1.24; targetOceanFreq=1750; targetBreezeFreq=3400; break;
        case "arrival": targetAmbience=.39; targetOceanFreq=125; targetBreezeFreq=1280; break;
        case "island": targetAmbience=.24; targetOceanFreq=95; targetBreezeFreq=1750; break;
        case "return": targetAmbience=.64; targetOceanFreq=270; targetBreezeFreq=2200; break;
      }
    }
    this.ambienceLevelGain.gain.setTargetAtTime(targetAmbience, now, this.voyageLayer==="hush"?.055:.35);
    this.oceanFilter.frequency.setTargetAtTime(targetOceanFreq, now, 0.4);
    this.breezeFilter.frequency.setTargetAtTime(targetBreezeFreq, now, 0.4);

    // Optional external music handling (only runs if verified licensed file added to manifest)
    this.updateMusicPlayback();
  }

  private fadeMusic(target:number, duration:number){
    cancelAnimationFrame(this.fadeFrame);
    const from=this.musicFadeFactor,start=performance.now();
    const fade=(now:number)=>{
      const u=Math.min(1,Math.max(0,(now-start)/duration));
      this.musicFadeFactor=from+(target-from)*u*u*(3-2*u);
      this.syncExternalElementVolumes();
      if(u<1)this.fadeFrame=requestAnimationFrame(fade);
      else if(!target)this.musicAudio?.pause();
    };
    this.fadeFrame=requestAnimationFrame(fade);
  }

  private updateMusicPlayback() {
    const sky=this.voyageLayer==="arrival" || this.voyageLayer==="island";
    const desiredId =
      this.currentMode === "main-menu"
        ? "main-menu-music"
        : sky && this.currentMode!=="silent" ? "skypiea-music"
        : this.voyageLayer==="sea" && (this.currentMode === "exploring" || this.currentMode === "encounter")
          ? "exploration-music"
          : null;

    const entry = desiredId ? AUDIO_MANIFEST[desiredId] : undefined;
    if (!entry || !entry.available || !entry.path) {
      if(this.currentMusicTrackId){
        this.currentMusicTrackId=null;
        this.fadeMusic(0,570);
      }
      return;
    }

    if (!this.unlocked) return;
    if(entry.id==="skypiea-music" && this.skyMusic){
      this.musicAudio?.pause();
      this.musicAudio=this.skyMusic;
      this.skyMusic=null;
      this.musicAudio.loop=true;
    }
    if (!this.musicAudio) {
      this.musicAudio = new Audio();
      this.musicAudio.loop = true;
      this.musicAudio.preload = "none";
    }
    if (this.currentMusicTrackId !== entry.id) {
      this.currentMusicTrackId = entry.id;
      if(this.musicAudio.getAttribute("src")!==entry.path)this.musicAudio.src = entry.path;
    }
    if(sky && !this.musicAudio.paused)return;
    this.fadeMusic(entry.defaultGain*(!sky && this.currentMode==="encounter" ? .4 : 1),sky?120:1450);
    this.syncExternalElementVolumes();
    if (!this.isPlaybackSuspended && this.musicAudio.paused) {
      this.musicAudio.play().catch(() => {});
    }
  }

  // ── Narration (Prologue.mp3) ────────────────────────────────────────────────
  public startPrologueNarration(onEnded?: () => void) {
    this.ensureInit();
    const entry = AUDIO_MANIFEST["prologue-narration"];
    if (!entry?.available || !entry.path || typeof window === "undefined") return;

    if (!this.narrationAudio) {
      this.narrationAudio = new Audio(entry.path);
      this.narrationAudio.preload = "none";
      this.narrationAudio.loop = false;
    }

    if (this.narrationFadeRaf !== null) {
      cancelAnimationFrame(this.narrationFadeRaf);
      this.narrationFadeRaf = null;
    }

    this.narrationAudio.onended = () => {
      this.narrationPlaying = false;
      onEnded?.();
    };

    try {
      this.narrationAudio.currentTime = 0;
    } catch {
      // Ignore if metadata not yet loaded
    }

    this.narrationPlaying = true;
    this.fadeNarrationTo(1.0, 450);

    if (!this.isPlaybackSuspended) {
      this.narrationAudio.play().catch(() => {
        // Autoplay may fail if muted/blocked; visual text remains readable
      });
    }
  }

  public stopPrologueNarration(fadeMs = 420) {
    this.narrationPlaying = false;
    if (!this.narrationAudio) return;

    this.fadeNarrationTo(0, fadeMs, () => {
      if (this.narrationAudio) {
        this.narrationAudio.pause();
        try {
          this.narrationAudio.currentTime = 0;
        } catch {
          // Ignore reset error
        }
      }
    });
  }

  public getPrologueCurrentTime(): number {
    return this.narrationAudio ? this.narrationAudio.currentTime : 0;
  }

  private fadeNarrationTo(target: number, durationMs: number, onDone?: () => void) {
    if (this.narrationFadeRaf !== null) {
      cancelAnimationFrame(this.narrationFadeRaf);
      this.narrationFadeRaf = null;
    }

    const startVal = this.narrationFadeFactor;
    const startTime = performance.now();

    const step = (now: number) => {
      const t = durationMs <= 0 ? 1 : Math.min((now - startTime) / durationMs, 1);
      this.narrationFadeFactor = startVal + (target - startVal) * t;
      this.syncExternalElementVolumes();

      if (t < 1) {
        this.narrationFadeRaf = requestAnimationFrame(step);
      } else {
        this.narrationFadeRaf = null;
        onDone?.();
      }
    };

    this.narrationFadeRaf = requestAnimationFrame(step);
  }

  // ── Procedural Sound Effects ────────────────────────────────────────────────
  public balloonVoice(){
    if(!this.unlocked || this.isPlaybackSuspended || !this.ctx || !this.sfxGain)return;
    return balloonVoice(this.ctx,this.sfxGain,this.getNoiseBuffer(this.ctx));
  }

  public playSfx(id: SfxId) {
    this.ensureInit();
    if (
      this.isPlaybackSuspended ||
      this.settings.muted ||
      this.settings.sfx <= 0.01 ||
      this.settings.master <= 0.01
    ) {
      return;
    }

    if (id === "menu-move") {
      const now = performance.now();
      if (now - this.lastTickMs < 55) return;
      this.lastTickMs = now;
    }

    const ctx = this.ensureAudioContext();
    if (!ctx || !this.sfxGain || ctx.state !== "running") return;

    const t = ctx.currentTime;
    switch (id) {
      case "thunder":
        this.synthFilteredBurst(ctx,t,330,96,.51,.34);
        this.synthFilteredBurst(ctx,t+.08,128,48,2.2,.65);
        this.synthFilteredBurst(ctx,t+.51,178,64,1.52,.22);
        break;
      case "reveal":
        this.synthWarmTone(ctx,t,196,294,.24,.075);
        this.synthWarmTone(ctx,t+.1,392,588,.39,.063);
        this.synthWoodTick(ctx,t+.18,102,.17,.32);
        break;
      case "timber":
        for(let i=0;i<6;i++) this.synthWoodTick(ctx,t+i*.06,154-i*13,.11,.19);
        break;
      case "stream-rise":
        this.synthFilteredBurst(ctx,t,95,360,1.64,.79);
        this.synthFilteredBurst(ctx,t+.12,530,2600,2.4,.38);
        break;
      case "stream-spray":
        this.synthFilteredBurst(ctx,t,1800,420,2.42,.47);
        break;
      case "sky-fall":
        this.synthFilteredBurst(ctx,t,240,2400,1.25,.29);
        break;
      case "sky-fill":
        this.synthFilteredBurst(ctx,t,440,1750,.88,.21);
        break;
      case "sky-catch":
        this.synthWoodTick(ctx,t,122,.16,.24);
        this.synthWoodTick(ctx,t+.07,201,.08,.15);
        break;
      case "sky-splash":
        this.synthWoodTick(ctx,t,72,.23,.34);
        this.synthFilteredBurst(ctx,t,360,85,.65,.66);
        this.synthFilteredBurst(ctx,t+.03,3100,510,1.14,.42);
        break;
      case "menu-move":
        this.synthWoodTick(ctx, t, 420, 0.055, 0.06);
        break;
      case "menu-confirm":
        this.synthWoodTick(ctx, t, 210, 0.09, 0.11);
        this.synthWarmTone(ctx, t + 0.02, 392, 587.33, 0.18, 0.075);
        break;
      case "menu-back":
      case "encounter-dismiss":
        this.synthPaperFold(ctx, t, 0.07);
        this.synthWoodTick(ctx, t + 0.015, 290, 0.05, 0.075);
        break;
      case "compass":
        this.synthBrassClick(ctx, t, 980, 0.05);
        break;
      case "departure":
        this.synthWoodTick(ctx, t, 145, 0.11, 0.14);
        this.synthFilteredBurst(ctx, t + 0.06, 180, 520, 0.85, 0.09);
        break;
      case "sail":
        this.synthFilteredBurst(ctx, t, 240, 680, 0.7, 0.08);
        break;
      case "mist":
        this.synthFilteredBurst(ctx, t, 380, 190, 1.1, 0.06);
        break;
      case "encounter-lost":
        this.synthPaperFold(ctx, t, 0.08);
        this.synthBrassClick(ctx, t + 0.12, 740, 0.045);
        this.synthWoodTick(ctx, t + 0.24, 330, 0.07, 0.08);
        break;
      case "encounter-water7":
        this.synthWoodTick(ctx, t, 190, 0.08, 0.09);
        this.synthWoodTick(ctx, t + 0.16, 175, 0.075, 0.085);
        this.synthBrassClick(ctx, t + 0.34, 620, 0.04);
        break;
      case "encounter-marineford":
        this.synthPaperFold(ctx, t, 0.075);
        this.synthWoodTick(ctx, t + 0.15, 118, 0.14, 0.13);
        break;
      case "encounter-egghead":
        this.synthBrassClick(ctx, t, 1080, 0.04);
        this.synthBrassClick(ctx, t + 0.1, 920, 0.04);
        this.synthWoodTick(ctx, t + 0.22, 260, 0.06, 0.08);
        break;
      case "encounter-loguetown":
        this.synthWarmTone(ctx, t, 540, 620, 0.16, 0.045);
        this.synthBrassClick(ctx, t + 0.24, 460, 0.04);
        break;
      case "encounter-skypiea":
        this.synthFilteredBurst(ctx, t, 220, 640, 0.35, 0.06);
        this.synthFilteredBurst(ctx, t + 0.3, 520, 260, 0.25, 0.07);
        break;
      case "encounter-fishman":
        this.synthBubblePop(ctx, t, 340);
        this.synthBubblePop(ctx, t + 0.14, 460);
        this.synthBubblePop(ctx, t + 0.29, 740);
        break;
      case "encounter-portfolio":
        this.synthPaperFold(ctx, t, 0.08);
        this.synthWarmTone(ctx, t + 0.1, 330, 440, 0.22, 0.055);
        break;
    }
  }

  private synthWoodTick(ctx: AudioContext, t: number, freq: number, gainPeak: number, dur: number) {
    if (!this.sfxGain) return;
    const osc = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const g = ctx.createGain();

    osc.type = "triangle";
    osc.frequency.setValueAtTime(freq, t);
    osc.frequency.exponentialRampToValueAtTime(freq * 0.62, t + dur);

    filter.type = "lowpass";
    filter.frequency.value = freq * 2.4;

    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(gainPeak, t + 0.005);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);

    osc.connect(filter);
    filter.connect(g);
    g.connect(this.sfxGain);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }

  private synthBrassClick(ctx: AudioContext, t: number, freq: number, gainPeak: number) {
    if (!this.sfxGain) return;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(freq, t);
    osc.frequency.exponentialRampToValueAtTime(freq * 0.72, t + 0.032);

    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(gainPeak, t + 0.003);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.038);

    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(t);
    osc.stop(t + 0.045);
  }

  private synthWarmTone(
    ctx: AudioContext,
    t: number,
    f1: number,
    f2: number,
    dur: number,
    gainPeak: number
  ) {
    if (!this.sfxGain) return;
    [f1, f2].forEach((freq, idx) => {
      if (!this.sfxGain) return;
      const start = t + idx * 0.065;
      const osc = ctx.createOscillator();
      const filter = ctx.createBiquadFilter();
      const g = ctx.createGain();

      osc.type = "sine";
      osc.frequency.setValueAtTime(freq, start);
      filter.type = "lowpass";
      filter.frequency.value = 1400;

      g.gain.setValueAtTime(0.0001, start);
      g.gain.linearRampToValueAtTime(gainPeak, start + 0.015);
      g.gain.exponentialRampToValueAtTime(0.0001, start + dur);

      osc.connect(filter);
      filter.connect(g);
      g.connect(this.sfxGain);
      osc.start(start);
      osc.stop(start + dur + 0.03);
    });
  }

  private synthFilteredBurst(
    ctx: AudioContext,
    t: number,
    startFreq: number,
    endFreq: number,
    dur: number,
    gainPeak: number
  ) {
    if (!this.sfxGain) return;
    const src = ctx.createBufferSource();
    src.buffer = this.getNoiseBuffer(ctx);
    const filter = ctx.createBiquadFilter();
    const g = ctx.createGain();

    filter.type = "bandpass";
    filter.Q.value = 1.4;
    filter.frequency.setValueAtTime(startFreq, t);
    filter.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), t + dur);

    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(gainPeak, t + dur * 0.28);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);

    src.connect(filter);
    filter.connect(g);
    g.connect(this.sfxGain);
    src.start(t);
    src.stop(t + dur + 0.04);
  }

  private synthPaperFold(ctx: AudioContext, t: number, gainPeak: number) {
    this.synthFilteredBurst(ctx, t, 1400, 2400, 0.14, gainPeak);
  }

  private synthBubblePop(ctx: AudioContext, t: number, baseFreq: number) {
    if (!this.sfxGain) return;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(baseFreq, t);
    osc.frequency.exponentialRampToValueAtTime(baseFreq * 2.1, t + 0.065);

    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(0.065, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.075);

    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(t);
    osc.stop(t + 0.085);
  }

  // ── Channel Settings API ───────────────────────────────────────────────────
  public getSettings(): AudioChannelSettings {
    this.ensureInit();
    return { ...this.settings };
  }

  public setChannelLevel(channel: "master" | AudioChannelId, val: number) {
    this.ensureInit();
    const clamped = Math.min(Math.max(val, 0), 1);
    this.settings = { ...this.settings, [channel]: clamped };
    saveAudioSettings(this.settings);
    this.applyGainSettings();
    this.notify();
  }

  public setMuted(muted: boolean) {
    this.ensureInit();
    this.settings = { ...this.settings, muted };
    saveAudioSettings(this.settings);
    this.applyGainSettings();
    this.notify();
  }

  public subscribe(listener: () => void) {
    this.ensureInit();
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private notify() {
    this.listeners.forEach((l) => l());
  }
}

export const audioManager = new GameAudioManager();
