// Owns: the preview demo-walk camera pose (where the camera stands and which way it faces while the demo walker moves along the route; turn-rate smoothing; the camera-parent "rig" pose that puts the camera there).  Talks to: PlanFrame (plan -> world).  Must not: touch Lens types or globals, move anything itself, or run on Specs (it is a preview stand-in for really walking).
import { PlanFrame, PlanXY } from "./PlanFrame";

/** The camera turns toward the path at most this fast (degrees per second). */
export const TURN_DEG_PER_S = 90;
/** Path ahead shorter than this gives no heading (keep the last one). */
export const MIN_HEADING_M = 0.2;

export interface CamPose {
  /** World cm. */
  x: number;
  z: number;
  /** Rotation about world +y in degrees; 0 faces world -z. */
  yawDeg: number;
}

/** Wraps an angle into (-180, 180]. */
function wrap(deg: number): number {
  let d = deg % 360;
  if (d > 180) d -= 360;
  if (d <= -180) d += 360;
  return d;
}

/** Camera yaw (degrees about +y, 0 = world -z) that faces plan heading `h` in a frame turned by `frameYawDeg`. */
export function worldYawOf(h: PlanXY, frameYawDeg: number): number {
  return wrap((Math.atan2(-h.x, h.y) * 180) / Math.PI + frameYawDeg);
}

/** One step from `cur` toward `want`, the short way round, at most `maxStep` degrees. */
export function turnToward(cur: number, want: number, maxStep: number): number {
  const d = wrap(want - cur);
  if (Math.abs(d) <= maxStep) return wrap(want);
  return wrap(cur + Math.sign(d) * maxStep);
}

/** Unit direction from the first to the last point, or null if they are closer than `minM`. */
export function headingAlong(points: readonly PlanXY[], minM = MIN_HEADING_M): PlanXY | null {
  if (points.length < 2) return null;
  const a = points[0];
  const b = points[points.length - 1];
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len = Math.hypot(dx, dy);
  if (len < minM) return null;
  return { x: dx / len, y: dy / len };
}

/**
 * Pose of the camera's parent so the camera (offset `cam` inside it, from device tracking)
 * stands at `target` facing `wantYawDeg`.
 */
export function rigPose(target: { x: number; z: number }, wantYawDeg: number, cam: CamPose): CamPose {
  const yawDeg = wrap(wantYawDeg - cam.yawDeg);
  const a = (yawDeg * Math.PI) / 180;
  const ox = cam.x * Math.cos(a) + cam.z * Math.sin(a);
  const oz = -cam.x * Math.sin(a) + cam.z * Math.cos(a);
  return { x: target.x - ox, z: target.z - oz, yawDeg };
}

/** Follows the demo walker: stands on its point and turns smoothly to the path ahead. */
export class WalkCam {
  private yaw: number | null = null;
  private heading: PlanXY = { x: 0, y: 1 };

  /** The next update snaps to the walker instead of turning. */
  reset(): void {
    this.yaw = null;
  }

  /** The next update turns from `yawDeg` (where the camera faces now) instead of snapping. */
  startFrom(yawDeg: number): void {
    this.yaw = Number.isFinite(yawDeg) ? wrap(yawDeg) : null;
  }

  /** `at` = walker's plan point; `ahead` = the route ahead of it (RouteCursor.sliceAhead). Returns the camera's world pose. */
  update(frame: PlanFrame, at: PlanXY, ahead: readonly PlanXY[], dt: number): CamPose {
    const h = headingAlong(ahead);
    if (h !== null) this.heading = h;
    const w0 = frame.toWorld(at);
    const w1 = frame.toWorld({ x: at.x + this.heading.x, y: at.y + this.heading.y });
    const want = wrap((Math.atan2(-(w1.x - w0.x), -(w1.z - w0.z)) * 180) / Math.PI);
    if (this.yaw === null) this.yaw = want;
    else if (Number.isFinite(dt) && dt > 0) this.yaw = turnToward(this.yaw, want, TURN_DEG_PER_S * dt);
    return { x: w0.x, z: w0.z, yawDeg: this.yaw };
  }
}
