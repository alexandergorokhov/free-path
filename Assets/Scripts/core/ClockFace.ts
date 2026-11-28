// Owns: turning a signed angle to the path into a clock-face hour (12 ahead, 3 right, 9 left).  Talks to: nothing.  Must not: hold state or touch Lens.

/** One hour on the clock face. */
export const DEG_PER_HOUR = 30;

/**
 * Hour 1..12 for a signed angle in degrees, + is left (like ViewMath.signedAngleDeg).
 * Exact half hours round away from 12 o'clock, the same on both sides.
 */
export function clockHour(signedDeg: number): number {
  const a = (((signedDeg % 360) + 540) % 360) - 180;
  const steps = Math.floor(Math.abs(a) / DEG_PER_HOUR + 0.5);
  if (steps === 0) return 12;
  return a < 0 ? steps : 12 - steps;
}
