"use client";

import { useEffect, useRef } from "react";

export function useInputSystem(isFreeRoam: boolean) {
  const keys = useRef({ w: false, a: false, s: false, d: false, space: false, shift: false });
  // Final aerial pitch (AERIAL_PITCH = 0.1) from previous UnifiedWorld logic
  const rot = useRef({ yaw: 0, pitch: 0.1 });
  // Final aerial height (FINAL_AERIAL_HEIGHT = 10.0)
  const pos = useRef({ x: 0, y: 0, h: 10.0 });

  useEffect(() => {
    if (!isFreeRoam) return;
    
    const kd = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() === "w") keys.current.w = true;
      if (e.key.toLowerCase() === "s") keys.current.s = true;
      if (e.key.toLowerCase() === "a") keys.current.a = true;
      if (e.key.toLowerCase() === "d") keys.current.d = true;
      if (e.key === " ") keys.current.space = true;
      if (e.key === "Shift") keys.current.shift = true;
    };
    
    const ku = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() === "w") keys.current.w = false;
      if (e.key.toLowerCase() === "s") keys.current.s = false;
      if (e.key.toLowerCase() === "a") keys.current.a = false;
      if (e.key.toLowerCase() === "d") keys.current.d = false;
      if (e.key === " ") keys.current.space = false;
      if (e.key === "Shift") keys.current.shift = false;
    };
    
    let dragging = false;
    const md = () => { dragging = true; };
    const mu = () => { dragging = false; };
    
    const mm = (e: MouseEvent) => {
      if (dragging) {
        rot.current.yaw -= e.movementX * 0.005;
        rot.current.pitch = Math.max(-Math.PI / 2, Math.min(Math.PI / 2, rot.current.pitch - e.movementY * 0.005));
      }
    };
    
    window.addEventListener("keydown", kd);
    window.addEventListener("keyup", ku);
    window.addEventListener("mousedown", md);
    window.addEventListener("mouseup", mu);
    window.addEventListener("mousemove", mm);
    
    return () => {
      window.removeEventListener("keydown", kd);
      window.removeEventListener("keyup", ku);
      window.removeEventListener("mousedown", md);
      window.removeEventListener("mouseup", mu);
      window.removeEventListener("mousemove", mm);
    };
  }, [isFreeRoam]);

  return { keys, rot, pos };
}
