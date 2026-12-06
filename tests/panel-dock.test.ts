// Owns: tests for PanelDock (where the trip panel sits: in front while the menu is open; when it is closed, hidden on Specs and a small preview stand-in strip docked low and to the side in the preview).  Talks to: PanelDock, WalkCam (quaternion helpers).  Must not: touch Lens.
import { describe, expect, it } from "vitest";
import { DockInput, PanelDock } from "../Assets/Scripts/core/PanelDock";
import { Q, V3, qAxisAngle, qMul, qRotate, yawOfRotation } from "../Assets/Scripts/core/WalkCam";

const UP: V3 = { x: 0, y: 1, z: 0 };
const yawQ = (deg: number): Q => qAxisAngle(UP, deg);
const pitched = (yawDeg: number, pitchDeg: number): Q => qMul(yawQ(yawDeg), qAxisAngle({ x: 1, y: 0, z: 0 }, pitchDeg));
const at = (x: number, y: number, z: number): V3 => ({ x, y, z });
const input = (over: Partial<DockInput> = {}): DockInput => ({ menuOpen: true, preview: true, camPos: at(0, 160, 0), camRot: yawQ(0), dt: 1 / 30, ...over });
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

const FRONT = at(12, -2, -72);
/** The open menu at 0.7 size, on the right (Alex: the menu covered the view). */
const FRONT_SCALE = 0.7;
/** TripPanelUI's panel width (cm) and the Specs view's half-angle across (deg). */
const PANEL_W = 30;
const HALF_VIEW_DEG = 18.5;
const SIDE = at(10, -11, -66);
const SIDE_SCALE = 0.36;

describe("PanelDock: menu open", () => {
  it("first frame snaps at reading distance (72 cm, the distance its text is sized for), on the right of the Specs view at 0.7 size, upright", () => {
    const d = new PanelDock();
    const p = d.update(input());
    nearV(p.pos, at(12, 158, -72));
    expect(p.scale).toBe(FRONT_SCALE);
    expect(p.visible).toBe(true);
    expect(d.mode).toBe("front");
    // Turned toward you (it sits to the right).
    near(yawOfRotation(p.rot), -15, 1e-4);
  });

  it("sits right of centre: the way ahead stays clear, and its right edge stays inside the Specs view", () => {
    const p = new PanelDock().update(input());
    const half = (PANEL_W * p.scale) / 2;
    expect(p.pos.x - half).toBeGreaterThan(0);
    expect(p.pos.x + half).toBeLessThan(72 * Math.tan((HALF_VIEW_DEG * Math.PI) / 180));
  });

  it("uses your heading only: looking down does not drop the panel to the floor", () => {
    const d = new PanelDock();
    const p = d.update(input({ camRot: pitched(0, -40) }));
    nearV(p.pos, at(12, 158, -72));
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
    near(yawOfRotation(p.rot), 90 - 15, 0.05);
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

describe("PanelDock: menu closed, preview (stand-in strip)", () => {
  it("docks low and to the right at 0.36 size, inside the Specs view (its right edge within 0.25 of the view axis), out of the path ahead and clear of Pip's caption", () => {
    const d = new PanelDock();
    d.update(input());
    const p = settle(d, input({ menuOpen: false }));
    expect(d.mode).toBe("dock");
    nearV(p.pos, at(160 * 0 + SIDE.x, 160 + SIDE.y, SIDE.z), 0.05);
    near(p.scale, SIDE_SCALE, 1e-3);
    near(yawOfRotation(p.rot), -18, 0.05);
  });

  it("follows the camera tightly, tilt included, so it stays in view when you look down at the route", () => {
    const d = new PanelDock();
    d.update(input({ menuOpen: false }));
    const rot = pitched(30, -22);
    const cam = at(200, 160, -300);
    const p = settle(d, input({ menuOpen: false, camPos: cam, camRot: rot }));
    const o = qRotate(rot, SIDE);
    nearV(p.pos, at(cam.x + o.x, cam.y + o.y, cam.z + o.z), 0.05);
  });

  it("walks with you: its distance from the eye never shrinks, however fast the walk (only turning is eased)", () => {
    const d = new PanelDock();
    d.update(input({ menuOpen: false }));
    settle(d, input({ menuOpen: false }));
    for (let k = 1; k <= 10; k++) {
      const cam = at(0, 160, -30 * k);
      const p = d.update(input({ menuOpen: false, camPos: cam }));
      nearV(p.pos, at(cam.x + SIDE.x, cam.y + SIDE.y, cam.z + SIDE.z), 0.05);
    }
  });

  it("in front it is gentler: one frame of walking closes only part of the gap", () => {
    const d = new PanelDock();
    const a = settle(d, input({ menuOpen: true }));
    const b = d.update(input({ menuOpen: true, camPos: at(0, 160, -120) }));
    expect(a.pos.z - b.pos.z).toBeGreaterThan(0);
    expect(a.pos.z - b.pos.z).toBeLessThan(120);
  });

  it("goes back in front when the menu opens again", () => {
    const d = new PanelDock();
    d.update(input());
    settle(d, input({ menuOpen: false }));
    const p = settle(d, input({ menuOpen: true }));
    expect(d.mode).toBe("front");
    nearV(p.pos, at(12, 158, -72), 0.05);
    near(p.scale, FRONT_SCALE, 1e-3);
  });

  it("grows and shrinks smoothly, not in one jump", () => {
    const d = new PanelDock();
    d.update(input());
    const p = d.update(input({ menuOpen: false }));
    expect(p.scale).toBeLessThan(FRONT_SCALE);
    expect(p.scale).toBeGreaterThan(SIDE_SCALE);
  });

  it("a big frame gap lands exactly on target (no overshoot)", () => {
    const d = new PanelDock();
    d.update(input());
    const p = d.update(input({ menuOpen: false, dt: 5 }));
    near(p.scale, SIDE_SCALE, 1e-6);
    nearV(p.pos, at(SIDE.x, 160 + SIDE.y, SIDE.z), 1e-6);
  });
});

describe("PanelDock: menu closed on Specs", () => {
  it("hides the panel completely", () => {
    const d = new PanelDock();
    d.update(input({ preview: false }));
    const p = d.update(input({ preview: false, menuOpen: false }));
    expect(p.visible).toBe(false);
    expect(d.mode).toBe("hidden");
  });

  it('"menu" brings it back right in front of where you look now, with no fly-in from the old spot', () => {
    const d = new PanelDock();
    d.update(input({ preview: false }));
    d.update(input({ preview: false, menuOpen: false }));
    const cam = at(500, 160, -900);
    const p = d.update(input({ preview: false, camPos: cam, camRot: yawQ(120) }));
    expect(p.visible).toBe(true);
    expect(p.scale).toBe(FRONT_SCALE);
    nearV(inYawFrame(p.pos, cam, 120), FRONT, 1e-6);
    near(yawOfRotation(p.rot), 105, 1e-4);
  });

  it("stays visible in the preview when the menu is closed (the strip)", () => {
    const d = new PanelDock();
    d.update(input());
    expect(d.update(input({ menuOpen: false })).visible).toBe(true);
  });
});

describe("PanelDock: edges (mutation)", () => {
  const norm = (q: Q) => Math.hypot(q.w, q.x, q.y, q.z);

  it("turns the short way and stays a unit rotation while easing", () => {
    for (const camYaw of [-2, 350]) {
      const d = new PanelDock();
      d.update(input());
      // Front faces -15°; the strip faces camYaw - 18° (-20° or -28°): one frame goes most of the way.
      const p = d.update(input({ menuOpen: false, camRot: yawQ(camYaw) }));
      near(norm(p.rot), 1, 1e-9);
      const want = wrapD(camYaw - 18);
      const got = yawOfRotation(p.rot);
      expect(got).toBeLessThan(-15 + (want + 15) * 0.5);
      expect(got).toBeGreaterThan(want - 1);
    }
  });

  it("after the strip, the menu re-centres on where you look now, even a small turn away", () => {
    const d = new PanelDock();
    d.update(input());
    d.update(input({ menuOpen: false }));
    const p = settle(d, input({ camRot: yawQ(10) }));
    near(yawOfRotation(p.rot), 10 - 15, 0.05);
  });

  it("lazy follow measures from where it was placed, not from the origin", () => {
    const cam = at(300, 160, -300);
    const d = new PanelDock();
    const first = d.update(input({ camPos: cam, camRot: yawQ(40) }));
    // 80 cm on and 10° more: still the same spot.
    const p = settle(d, input({ camPos: at(300, 160, -380), camRot: yawQ(50) }));
    nearV(p.pos, first.pos);
  });

  it("exactly at the limits (25°, 100 cm) it stays put", () => {
    const d = new PanelDock();
    const first = d.update(input());
    nearV(settle(d, input({ camRot: yawQ(25) })).pos, first.pos);
    nearV(settle(d, input({ camPos: at(0, 160, -100) })).pos, first.pos);
  });
});

function wrapD(d: number): number {
  return ((((d + 180) % 360) + 360) % 360) - 180;
}
