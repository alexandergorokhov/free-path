// Owns: tests for wallFronts (extra fictional shopfronts lining the outer walls of the preview mall wherever nothing else is).  Talks to: MallFronts, MallLayout, MallMesh, MapValidator, the demo map.  Must not: touch Lens.
import { describe, expect, it } from "vitest";
import { FRONT_NAMES, wallFronts } from "../Assets/Scripts/core/MallFronts";
import { MallFloor, Quad4, mallLayout, quadsOverlap } from "../Assets/Scripts/core/MallLayout";
import { AWNING_M, mallMesh } from "../Assets/Scripts/core/MallMesh";
import { validateMap } from "../Assets/Scripts/core/MapValidator";
import { DEMO_MALL } from "../Assets/Scripts/core/maps/demoMall";

// Alex (Dec 5): "There are no stores." Most of the mock-up's walls were bare.
const floorOf = (over: Partial<MallFloor> = {}): MallFloor => ({
  floor: 1,
  plate: [{ x: 0, y: 0 }, { x: 20, y: 0 }, { x: 20, y: 12 }, { x: 0, y: 12 }],
  strips: [],
  pads: [],
  boxes: [],
  flights: [],
  ...over,
});
const grow = (q: Quad4, m: number): Quad4 => {
  const cx = q.reduce((s, p) => s + p.x, 0) / 4;
  const cy = q.reduce((s, p) => s + p.y, 0) / 4;
  return q.map((p) => {
    const dx = p.x - cx;
    const dy = p.y - cy;
    const l = Math.hypot(dx, dy) || 1;
    return { x: p.x + (dx / l) * m, y: p.y + (dy / l) * m };
  }) as Quad4;
};

describe("wallFronts", () => {
  it("lines an empty floor's walls with shopfronts, backs on the wall, facing into the mall, none overlapping", () => {
    const fs = wallFronts(floorOf());
    expect(fs.length).toBeGreaterThanOrEqual(8);
    for (const { box: b } of fs) {
      expect(b.kind).toBe("store");
      // Back edge on a plate edge.
      const back = [b.corners[2], b.corners[3]];
      // Back edge just inside a plate edge: 1-5 cm, so the shop's back wall never z-fights with the outer wall.
      const gap = (p: { x: number; y: number }) => Math.min(p.x, 20 - p.x, p.y, 12 - p.y);
      for (const p of back) {
        expect(gap(p)).toBeGreaterThanOrEqual(0.01);
        expect(gap(p)).toBeLessThanOrEqual(0.05);
      }
      // Facing inward: one step out of the door along `facing` is further inside.
      const t = { x: b.door.x + b.facing.x, y: b.door.y + b.facing.y };
      expect(t.x > 0 && t.x < 20 && t.y > 0 && t.y < 12).toBe(true);
      for (const p of b.corners) expect(p.x >= -1e-9 && p.x <= 20 + 1e-9 && p.y >= -1e-9 && p.y <= 12 + 1e-9).toBe(true);
    }
    for (let i = 0; i < fs.length; i++) for (let j = i + 1; j < fs.length; j++) expect(quadsOverlap(fs[i].box.corners, fs[j].box.corners)).toBe(false);
  });

  it("never covers a corridor, a junction, a flight or another shop (with room to spare)", () => {
    const strip = { from: "a", to: "b", kind: "walk" as const, corners: [{ x: 0, y: 4.5 }, { x: 20, y: 4.5 }, { x: 20, y: 7.5 }, { x: 0, y: 7.5 }] as Quad4 };
    const pad = { id: "p", corners: [{ x: 8, y: 0 }, { x: 11, y: 0 }, { x: 11, y: 3 }, { x: 8, y: 3 }] as Quad4 };
    const shop = {
      id: "s",
      kind: "store" as const,
      label: "S",
      corners: [{ x: 14, y: 9 }, { x: 18, y: 9 }, { x: 18, y: 12 }, { x: 14, y: 12 }] as Quad4,
      widthM: 4,
      depthM: 3,
      heightM: 3.2,
      door: { x: 16, y: 9 },
      facing: { x: 0, y: -1 },
    };
    const flight = { from: "x", to: "y", kind: "stairs" as const, start: { x: 2, y: 9 }, end: { x: 2, y: 12 }, dir: "up" as const };
    const fs = wallFronts(floorOf({ strips: [strip], pads: [pad], boxes: [shop], flights: [flight] }));
    expect(fs.length).toBeGreaterThan(0);
    const flightQ: Quad4 = [{ x: 1.2, y: 9 }, { x: 2.8, y: 9 }, { x: 2.8, y: 12 }, { x: 1.2, y: 12 }];
    for (const { box: b } of fs) for (const q of [strip.corners, pad.corners, shop.corners, flightQ]) expect(quadsOverlap(grow(b.corners, 0.2), q)).toBe(false);
  });

  it("gives each front a fictional name and a theme, no name twice on a floor", () => {
    const fs = wallFronts(floorOf());
    const names = fs.map((f) => f.box.label);
    expect(new Set(names).size).toBe(names.length);
    for (const f of fs) {
      expect(FRONT_NAMES.map((n) => n.name)).toContain(f.box.label);
      expect(f.theme.length).toBeGreaterThan(2);
      expect(f.box.id.startsWith("front:")).toBe(true);
    }
  });

  it("an empty plate (nothing on the floor) gets no fronts", () => {
    expect(wallFronts(floorOf({ plate: [{ x: 0, y: 0 }, { x: 0, y: 0 }, { x: 0, y: 0 }, { x: 0, y: 0 }] }))).toEqual([]);
  });

  const r = validateMap(DEMO_MALL);
  if (!r.ok) throw new Error(r.errors.join("; "));
  for (const floor of [1, 2]) {
    it(`demo mall floor ${floor}: at least 6 more shopfronts, drawn with windows and signs, clear of every corridor and box`, () => {
      const lay = mallLayout(r.map, floor);
      const fs = wallFronts(lay);
      expect(fs.length).toBeGreaterThanOrEqual(6);
      for (const { box: b } of fs) {
        for (const s of lay.strips) expect(quadsOverlap(b.corners, s.corners)).toBe(false);
        for (const p of lay.pads) expect(quadsOverlap(b.corners, p.corners)).toBe(false);
        for (const o of lay.boxes) expect(quadsOverlap(b.corners, o.corners)).toBe(false);
      }
      // On at least three of the four walls, so every way you look has shops.
      const [lo, , hi] = lay.plate;
      const walls = new Set(
        fs.map(({ box: b }) => {
          const back = b.corners[2];
          return Math.abs(back.y - lo.y) < 0.06 ? "s" : Math.abs(back.y - hi.y) < 0.06 ? "n" : Math.abs(back.x - lo.x) < 0.06 ? "w" : "e";
        }),
      );
      expect(walls.size).toBeGreaterThanOrEqual(3);
      // Every wall long enough gets several: the name list must not run out before the last wall.
      for (const w of ["s", "n"]) expect(fs.filter(({ box: b }) => Math.abs(b.corners[2].y - (w === "s" ? lo.y : hi.y)) < 0.06).length).toBeGreaterThanOrEqual(3);
      const m = mallMesh(lay, fs.map((f) => f.box));
      for (const { box: b } of fs) {
        expect(m.faces.some((f) => f.boxId === b.id && f.tone === "glass")).toBe(true);
        expect(m.signs.some((s) => s.id === b.id && s.label === b.label)).toBe(true);
      }
    });
  }

  /** A rectangle pushed out by m on every side (along its edge normals, not its diagonals). */
  const offset = (q: Quad4, m: number): Quad4 =>
    q.map((p, i) => {
      const u = q[(i + 3) % 4];
      const v = q[(i + 1) % 4];
      const lu = Math.hypot(p.x - u.x, p.y - u.y) || 1;
      const lv = Math.hypot(p.x - v.x, p.y - v.y) || 1;
      return { x: p.x + ((p.x - u.x) / lu) * m + ((p.x - v.x) / lv) * m, y: p.y + ((p.y - u.y) / lu) * m + ((p.y - v.y) / lv) * m };
    }) as Quad4;
  /** The front's footprint including its awning, which hangs AWNING_M out over the mall. */
  const withAwning = (b: { corners: Quad4; facing: { x: number; y: number } }): Quad4 => {
    const [fl, fr, br, bl] = b.corners;
    const o = (p: { x: number; y: number }) => ({ x: p.x + b.facing.x * AWNING_M, y: p.y + b.facing.y * AWNING_M });
    return [o(fl), o(fr), br, bl];
  };
  for (const floor of [1, 2]) {
    it(`demo mall floor ${floor}: fronts and their awnings keep 0.2 m from each other (corner shops don't cut into their neighbours)`, () => {
      const fs = wallFronts(mallLayout(r.map, floor));
      for (let i = 0; i < fs.length; i++)
        for (let j = i + 1; j < fs.length; j++) expect(quadsOverlap(offset(withAwning(fs[i].box), 0.2), withAwning(fs[j].box))).toBe(false);
    });
  }

  it("a front's awning keeps clear of the layout's own shops and their awnings", () => {
    // A store facing the south wall 2.2 m off it: its awning reaches 1.5 m, into a full-depth front's awning (1.92 m).
    const shop = {
      id: "s",
      kind: "store" as const,
      label: "S",
      corners: [{ x: 5, y: 2.2 }, { x: 9, y: 2.2 }, { x: 9, y: 5.2 }, { x: 5, y: 5.2 }] as Quad4,
      widthM: 4,
      depthM: 3,
      heightM: 3.2,
      door: { x: 7, y: 2.2 },
      facing: { x: 0, y: -1 },
    };
    const fs = wallFronts(floorOf({ boxes: [shop] }));
    for (const { box: b } of fs) expect(quadsOverlap(offset(withAwning(b), 0.2), withAwning(shop))).toBe(false);
  });

  it("any floor number works (names wrap round, floor 0 and below included)", () => {
    for (const floor of [0, -1, -3]) {
      const fs = wallFronts(floorOf({ floor }));
      expect(fs.length).toBeGreaterThan(0);
      for (const f of fs) expect(FRONT_NAMES.map((n) => n.name)).toContain(f.box.label);
    }
  });

  it("is the same every time", () => {
    const lay = mallLayout(r.map, 1);
    expect(wallFronts(lay)).toEqual(wallFronts(lay));
  });
});
