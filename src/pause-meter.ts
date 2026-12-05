export type PauseMeter = {end: number; duration: number};
export const DOT_COUNT = 12;

// Pi-hole reports remaining time, not the original duration. Use the confirmed
// command duration when known, otherwise the first observed remaining time.
export function syncPause(previous: PauseMeter | undefined, seconds: number | null, now: number, confirmedDuration?: number): PauseMeter | undefined {
  if (seconds === null) return undefined;
  const end = now + seconds * 1000;
  // A normal poll should not make a nearly expired dot reappear.
  if (confirmedDuration === undefined && previous && Math.abs(end - previous.end) <= 2500) return previous;
  return {end, duration: Math.max(1000, (confirmedDuration ?? seconds) * 1000)};
}

export function remainingDots(meter: PauseMeter | undefined, now: number): number {
  return meter ? Math.max(0, Math.min(DOT_COUNT, Math.ceil(DOT_COUNT * (meter.end - now) / meter.duration))) : 0;
}
