// Owns: the preview demo-walk camera pose (where the camera stands and which way it faces while the demo walker moves along the route; turn-rate smoothing; tilt easing; the camera-parent "rig" pose that puts a tracked camera there; where followers such as the panel sit while walking; the small quaternion maths for that).  Talks to: PlanFrame (plan -> world).  Must not: touch Lens types or globals, move anything itself, or run on Specs (it is a preview stand-in for really walking).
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

export interface V3 {
  x: number;
  y: number;
  z: number;
}
/** Unit quaternion (w, x, y, z). */
export interface Q {
  w: number;
  x: number;
  y: number;
  z: number;
}

const D2R = Math.PI / 180;
const UP: V3 = { x: 0, y: 1, z: 0 };
const RIGHT: V3 = { x: 1, y: 0, z: 0 };

/** Rotation of `deg` degrees about a unit `axis` (right-handed). */
export function qAxisAngle(axis: V3, deg: number): Q {
  const h = (deg * D2R) / 2;
  const s = Math.sin(h);
  return { w: Math.cos(h), x: axis.x * s, y: axis.y * s, z: axis.z * s };
}

/** a * b: rotate by b, then by a. */
export function qMul(a: Q, b: Q): Q {
  return {
    w: a.w * b.w - a.x * b.x - a.y * b.y - a.z * b.z,
    x: a.w * b.x + a.x * b.w + a.y * b.z - a.z * b.y,
    y: a.w * b.y - a.x * b.z + a.y * b.w + a.z * b.x,
    z: a.w * b.z + a.x * b.y - a.y * b.x + a.z * b.w,
  };
}

export function qInverse(q: Q): Q {
  const n = q.w * q.w + q.x * q.x + q.y * q.y + q.z * q.z;
  return { w: q.w / n, x: -q.x / n, y: -q.y / n, z: -q.z / n };
}

export function qRotate(q: Q, v: V3): V3 {
  // t = 2 (q.xyz x v); v' = v + w t + q.xyz x t
  const tx = 2 * (q.y * v.z - q.z * v.y);
  const ty = 2 * (q.z * v.x - q.x * v.z);
  const tz = 2 * (q.x * v.y - q.y * v.x);
  return {
    x: v.x + q.w * tx + (q.y * tz - q.z * ty),
    y: v.y + q.w * ty + (q.z * tx - q.x * tz),
    z: v.z + q.w * tz + (q.x * ty - q.y * tx),
  };
}

/** Heading (degrees about +y, 0 = world -z) of a rotation's -z forward; tilt ignored. */
export function yawOfRotation(q: Q): number {
  const f = qRotate(q, { x: 0, y: 0, z: -1 });
  return wrap(Math.atan2(-f.x, -f.z) / D2R);
}

/** Eases `cur` toward `target`: a fraction rate*dt of the way (at most all of it). */
export function easeToward(cur: number, target: number, rate: number, dt: number): number {
  if (!Number.isFinite(dt) || dt < 0) return cur;
  return cur + (target - cur) * Math.min(1, rate * dt);
}

/**
 * Pose of the camera's parent ("rig") so the tracked camera inside it (local pose `cam`)
 * stands at `target` at height `eyeY`, facing `wantYawDeg` and looking `tiltDeg` down (negative).
 * The tilt is about the camera's own right axis, so it is never a roll.
 */
export function cameraRig(
  target: { x: number; z: number },
  eyeY: number,
  wantYawDeg: number,
  tiltDeg: number,
  cam: { pos: V3; rot: Q },
): { pos: V3; rot: Q; camRot: Q } {
  const camRot = qMul(qAxisAngle(UP, wantYawDeg), qAxisAngle(RIGHT, tiltDeg));
  const rot = qMul(camRot, qInverse(cam.rot));
  const off = qRotate(rot, cam.pos);
  return { pos: { x: target.x - off.x, y: eyeY - off.y, z: target.z - off.z }, rot, camRot };
}

/** The rig pose maths assume the camera's parent is unrotated and unscaled (as authored at the scene root). */
export function rigUsable(rot: Q, scale: V3, eps = 1e-4): boolean {
  if (Math.abs(Math.abs(rot.w) - 1) > eps) return false;
  return Math.abs(scale.x - 1) <= eps && Math.abs(scale.y - 1) <= eps && Math.abs(scale.z - 1) <= eps;
}

/** `p` moved to fraction `k` of its distance from `camAt` (followers start closer to the camera for the video). */
export function pulledHome(camAt: V3, p: V3, k: number): V3 {
  return { x: camAt.x + (p.x - camAt.x) * k, y: camAt.y + (p.y - camAt.y) * k, z: camAt.z + (p.z - camAt.z) * k };
}

/** Where a follower (the panel) sits while walking: `offset` in camera space, turned `turnDeg` about the camera's up. */
export function followerPose(camPos: V3, camRot: Q, offset: V3, turnDeg: number): { pos: V3; rot: Q } {
  const o = qRotate(camRot, offset);
  return { pos: { x: camPos.x + o.x, y: camPos.y + o.y, z: camPos.z + o.z }, rot: qMul(camRot, qAxisAngle(UP, turnDeg)) };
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
