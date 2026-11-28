// Owns: tests for ViewMath (off-view arrow side) and PlanFrame (plan metres ↔ world cm).  Talks to: ViewMath, PlanFrame.  Must not: touch Lens.
import { describe, expect, it } from "vitest";
import { signedAngleDeg, offViewSide, VIEW_HALF_FOV_DEG } from "../Assets/Scripts/core/ViewMath";
import { PlanFrame } from "../Assets/Scripts/core/PlanFrame";

describe("signedAngleDeg (plan: x right, y forward; + is left)", () => {
  const fwd = { x: 0, y: 1 };
  it("is 0 straight ahead, +90 left, -90 right, 180 behind", () => {
    expect(signedAngleDeg(fwd, { x: 0, y: 5 })).toBeCloseTo(0, 6);
    expect(signedAngleDeg(fwd, { x: -2, y: 0 })).toBeCloseTo(90, 6);
    expect(signedAngleDeg(fwd, { x: 3, y: 0 })).toBeCloseTo(-90, 6);
    expect(Math.abs(signedAngleDeg(fwd, { x: 0, y: -1 }))).toBeCloseTo(180, 6);
  });
  it("works for any forward", () => {
    expect(signedAngleDeg({ x: 1, y: 0 }, { x: 0, y: 1 })).toBeCloseTo(90, 6);
    expect(signedAngleDeg({ x: 1, y: 1 }, { x: 1, y: 0 })).toBeCloseTo(-45, 6);
  });
});

describe("offViewSide", () => {
  const fwd = { x: 0, y: 1 };
  it("uses a 25° half field of view", () => {
    expect(VIEW_HALF_FOV_DEG).toBe(25);
  });
  it("is null while the turn is in view (edge included)", () => {
    expect(offViewSide(fwd, { x: 0, y: 10 })).toBe(null);
    const edge = (25 * Math.PI) / 180;
    expect(offViewSide(fwd, { x: -Math.sin(edge) * 0.999, y: Math.cos(edge) })).toBe(null);
  });
  it("says which way to look when out of view", () => {
    expect(offViewSide(fwd, { x: -1, y: 1 })).toBe("left");
    expect(offViewSide(fwd, { x: 1, y: 1 })).toBe("right");
    expect(offViewSide(fwd, { x: 1, y: -5 })).toBe("right");
    expect(offViewSide(fwd, { x: -3, y: 0 })).toBe("left");
    expect(offViewSide(fwd, { x: 0, y: -4 })).not.toBe(null);
  });
  it("takes a custom half fov", () => {
    expect(offViewSide(fwd, { x: 1, y: 1 }, 50)).toBe(null);
    expect(offViewSide(fwd, { x: 1, y: 1 }, 45)).toBe(null); // exactly on the edge is in view
  });
  it("is null when you stand on the point", () => {
    expect(offViewSide(fwd, { x: 0, y: 0 })).toBe(null);
  });
});

describe("PlanFrame", () => {
  const close = (a: { x: number; y: number; z?: number }, b: { x: number; y: number; z?: number }) => {
    expect(a.x).toBeCloseTo(b.x, 6);
    expect(a.y).toBeCloseTo(b.y, 6);
    if (b.z !== undefined) expect(a.z).toBeCloseTo(b.z, 6);
  };

  it("yaw 0: plan x → world +x, plan y (forward) → world -z, metres → cm, on the floor", () => {
    const f = new PlanFrame({ anchorWorld: { x: 10, z: -150 }, anchorPlan: { x: 0, y: 0 }, yawDeg: 0, floorY: -150 });
    close(f.toWorld({ x: 1, y: 2 }), { x: 110, y: -150, z: -350 });
    close(f.toWorld({ x: 0, y: 0 }, 2), { x: 10, y: -148, z: -150 });
  });

  it("the anchor plan point maps to the anchor", () => {
    const f = new PlanFrame({ anchorWorld: { x: -22, z: -150 }, anchorPlan: { x: 3, y: 4 }, yawDeg: 0, floorY: 0 });
    close(f.toWorld({ x: 3, y: 4 }), { x: -22, y: 0, z: -150 });
    close(f.toWorld({ x: 4, y: 4 }), { x: 78, y: 0, z: -150 });
  });

  it("yaw 90 (turned left): plan forward → world -x", () => {
    const f = new PlanFrame({ anchorWorld: { x: 0, z: 0 }, anchorPlan: { x: 0, y: 0 }, yawDeg: 90, floorY: 0 });
    close(f.toWorld({ x: 0, y: 1 }), { x: -100, y: 0, z: 0 });
    close(f.toWorld({ x: 1, y: 0 }), { x: 0, y: 0, z: -100 });
  });

  it("toPlan undoes toWorld (any yaw, any anchor)", () => {
    const f = new PlanFrame({ anchorWorld: { x: 37, z: -91 }, anchorPlan: { x: 2, y: -1 }, yawDeg: 37, floorY: -120 });
    for (const p of [{ x: 0, y: 0 }, { x: 5, y: -3 }, { x: -12.5, y: 7.25 }]) {
      const w = f.toWorld(p);
      close(f.toPlan(w), p);
    }
  });

  it("dirToPlan turns a world direction into a plan direction (camera forward)", () => {
    const f = new PlanFrame({ anchorWorld: { x: 0, z: 0 }, anchorPlan: { x: 0, y: 0 }, yawDeg: 0, floorY: 0 });
    close(f.dirToPlan({ x: 0, y: 0, z: -1 }), { x: 0, y: 1 });
    close(f.dirToPlan({ x: 1, y: 5, z: 0 }), { x: 1, y: 0 });
    const g = new PlanFrame({ anchorWorld: { x: 50, z: 50 }, anchorPlan: { x: 9, y: 9 }, yawDeg: 90, floorY: 0 });
    close(g.dirToPlan({ x: -1, y: 0, z: 0 }), { x: 0, y: 1 });
  });

  it("floorY can be set once the floor is found", () => {
    const f = new PlanFrame({ anchorWorld: { x: 0, z: 0 }, anchorPlan: { x: 0, y: 0 }, yawDeg: 0, floorY: 0 });
    f.floorY = -140;
    expect(f.toWorld({ x: 0, y: 0 }, 2).y).toBe(-138);
  });
});
