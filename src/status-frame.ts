/** Perimeter indices, clockwise from the middle of the top edge (12 o'clock). */
export function frameIndex(x:number,y:number):number {
  if(y===0)return x>=36?x-36:136+x;
  if(y===15)return 121-x;
  if(x===71)return 35+y;
  return 136-y;
}
export const PERIMETER = 172;
export const FRAME_STEPS = 32;

export function clearedPixels(stepsRemaining:number):number {
  // A one-pixel notch at 12 o'clock distinguishes a new timer from indefinite.
  return Math.max(1, PERIMETER - Math.ceil((PERIMETER-1)*stepsRemaining/FRAME_STEPS));
}
