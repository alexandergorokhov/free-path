// Owns: plan-space view angles (is the next turn in view, which way to look).  Talks to: nothing.  Must not: touch Lens or hold state.

/** Half the comfortable view: turns further out get the off-view arrow. */
export const VIEW_HALF_FOV_DEG = 25;

export interface Vec2 {
  x: number;
  y: number;
}

/** Angle from `forward` to `to` in degrees, + is left (plan x right, y forward). */
export function signedAngleDeg(forward: Vec2, to: Vec2): number {
  const cross = forward.x * to.y - forward.y * to.x;
  const dot = forward.x * to.x + forward.y * to.y;
  return (Math.atan2(cross, dot) * 180) / Math.PI;
}

/** null while `to` (relative to you) is within the half fov (or you stand on it), else the side to look. */
export function offViewSide(forward: Vec2, to: Vec2, halfFovDeg: number = VIEW_HALF_FOV_DEG): "left" | "right" | null {
  const a = signedAngleDeg(forward, to);
  if (Math.abs(a) <= halfFovDeg) return null;
  return a > 0 ? "left" : "right";
}
