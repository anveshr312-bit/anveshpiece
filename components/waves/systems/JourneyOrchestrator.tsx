import { useEffect, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { useProgress } from "@react-three/drei";
import { journeyManager, JourneyPhase } from "./JourneyManager";
import * as THREE from "three";

export function JourneyOrchestrator({ progressRef }: { progressRef: React.MutableRefObject<number> }) {
  const { progress } = useProgress();
  const timeInPhase = useRef(0);

  // Sync loaded state
  useEffect(() => {
    if (progress === 100) {
      journeyManager.setAssetsLoaded(true);
    }
  }, [progress]);

  useFrame((_, delta) => {
    // Clamp delta to prevent massive jumps when shaders compile / page lags
    delta = Math.min(delta, 0.1);
    
    switch (journeyManager.phase) {
      case JourneyPhase.LOADING_DESCENT: {
        // Prerequisite: Hold camera & timer at 0 until Earth texture is fully ready
        if (!journeyManager.earthReady) {
          progressRef.current = 0;
          timeInPhase.current = 0;
          break;
        }

        timeInPhase.current += delta;

        // Brief hold (0.4s) while the loading cover dissolves so the user sees the Earth in space before moving
        const HOLD_DURATION = 0.4;
        if (timeInPhase.current < HOLD_DURATION) {
          progressRef.current = 0;
          break;
        }

        // 0.0 -> 0.35 over 3.5 seconds
        const duration = 3.5;
        let t = Math.min((timeInPhase.current - HOLD_DURATION) / duration, 1.0);
        // ease-in-out curve
        const eased = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
        progressRef.current = eased * 0.35;

        if (t >= 1.0) {
          if (journeyManager.assetsLoaded) {
            journeyManager.setPhase(JourneyPhase.BREAKTHROUGH);
          } else {
            journeyManager.setPhase(JourneyPhase.HOLDING_PATTERN);
          }
          timeInPhase.current = 0;
        }
        break;
      }
      
      case JourneyPhase.HOLDING_PATTERN: {
        timeInPhase.current += delta;
        // Hold at 0.35 (thick clouds). The Clouds naturally drift due to useFrame in CloudSystem.
        if (journeyManager.assetsLoaded) {
          journeyManager.setPhase(JourneyPhase.BREAKTHROUGH);
          timeInPhase.current = 0;
        }
        break;
      }
      
      case JourneyPhase.BREAKTHROUGH: {
        timeInPhase.current += delta;
        // 0.35 -> 1.0 over 2 seconds
        const duration = 2.0;
        let t = Math.min(timeInPhase.current / duration, 1.0);
        // smooth push through clouds
        progressRef.current = 0.35 + t * 0.65;

        if (t >= 1.0) {
          journeyManager.setPhase(JourneyPhase.ASSEMBLY);
          timeInPhase.current = 0;
        }
        break;
      }
      
      case JourneyPhase.ASSEMBLY: {
        timeInPhase.current += delta;
        // Hold at 1.0 for 2 seconds while Sunny and Logo animate in
        progressRef.current = 1.0;
        if (timeInPhase.current > 2.0) {
          journeyManager.setPhase(JourneyPhase.HERO_UI);
          timeInPhase.current = 0;
        }
        break;
      }
      
      case JourneyPhase.HERO_UI:
      case JourneyPhase.FREE_ROAM: {
        progressRef.current = 1.0;
        break;
      }
    }
  });

  return null;
}
