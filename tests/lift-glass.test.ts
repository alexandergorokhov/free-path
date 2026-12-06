// Owns: tests for liftAround (which glass lift shaft you are standing in or at, so its glass can step aside).  Talks to: LiftGlass, MallLayout types.  Must not: touch Lens.
import { describe, expect, it } from "vitest";
import { liftAround } from "../Assets/Scripts/core/LiftGlass";
import { MallBox } from "../Assets/Scripts/core/MallLayout";

// Video review (Dec 6): waiting at and riding the lift, the camera sat inside the glass shaft and the whole frame was a blue wash.
const lift = (id: string, x: number): MallBox => ({
  id,
  kind: "lift",
  label: "Lift",
  corners: [{ x, y: 0 }, { x: x + 2, y: 0 }, { x: x + 2, y: 2 }, { x, y: 2 }],
  widthM: 2,
  depthM: 2,
  heightM: 3.2,
  door: { x: x + 1, y: 0 },
  facing: { x: 0, y: -1 },
});
const shop: MallBox = { ...lift("s", 10), kind: "store", label: "Shop" };

describe("liftAround", () => {
  it("inside a lift's footprint: that lift", () => {
    expect(liftAround({ x: 1, y: 1 }, [lift("a", 0), lift("b", 5)])).toBe("a");
    expect(liftAround({ x: 6, y: 1.9 }, [lift("a", 0), lift("b", 5)])).toBe("b");
  });
  it("just outside its door (within the margin, 0.6 m): still that lift, as you wait at the doors", () => {
    expect(liftAround({ x: 1, y: -0.5 }, [lift("a", 0)])).toBe("a");
    expect(liftAround({ x: 1, y: -0.7 }, [lift("a", 0)])).toBeNull();
  });
  it("away from every lift, or in a shop: none", () => {
    expect(liftAround({ x: 3.5, y: 1 }, [lift("a", 0), lift("b", 5)])).toBeNull();
    expect(liftAround({ x: 11, y: 1 }, [shop])).toBeNull();
  });
  it("no position: none", () => {
    expect(liftAround(null, [lift("a", 0)])).toBeNull();
  });
});
