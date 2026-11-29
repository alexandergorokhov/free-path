import { describe, expect, it } from "vitest";
import { PlanFrame } from "../Assets/Scripts/core/PlanFrame";
import { TURN_DEG_PER_S, WalkCam, headingAlong, turnToward } from "../Assets/Scripts/core/WalkCam";

const close = (a: number, b: number, eps = 1e-6) => expect(Math.abs(a - b)).toBeLessThan(eps);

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
    expect(turnToward(0, 180, 360)).toBe(180);
    expect(turnToward(0, -180, 360)).toBe(180);
  });
  it("headingAlong works from a point off the origin", () => {
    const h = headingAlong([{ x: 2, y: 1 }, { x: 5, y: 5 }])!;
    close(h.x, 0.6);
    close(h.y, 0.8);
  });
});

describe("WalkCam with a turned frame", () => {
  it("faces the frame's plan heading (frame yaw 40, plan forward -> yaw 40)", () => {
    const f = new PlanFrame({ anchorWorld: { x: 0, z: 0 }, anchorPlan: { x: 0, y: 0 }, yawDeg: 40, floorY: 0 });
    const p = new WalkCam().update(f, { x: 0, y: 0 }, [{ x: 0, y: 0 }, { x: 0, y: 2 }], 0.016);
    close(p.yawDeg, 40);
  });
  it("plan right in a frame turned 40 faces yaw -50", () => {
    const f = new PlanFrame({ anchorWorld: { x: 0, z: 0 }, anchorPlan: { x: 0, y: 0 }, yawDeg: 40, floorY: 0 });
    const p = new WalkCam().update(f, { x: 0, y: 0 }, [{ x: 0, y: 0 }, { x: 2, y: 0 }], 0.016);
    close(p.yawDeg, -50);
  });
});
