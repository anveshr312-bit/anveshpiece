// Seconds relative to the moment the Merry breaks through the cloud deck.
export const CLOUD_EXIT = 2.35;
export const DROP_SECONDS = 13.35;
export const TOUCHDOWN = 4.15;
// Allow the hull to take the load before the three pairs untuck in turn.
export const UNWRAP = TOUCHDOWN + .38;
export const CLEAR = UNWRAP + .88;
export const HIT_TIME = CLEAR + 2.48;
export const HANDOFF = HIT_TIME + .04;
export const returnOffset = (sec:number) => {
  const u=Math.max(0,Math.min(1,(sec-CLEAR)/(DROP_SECONDS-CLOUD_EXIT-CLEAR)));
  return -7*(1-u*u*(3-2*u));
};
export const returnTime = (progress:number) => progress * DROP_SECONDS - CLOUD_EXIT;
