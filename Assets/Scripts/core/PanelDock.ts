// Owns: where the trip panel sits each frame: on the right of the view while the menu is open (0.7 size, so the way ahead stays clear) (upright, lazy: re-centres only when you turn or walk away); when it is closed, hidden on Specs, and in the preview a small stand-in strip docked low and to the right (following the camera, tilt included) so the way ahead stays clear; eases between front and dock, snaps in front when it reappears.  Talks to: WalkCam (quaternion and easing helpers).  Must not: touch Lens types or globals, read the trip, or decide when the menu is open.
import { Q, V3, easeToward, qAxisAngle, qMul, qRotate, yawOfRotation } from "./WalkCam";

const UP: V3 = { x: 0, y: 1, z: 0 };

/** Panel while the menu is open: right of centre in camera-yaw space (cm, -z ahead), turned toward you (deg). */
export const FRONT_OFFSET: V3 = { x: 12, y: -2, z: -72 };
/** The open menu at this size, so it fits right of centre and the way ahead stays clear (Alex: the menu covered the view). */
export const FRONT_SCALE = 0.7;
const FRONT_TURN_DEG = -15;
/** Preview strip while the menu is closed: camera space (cm), turn (deg) and scale; its right edge stays inside the Specs view (about 0.3 of the view axis). */
export const SIDE_OFFSET: V3 = { x: 10, y: -11, z: -66 };
const SIDE_TURN_DEG = -18;
const SIDE_SCALE = 0.36;
/** Front panel re-centres when you turn more than this (deg) or walk more than this (cm) from where it was placed. */
const DEAD_ZONE_DEG = 25;
const MOVE_CM = 100;
/** Easing rate (per second): gentle in front; docked, only the turn is eased (the position walks with you). */
const RATE = 8;
const SIDE_RATE = 20;

export type DockMode = "front" | "dock" | "hidden";
export interface DockInput {
  /** The trip menu is up (MenuState). */
  menuOpen: boolean;
  /** Lens Studio preview (it keeps a stand-in strip for voice and the demo controls). */
  preview: boolean;
  camPos: V3;
  camRot: Q;
  dt: number;
}
export interface DockPose {
  visible: boolean;
  pos: V3;
  rot: Q;
  scale: number;
}

const wrap = (d: number) => ((((d + 180) % 360) + 360) % 360) - 180;

/** Eases rotation `a` toward `b` (normalised lerp along the short way). */
function easeQ(a: Q, b: Q, rate: number, dt: number): Q {
  const s = a.w * b.w + a.x * b.x + a.y * b.y + a.z * b.z < 0 ? -1 : 1;
  const q = {
    w: easeToward(a.w, b.w * s, rate, dt),
    x: easeToward(a.x, b.x * s, rate, dt),
    y: easeToward(a.y, b.y * s, rate, dt),
    z: easeToward(a.z, b.z * s, rate, dt),
  };
  const n = Math.hypot(q.w, q.x, q.y, q.z);
  return { w: q.w / n, x: q.x / n, y: q.y / n, z: q.z / n };
}

export class PanelDock {
  /** Null while hidden or before the first frame: the next visible frame snaps. */
  private pos: V3 | null = null;
  private rot: Q = { w: 1, x: 0, y: 0, z: 0 };
  private scale = 1;
  /** Where the front panel was last centred: camera point and heading. */
  private anchor: V3 = { x: 0, y: 0, z: 0 };
  private anchorYaw = 0;
  private _mode: DockMode = "front";

  get mode(): DockMode {
    return this._mode;
  }

  update(i: DockInput): DockPose {
    if (!i.menuOpen && !i.preview) {
      this._mode = "hidden";
      this.pos = null;
      return { visible: false, pos: { ...i.camPos }, rot: { ...this.rot }, scale: this.scale };
    }
    const first = this.pos === null;
    let target: V3;
    let targetRot: Q;
    const docked = !i.menuOpen;
    if (docked) {
      this._mode = "dock";
      const o = qRotate(i.camRot, SIDE_OFFSET);
      target = { x: i.camPos.x + o.x, y: i.camPos.y + o.y, z: i.camPos.z + o.z };
      targetRot = qMul(i.camRot, qAxisAngle(UP, SIDE_TURN_DEG));
    } else {
      const wasDocked = this._mode === "dock";
      this._mode = "front";
      const camYaw = yawOfRotation(i.camRot);
      const moved = Math.hypot(i.camPos.x - this.anchor.x, i.camPos.z - this.anchor.z);
      if (first || wasDocked || Math.abs(wrap(camYaw - this.anchorYaw)) > DEAD_ZONE_DEG || moved > MOVE_CM) {
        this.anchor = { ...i.camPos };
        this.anchorYaw = camYaw;
      }
      const o = qRotate(qAxisAngle(UP, this.anchorYaw), FRONT_OFFSET);
      target = { x: this.anchor.x + o.x, y: this.anchor.y + o.y, z: this.anchor.z + o.z };
      targetRot = qAxisAngle(UP, this.anchorYaw + FRONT_TURN_DEG);
    }
    const targetScale = docked ? SIDE_SCALE : FRONT_SCALE;

    if (first) {
      this.pos = target;
      this.rot = targetRot;
      this.scale = targetScale;
    } else {
      const p = this.pos!;
      const r = docked ? SIDE_RATE : RATE;
      this.pos = { x: easeToward(p.x, target.x, r, i.dt), y: easeToward(p.y, target.y, r, i.dt), z: easeToward(p.z, target.z, r, i.dt) };
      this.rot = easeQ(this.rot, targetRot, r, i.dt);
      this.scale = easeToward(this.scale, targetScale, r, i.dt);
      if (docked) {
        // Head-locked in position: an eased position trails a walking camera, so the strip came closer, lower and bigger.
        const o = qRotate(qMul(this.rot, qAxisAngle(UP, -SIDE_TURN_DEG)), SIDE_OFFSET);
        this.pos = { x: i.camPos.x + o.x, y: i.camPos.y + o.y, z: i.camPos.z + o.z };
      }
    }
    return { visible: true, pos: { ...this.pos! }, rot: { ...this.rot }, scale: this.scale };
  }
}
