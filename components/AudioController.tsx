"use client";

import React, { useRef, useState, useEffect } from "react";
import { Volume2, VolumeX } from "lucide-react";

interface AudioControllerProps {
  prologueDone?: boolean;
}

export default function AudioController({ prologueDone }: AudioControllerProps) {
  const audioRef = useRef<HTMLAudioElement>(null);
  const [active, setActive] = useState(false);
  const [hasInteracted, setHasInteracted] = useState(false);

  // Auto-play main theme when prologue is done
  useEffect(() => {
    if (prologueDone && audioRef.current && !active && !hasInteracted) {
        // We only auto-play if the user hasn't manually toggled it yet
        const audio = audioRef.current;
        audio.muted = false;
        audio.volume = 0; // Start at 0 for fade in
        
        const playPromise = audio.play();
        if (playPromise !== undefined) {
            playPromise.then(() => {
                setActive(true);
                setHasInteracted(true);
                // Fade in
                let vol = 0;
                const interval = setInterval(() => {
                    if (vol < 0.15) {
                        vol += 0.01;
                        if (audio) audio.volume = vol;
                    } else {
                        clearInterval(interval);
                    }
                }, 100);
            }).catch(error => {
                console.log("Main audio autoplay blocked by browser policy", error);
            });
        }
    }
  }, [prologueDone, active, hasInteracted]);

  const toggle = () => {
    const audio = audioRef.current;
    if (!audio) return;

    setHasInteracted(true); // User took control

    if (active) {
      // Pause
      audio.pause();
      setActive(false);
    } else {
      // Play
      audio.muted = false;
      audio.volume = 0.15;
      audio.play().catch(() => {
        audio.play();
      });
      setActive(true);
    }
  };

  return (
    <>
      <audio
        ref={audioRef}
        src="/One Piece OST.mp3"
        loop
        muted
        preload="auto"
      />

      <button
        id="audio-toggle-btn"
        className={`audio-btn ${active ? "active" : ""}`}
        onClick={toggle}
        aria-label={active ? "Pause audio" : "Play audio"}
        title={active ? "Pause" : "Play One Piece Theme"}
      >
        {active ? <Volume2 size={18} /> : <VolumeX size={18} />}
      </button>
    </>
  );
}
