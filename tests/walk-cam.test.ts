import { describe, expect, it } from "vitest";
import { PlanFrame } from "../Assets/Scripts/core/PlanFrame";
import { TURN_DEG_PER_S, WalkCam, headingAlong, rigPose, turnToward, worldYawOf } from "../Assets/Scripts/core/WalkCam";

const close = (a: number, b: number, eps = 1e-6) => expect(Math.abs(a - b)).toBeLessThan(eps);

describe("worldYawOf (camera yaw that faces a plan heading)", () => {
  it("plan forward with frame yaw 0 faces world -z (yaw 0)", () => {
    close(worldYawOf({ x: 0, y: 1 }, 0), 0);
  });
  it("plan right faces world +x (yaw -90)", () => {
    close(worldYawOf({ x: 1, y: 0 }, 0), -90);
  });
  it("adds the frame yaw", () => {
    close(worldYawOf({ x: 0, y: 1 }, 30), 30);
  });
  it("matches PlanFrame: the yaw's forward points where the frame puts the heading", () => {
    const f = new PlanFrame({ anchorWorld: { x: 0, z: 0 }, anchorPlan: { x: 0, y: 0 }, yawDeg: 40, floorY: 0 });
    const h = { x: 0.6, y: 0.8 };
    const w = f.toWorld(h);
    const yaw = (worldYawOf(h, 40) * Math.PI) / 180;
    close(-Math.sin(yaw), w.x / 100);
    close(-Math.cos(yaw), w.z / 100);
  });
});

describe("turnToward", () => {
  it("steps at most maxStep toward the target", () => {
    expect(turnToward(0, 90, 10)).toBe(10);
    expect(turnToward(0, -90, 10)).toBe(-10);
  });
  it("lands on the target when within maxStep", () => {
    expect(turnToward(85, 90, 10)).toBe(90);
  });
  it("turns the short way across ±180", () => {
    close(turnToward(170, -170, 5), 175);
    close(turnToward(-170, 170, 5), -175);
  });
  it("keeps the result in (-180, 180]", () => {
    const r = turnToward(178, -178, 10);
    expect(r).toBeGreaterThan(-180);
    expect(r).toBeLessThanOrEqual(180);
    close(r, -178);
  });
});

describe("headingAlong", () => {
  it("is the unit direction from the first to the last point", () => {
    const h = headingAlong([{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 3, y: 4 }])!;
    close(h.x, 0.6);
    close(h.y, 0.8);
  });
  it("is null when the points are closer than minM", () => {
    expect(headingAlong([{ x: 0, y: 0 }, { x: 0.1, y: 0 }], 0.2)).toBe(null);
    expect(headingAlong([{ x: 0, y: 0 }])).toBe(null);
    expect(headingAlong([])).toBe(null);
  });
  it("accepts exactly minM", () => {
    expect(headingAlong([{ x: 0, y: 0 }, { x: 0.2, y: 0 }], 0.2)).not.toBe(null);
  });
});

describe("rigPose (where the camera's parent goes so the camera stands at a point)", () => {
  it("with no camera offset, the rig is the target itself", () => {
    const r = rigPose({ x: 5, z: -7 }, 30, { x: 0, z: 0, yawDeg: 0 });
    close(r.x, 5);
    close(r.z, -7);
    close(r.yawDeg, 30);
  });
  it("subtracts the camera's own yaw", () => {
    close(rigPose({ x: 0, z: 0 }, 30, { x: 0, z: 0, yawDeg: 10 }).yawDeg, 20);
  });
  it("puts the camera (rig + rotated local offset) on the target", () => {
    const cam = { x: 20, z: -50, yawDeg: 15 };
    const r = rigPose({ x: 100, z: 200 }, 70, cam);
    const a = (r.yawDeg * Math.PI) / 180;
    // Rotation about +y by a: (x, z) -> (x cos a + z sin a, -x sin a + z cos a)
    close(r.x + cam.x * Math.cos(a) + cam.z * Math.sin(a), 100);
    close(r.z - cam.x * Math.sin(a) + cam.z * Math.cos(a), 200);
  });
});

describe("WalkCam (smoothed camera pose for the demo walk)", () => {
  const frame = new PlanFrame({ anchorWorld: { x: 0, z: 0 }, anchorPlan: { x: 0, y: 0 }, yawDeg: 0, floorY: 0 });

  it("first update snaps to the walker's point and heading", () => {
    const cam = new WalkCam();
    const p = cam.update(frame, { x: 2, y: 3 }, [{ x: 2, y: 3 }, { x: 3, y: 3 }], 0.016);
    close(p.x, 200);
    close(p.z, -300);
    close(p.yawDeg, -90);
  });

  it("turns at most TURN_DEG_PER_S per second afterwards", () => {
    const cam = new WalkCam();
    cam.update(frame, { x: 0, y: 0 }, [{ x: 0, y: 0 }, { x: 0, y: 1 }], 0.016);
    const p = cam.update(frame, { x: 0, y: 0 }, [{ x: 0, y: 0 }, { x: 1, y: 0 }], 0.5);
    close(p.yawDeg, -TURN_DEG_PER_S * 0.5);
  });

  it("keeps the last heading when the path ahead is too short (arrived)", () => {
    const cam = new WalkCam();
    cam.update(frame, { x: 0, y: 0 }, [{ x: 0, y: 0 }, { x: 1, y: 0 }], 0.016);
    const p = cam.update(frame, { x: 1, y: 0 }, [{ x: 1, y: 0 }], 0.5);
    close(p.yawDeg, -90);
    close(p.x, 100);
  });

  it("with no heading ever, faces plan forward", () => {
    const p = new WalkCam().update(frame, { x: 0, y: 0 }, [], 0.016);
    close(p.yawDeg, 0);
  });

  it("reset snaps again on the next update", () => {
    const cam = new WalkCam();
    cam.update(frame, { x: 0, y: 0 }, [{ x: 0, y: 0 }, { x: 0, y: 1 }], 0.016);
    cam.reset();
    const p = cam.update(frame, { x: 0, y: 0 }, [{ x: 0, y: 0 }, { x: 1, y: 0 }], 0.016);
    close(p.yawDeg, -90);
  });

  it("ignores a non-finite dt (no turn)", () => {
    const cam = new WalkCam();
    cam.update(frame, { x: 0, y: 0 }, [{ x: 0, y: 0 }, { x: 0, y: 1 }], 0.016);
    const p = cam.update(frame, { x: 0, y: 0 }, [{ x: 0, y: 0 }, { x: 1, y: 0 }], Number.NaN);
    close(p.yawDeg, 0);
  });

  it("startFrom turns smoothly from the camera's current yaw instead of snapping", () => {
    const cam = new WalkCam();
    cam.startFrom(0);
    const p = cam.update(frame, { x: 0, y: 0 }, [{ x: 0, y: 0 }, { x: 1, y: 0 }], 0.5);
    close(p.yawDeg, -TURN_DEG_PER_S * 0.5);
  });

  it("startFrom ignores a non-finite yaw (snaps as after reset)", () => {
    const cam = new WalkCam();
    cam.startFrom(Number.NaN);
    const p = cam.update(frame, { x: 0, y: 0 }, [{ x: 0, y: 0 }, { x: 1, y: 0 }], 0.5);
    close(p.yawDeg, -90);
  });

  it("away from the origin, faces along the path (not toward the origin)", () => {
    const cam = new WalkCam();
    const p = cam.update(frame, { x: 5, y: 5 }, [{ x: 5, y: 5 }, { x: 5, y: 8 }], 0.016);
    close(p.yawDeg, 0);
    close(p.x, 500);
  });

  it("a negative dt does not turn", () => {
    const cam = new WalkCam();
    cam.update(frame, { x: 0, y: 0 }, [{ x: 0, y: 0 }, { x: 0, y: 1 }], 0.016);
    const p = cam.update(frame, { x: 0, y: 0 }, [{ x: 0, y: 0 }, { x: 1, y: 0 }], -0.5);
    close(p.yawDeg, 0);
  });
});

describe("angle wrap edges", () => {
  it("180 stays 180 and -180 becomes 180", () => {
    expect(worldYawOf({ x: 0, y: -1 }, 0)).toBe(180);
    expect(turnToward(0, -180, 360)).toBe(180);
  });
  it("headingAlong works from a point off the origin", () => {
    const h = headingAlong([{ x: 2, y: 1 }, { x: 5, y: 5 }])!;
    close(h.x, 0.6);
    close(h.y, 0.8);
  });
});
