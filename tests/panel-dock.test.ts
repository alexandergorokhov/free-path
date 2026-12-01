// Owns: tests for PanelDock (where the trip panel sits: in front while you choose, docked low and to the side while a route is on).  Talks to: PanelDock, WalkCam (quaternion helpers).  Must not: touch Lens.
import { describe, expect, it } from "vitest";
import { DockInput, PanelDock } from "../Assets/Scripts/core/PanelDock";
import { Q, V3, qAxisAngle, qMul, qRotate, yawOfRotation } from "../Assets/Scripts/core/WalkCam";

const UP: V3 = { x: 0, y: 1, z: 0 };
const yawQ = (deg: number): Q => qAxisAngle(UP, deg);
const pitched = (yawDeg: number, pitchDeg: number): Q => qMul(yawQ(yawDeg), qAxisAngle({ x: 1, y: 0, z: 0 }, pitchDeg));
const at = (x: number, y: number, z: number): V3 => ({ x, y, z });
const input = (over: Partial<DockInput> = {}): DockInput => ({ routeOn: false, camPos: at(0, 160, 0), camRot: yawQ(0), dt: 1 / 30, ...over });
const near = (a: number, b: number, eps = 1e-6) => expect(Math.abs(a - b)).toBeLessThan(eps);
const nearV = (a: V3, b: V3, eps = 1e-6) => {
  near(a.x, b.x, eps);
  near(a.y, b.y, eps);
  near(a.z, b.z, eps);
};
/** Run `secs` of frames with the same input. */
const settle = (d: PanelDock, i: DockInput, secs = 3) => {
  let p = d.update(i);
  for (let t = 0; t < secs; t += i.dt) p = d.update(i);
  return p;
};
/** Panel position in the camera's yaw-only frame (x right, y up, -z ahead). */
const inYawFrame = (p: V3, cam: V3, yawDeg: number): V3 => qRotate(yawQ(-yawDeg), { x: p.x - cam.x, y: p.y - cam.y, z: p.z - cam.z });

const FRONT = at(8, -3, -56);
const SIDE = at(12, -8, -66);

describe("PanelDock: choosing (no route)", () => {
  it("first frame snaps in front of you, slightly right, upright, full size", () => {
    const d = new PanelDock();
    const p = d.update(input());
    nearV(p.pos, at(8, 157, -56));
    expect(p.scale).toBe(1);
    expect(d.mode).toBe("front");
    // Turned a little toward you (it sits to the right).
    near(yawOfRotation(p.rot), -8, 1e-4);
  });

  it("uses your heading only: looking down does not drop the panel to the floor", () => {
    const d = new PanelDock();
    const p = d.update(input({ camRot: pitched(0, -40) }));
    nearV(p.pos, at(8, 157, -56));
  });

  it("stays put while you look around a little (lazy follow)", () => {
    const d = new PanelDock();
    const first = d.update(input());
    const p = settle(d, input({ camRot: yawQ(20) }));
    nearV(p.pos, first.pos);
  });

  it("comes back in front when you turn away (more than 25°)", () => {
    const d = new PanelDock();
    d.update(input());
    const p = settle(d, input({ camRot: yawQ(90) }));
    nearV(inYawFrame(p.pos, at(0, 160, 0), 90), FRONT, 0.05);
    near(yawOfRotation(p.rot), 90 - 8, 0.05);
  });

  it("comes back in front when you walk more than 1 m away", () => {
    const d = new PanelDock();
    d.update(input());
    const cam = at(0, 160, -150);
    const p = settle(d, input({ camPos: cam }));
    nearV(inYawFrame(p.pos, cam, 0), FRONT, 0.05);
  });

  it("does not re-centre for small steps (under 1 m)", () => {
    const d = new PanelDock();
    const first = d.update(input());
    const p = settle(d, input({ camPos: at(0, 160, -80) }));
    nearV(p.pos, first.pos);
  });

  it("moves smoothly: one frame after re-centring it is part way there", () => {
    const d = new PanelDock();
    const a = d.update(input());
    const b = d.update(input({ camRot: yawQ(90) }));
    const target = qRotate(yawQ(90), FRONT);
    const goal = at(target.x, 160 + target.y, target.z);
    const moved = Math.hypot(b.pos.x - a.pos.x, b.pos.z - a.pos.z);
    expect(moved).toBeGreaterThan(1);
    expect(moved).toBeLessThan(Math.hypot(goal.x - a.pos.x, goal.z - a.pos.z) - 1);
  });
});

describe("PanelDock: walking (route on)", () => {
  it("docks low and to the right at half size, out of the path ahead", () => {
    const d = new PanelDock();
    d.update(input());
    const p = settle(d, input({ routeOn: true }));
    expect(d.mode).toBe("side");
    nearV(p.pos, at(160 * 0 + SIDE.x, 160 + SIDE.y, SIDE.z), 0.05);
    near(p.scale, 0.5, 1e-3);
    near(yawOfRotation(p.rot), -18, 0.05);
  });

  it("follows the camera tightly, tilt included, so it stays in view when you look down at the route", () => {
    const d = new PanelDock();
    d.update(input({ routeOn: true }));
    const rot = pitched(30, -22);
    const cam = at(200, 160, -300);
    const p = settle(d, input({ routeOn: true, camPos: cam, camRot: rot }));
    const o = qRotate(rot, SIDE);
    nearV(p.pos, at(cam.x + o.x, cam.y + o.y, cam.z + o.z), 0.05);
  });

  it("goes back in front when the route ends (arrived or stopped)", () => {
    const d = new PanelDock();
    d.update(input());
    settle(d, input({ routeOn: true }));
    const p = settle(d, input({ routeOn: false }));
    expect(d.mode).toBe("front");
    nearV(p.pos, at(8, 157, -56), 0.05);
    near(p.scale, 1, 1e-3);
  });

  it("grows and shrinks smoothly, not in one jump", () => {
    const d = new PanelDock();
    d.update(input());
    const p = d.update(input({ routeOn: true }));
    expect(p.scale).toBeLessThan(1);
    expect(p.scale).toBeGreaterThan(0.5);
  });

  it("a big frame gap lands exactly on target (no overshoot)", () => {
    const d = new PanelDock();
    d.update(input());
    const p = d.update(input({ routeOn: true, dt: 5 }));
    near(p.scale, 0.5, 1e-6);
    nearV(p.pos, at(SIDE.x, 160 + SIDE.y, SIDE.z), 1e-6);
  });
});
