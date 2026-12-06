// Owns: tests for corridorProps (benches, planters and bins along the preview mall's corridors).  Talks to: MallProps, MallLayout, MapValidator, the demo map.  Must not: touch Lens.
import { describe, expect, it } from "vitest";
import { CORRIDOR_SIDE_M, corridorProps } from "../Assets/Scripts/core/MallProps";
import { MallBox, MallFloor, Quad4, mallLayout } from "../Assets/Scripts/core/MallLayout";
import { validateMap } from "../Assets/Scripts/core/MapValidator";
import { DEMO_MALL } from "../Assets/Scripts/core/maps/demoMall";

const strip = (len: number, kind: "walk" | "stairs" | "ramp" = "walk") => ({
  from: "a",
  to: "b",
  kind,
  corners: [{ x: 0, y: -1.5 }, { x: len, y: -1.5 }, { x: len, y: 1.5 }, { x: 0, y: 1.5 }] as Quad4,
});
const floorOf = (over: Partial<MallFloor> = {}): MallFloor => ({
  floor: 1,
  plate: [{ x: -30, y: -30 }, { x: 30, y: -30 }, { x: 30, y: 30 }, { x: -30, y: 30 }],
  strips: [],
  pads: [],
  boxes: [],
  flights: [],
  ...over,
});
const inQuad = (p: { x: number; y: number }, q: Quad4) => {
  let s = 0;
  for (let i = 0; i < 4; i++) {
    const a = q[i];
    const b = q[(i + 1) % 4];
    const c = (b.x - a.x) * (p.y - a.y) - (b.y - a.y) * (p.x - a.x);
    if (c !== 0) {
      if (s === 0) s = Math.sign(c);
      else if (Math.sign(c) !== s) return false;
    }
  }
  return true;
};

describe("corridorProps", () => {
  it("lines a long corridor with benches, plants and bins along its sides, facing the middle", () => {
    const ps = corridorProps(floorOf({ strips: [strip(20)] }));
    expect(ps.length).toBeGreaterThanOrEqual(3);
    expect(new Set(ps.map((p) => p.model))).toEqual(new Set(["bench", "plantSmall1", "trashcan"]));
    for (const p of ps) {
      expect(Math.abs(Math.abs(p.at.y) - CORRIDOR_SIDE_M)).toBeLessThan(1e-9);
      expect(p.at.x).toBeGreaterThan(0);
      expect(p.at.x).toBeLessThan(20);
      // Facing the middle of the corridor (toward y = 0).
      expect(p.facing.y * p.at.y).toBeLessThan(0);
      expect(p.boxId).toBe("corridor");
    }
    // Both sides are used.
    expect(ps.some((p) => p.at.y > 0) && ps.some((p) => p.at.y < 0)).toBe(true);
  });

  it("keeps the middle clear for the route line and Pip (at least 0.9 m), and stays inside the corridor", () => {
    for (const p of corridorProps(floorOf({ strips: [strip(20)] }))) {
      // Benches run along the corridor: every prop is at most 0.5 m deep across it.
      expect(Math.abs(p.at.y) - 0.25).toBeGreaterThanOrEqual(0.9 - 1e-9);
      expect(Math.abs(p.at.y) + 0.3).toBeLessThanOrEqual(1.5 + 1e-9);
    }
  });

  it("nothing near a shop door (2 m) or the ends of the corridor (junctions)", () => {
    const door: MallBox = {
      id: "s",
      kind: "store",
      label: "S",
      corners: [{ x: 8, y: 1.6 }, { x: 12, y: 1.6 }, { x: 12, y: 5 }, { x: 8, y: 5 }],
      widthM: 4,
      depthM: 3.4,
      heightM: 3.2,
      door: { x: 10, y: 1.6 },
      facing: { x: 0, y: -1 },
    };
    const ps = corridorProps(floorOf({ strips: [strip(20)], boxes: [door] }));
    for (const p of ps) {
      expect(Math.hypot(p.at.x - 10, p.at.y - 1.6)).toBeGreaterThanOrEqual(2);
      expect(p.at.x).toBeGreaterThanOrEqual(2);
      expect(p.at.x).toBeLessThanOrEqual(18);
    }
  });

  it("stairs, ramps and short corridors (under 6 m) get nothing", () => {
    expect(corridorProps(floorOf({ strips: [strip(20, "stairs"), strip(20, "ramp"), strip(5)] }))).toEqual([]);
  });

  it("unique ids", () => {
    const ps = corridorProps(floorOf({ strips: [strip(20), { ...strip(20), from: "c", to: "d" }] }));
    expect(new Set(ps.map((p) => p.id)).size).toBe(ps.length);
  });

  const r = validateMap(DEMO_MALL);
  if (!r.ok) throw new Error(r.errors.join("; "));
  for (const floor of [1, 2]) {
    it(`demo mall floor ${floor}: some corridor furniture, never inside a shop, a lift or the desk`, () => {
      const lay = mallLayout(r.map, floor);
      const ps = corridorProps(lay);
      expect(ps.length).toBeGreaterThanOrEqual(2);
      for (const p of ps) for (const b of lay.boxes) expect(inQuad(p.at, b.corners)).toBe(false);
    });
  }
});

describe("corridorProps: crossings", () => {
  it("never stands on another corridor's middle (1.2 m clear) or on a junction pad", () => {
    const a = strip(20);
    // A second corridor crossing the first at x = 10.
    const b = { from: "c", to: "d", kind: "walk" as const, corners: [{ x: 8.5, y: -10 }, { x: 11.5, y: -10 }, { x: 11.5, y: 10 }, { x: 8.5, y: 10 }] as Quad4 };
    const pad = { id: "j", corners: [{ x: 3, y: -1.5 }, { x: 6, y: -1.5 }, { x: 6, y: 1.5 }, { x: 3, y: 1.5 }] as Quad4 };
    const ps = corridorProps(floorOf({ strips: [a, b], pads: [pad] }));
    expect(ps.length).toBeGreaterThan(0);
    for (const p of ps) {
      // Off b's middle line (x = 10) when within b's length, off a's (y = 0).
      if (Math.abs(p.at.y) <= 10) expect(Math.abs(p.at.x - 10) >= 1.2 - 1e-9 || Math.abs(p.at.y) >= 1.2 - 1e-9).toBe(true);
      expect(Math.abs(p.at.y) >= 1.2 - 1e-9 || Math.abs(p.at.x - 10) >= 1.2 - 1e-9).toBe(true);
      expect(inQuad(p.at, pad.corners)).toBe(false);
    }
    // a's spots near x = 10 are dropped (they sit on b's middle line).
    expect(ps.some((p) => Math.abs(p.at.x - 10) < 1.2 && Math.abs(p.at.y) < 1.5)).toBe(false);
  });
});

describe("corridorProps: junctions", () => {
  it("keeps 3 m clear around every junction (the entrance sign, where you start, stays open)", () => {
    const pad = { id: "j", corners: [{ x: 8.5, y: -1.5 }, { x: 11.5, y: -1.5 }, { x: 11.5, y: 1.5 }, { x: 8.5, y: 1.5 }] as Quad4 };
    const ps = corridorProps(floorOf({ strips: [strip(20)], pads: [pad] }));
    expect(ps.length).toBeGreaterThan(0);
    for (const p of ps) expect(Math.hypot(p.at.x - 10, p.at.y)).toBeGreaterThanOrEqual(3 - 1e-9);
  });
});
