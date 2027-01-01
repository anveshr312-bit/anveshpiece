import { MathUtils } from "three";

export const ASCENT_SECONDS = 7.6;
export const FIRE = .645;
// A ballistic kick, sustained lift and a coast through the last cloud deck.
export function liftAt(seconds: number) {
  const t = Math.max(0, seconds - FIRE);
  const coast = Math.max(0, t - 5.15);
  return 44*t - 20*coast*coast;
}

// Keep the original vortex shader's clock, compressing only the wind-up.
export function streamPhase(u:number) {
  const t = u*ASCENT_SECONDS;
  return t<FIRE ? .31*t/FIRE : .31+.69*(t-FIRE)/(ASCENT_SECONDS-FIRE);
}

export function buck(t:number) {
  const load = MathUtils.smoothstep(t,3,3.6)*(1-MathUtils.smoothstep(t,5.6,6.2));
  return load*(Math.sin(t*6.5)+.34*Math.sin(t*13));
}
