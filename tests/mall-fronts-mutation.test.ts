// Owns: exact-layout tests for wallFronts (the fictional shopfronts lining the preview mall's outer walls): where each front goes, how deep, which name, and what keeps it out, pinned on small hand-made floors.  Talks to: MallFronts, MallLayout, MallProps (themes), MapValidator, the demo map.  Must not: touch Lens.
import { describe, expect, it } from "vitest";
import { FRONT_NAMES, wallFronts } from "../Assets/Scripts/core/MallFronts";
import { MallBox, MallFloor, Quad4, mallLayout, quadsOverlap } from "../Assets/Scripts/core/MallLayout";
import { mallProps } from "../Assets/Scripts/core/MallProps";
import { validateMap } from "../Assets/Scripts/core/MapValidator";
import { DEMO_MALL } from "../Assets/Scripts/core/maps/demoMall";

const plate = (w: number, h: number): Quad4 => [
  { x: 0, y: 0 },
  { x: w, y: 0 },
  { x: w, y: h },
  { x: 0, y: h },
];
const floorOf = (over: Partial<MallFloor> = {}): MallFloor => ({
  floor: 1,
  plate: plate(20, 12),
  strips: [],
  pads: [],
  boxes: [],
  flights: [],
  ...over,
});
const r3 = (n: number) => +n.toFixed(3) + 0;
const pt = (p: { x: number; y: number }) => [r3(p.x), r3(p.y)];
/** Fronts whose back is on the south wall (y = 0), as [left x, right x, depth]. */
const south = (f: MallFloor) =>
  wallFronts(f)
    .filter(({ box: b }) => b.facing.y === 1)
    .map(({ box: b }) => [r3(b.corners[0].x), r3(b.corners[1].x), b.depthM]);
const shop = (kind: MallBox["kind"], corners: Quad4, facing = { x: 0, y: -1 }): MallBox => ({
  id: "s",
  kind,
  label: "S",
  corners,
  widthM: 4,
  depthM: 3,
  heightM: 3.2,
  door: { x: (corners[0].x + corners[1].x) / 2, y: (corners[0].y + corners[1].y) / 2 },
  facing,
});

describe("wallFronts: an empty 20 x 12 m floor, exactly", () => {
  const fs = wallFronts(floorOf());

  it("twelve fronts round the walls counter-clockwise, 4 m wide, 0.4 m apart, 0.25 m from each corner", () => {
    expect(fs.map(({ box: b }) => [b.id, pt(b.door), b.facing.x, b.facing.y])).toEqual([
      ["front:1:0", [2.25, 1.22], 0, 1],
      ["front:1:1", [6.65, 1.22], 0, 1],
      ["front:1:2", [11.05, 1.22], 0, 1],
      ["front:1:3", [15.45, 1.22], 0, 1],
      ["front:1:4", [18.78, 2.25], -1, 0],
      ["front:1:5", [18.78, 6.65], -1, 0],
      ["front:1:6", [17.75, 10.78], 0, -1],
      ["front:1:7", [13.35, 10.78], 0, -1],
      ["front:1:8", [8.95, 10.78], 0, -1],
      ["front:1:9", [4.55, 10.78], 0, -1],
      ["front:1:10", [1.22, 9.75], 1, 0],
      ["front:1:11", [1.22, 5.35], 1, 0],
    ]);
  });

  it("each is a 4 x 1.2 m shop, 3.2 m tall, its front edge through the door and its back 2 cm off the wall", () => {
    const [b] = fs.map((f) => f.box);
    expect(b.corners.map(pt)).toEqual([
      [0.25, 1.22],
      [4.25, 1.22],
      [4.25, 0.02],
      [0.25, 0.02],
    ]);
    for (const { box: x } of fs) expect(x.kind).toBe("store");
    for (const { box: x } of fs) {
      expect([x.widthM, x.depthM, x.heightM]).toEqual([4, 1.2, 3.2]);
      expect(Math.hypot(x.corners[1].x - x.corners[0].x, x.corners[1].y - x.corners[0].y)).toBeCloseTo(4, 9);
      expect(Math.hypot(x.corners[2].x - x.corners[1].x, x.corners[2].y - x.corners[1].y)).toBeCloseTo(1.2, 9);
    }
    // The east wall's first front, turned: front edge at x = 18.78, back at 19.98.
    expect(fs[4].box.corners.map(pt)).toEqual([
      [18.78, 0.25],
      [18.78, 4.25],
      [19.98, 4.25],
      [19.98, 0.25],
    ]);
  });

  it("facings are clean unit vectors (no negative zero)", () => {
    for (const { box: b } of fs) {
      expect(Math.hypot(b.facing.x, b.facing.y)).toBe(1);
      for (const c of [b.facing.x, b.facing.y]) if (c === 0) expect(Object.is(c, 0)).toBe(true);
    }
  });

  it("names and themes follow the list in order on floor 1", () => {
    expect(fs.map((f) => [f.box.label, f.theme])).toEqual(FRONT_NAMES.slice(0, 12).map((n) => [n.name, n.theme]));
  });
});

describe("wallFronts: names per floor", () => {
  const first = (floor: number) => wallFronts(floorOf({ floor }))[0].box;

  it("each floor starts seven names further on, wrapping round the list both ways", () => {
    const N = FRONT_NAMES.length;
    for (const floor of [2, 3, 0, -1, 7]) {
      const i = ((((floor - 1) * 7) % N) + N) % N;
      expect(first(floor).label).toBe(FRONT_NAMES[i].name);
    }
    expect(first(2).label).toBe("Urban Thread");
    expect(first(0).label).toBe("Golden Hour Gifts");
    expect(first(2).id).toBe("front:2:0");
  });

  it("a huge floor stops at one front per name: forty, none repeated, even when the floor's names wrap", () => {
    for (const floor of [1, 2]) {
      const fs = wallFronts(floorOf({ floor, plate: plate(120, 120) }));
      expect(fs).toHaveLength(FRONT_NAMES.length);
      expect(new Set(fs.map((f) => f.box.label)).size).toBe(FRONT_NAMES.length);
      expect(fs[fs.length - 1].box.id).toBe(`front:${floor}:39`);
    }
  });

  it("every one of the forty fronts has a name of its own and a theme the furniture knows", () => {
    const fs = wallFronts(floorOf({ plate: plate(120, 120) }));
    expect(fs).toHaveLength(40);
    for (const { box: b, theme } of fs) {
      expect(b.label.trim().length).toBeGreaterThan(2);
      // Furnish a full-size shop in that theme: a known theme always gets furniture.
      const shopBox: MallBox = { ...b, widthM: 6, depthM: 5 };
      expect(mallProps({ ...floorOf(), boxes: [shopBox] }, () => theme).length).toBeGreaterThan(2);
    }
    expect(new Set(fs.map((f) => f.box.label.toLowerCase())).size).toBe(40);
  });

  it("the list stops mid-wall: a long first wall then nothing on the rest once names run out", () => {
    // 200 m south wall: 45 fronts would fit; only 40 are made and all on that wall.
    const fs = wallFronts(floorOf({ plate: plate(200, 12) }));
    expect(fs).toHaveLength(40);
    for (const { box: b } of fs) expect(b.facing).toEqual({ x: 0, y: 1 });
  });
});

describe("wallFronts: fitting along a wall", () => {
  it("a wall just long enough for one front (4.5 m) gets one; 4.49 m gets none", () => {
    expect(south(floorOf({ plate: plate(4.5, 30) }))).toEqual([[0.25, 4.25, 1.2]]);
    expect(south(floorOf({ plate: plate(4.49, 30) }))).toEqual([]);
  });

  it("a degenerate plate (no width or no height) gets nothing", () => {
    expect(wallFronts(floorOf({ plate: [{ x: 0, y: 0 }, { x: 20, y: 0 }, { x: 20, y: 0 }, { x: 0, y: 0 }] }))).toEqual([]);
    expect(wallFronts(floorOf({ plate: [{ x: 0, y: 0 }, { x: 0, y: 0 }, { x: 0, y: 12 }, { x: 0, y: 12 }] }))).toEqual([]);
  });

  it("a plate not starting at the origin works the same, shifted", () => {
    const P: Quad4 = [
      { x: 100, y: -50 },
      { x: 120, y: -50 },
      { x: 120, y: -38 },
      { x: 100, y: -38 },
    ];
    const a = wallFronts(floorOf()).map((f) => pt(f.box.door));
    const b = wallFronts(floorOf({ plate: P })).map((f) => pt({ x: f.box.door.x - 100, y: f.box.door.y + 50 }));
    expect(b).toEqual(a);
  });

  it("slides along in 0.5 m steps past something in the way, then keeps the 0.4 m gap", () => {
    // A junction pad in the south-west corner, 2 m wide: the first front starts with its 0.25 m clearance touching it.
    const pad = { id: "j", corners: [{ x: 0, y: 0 }, { x: 2, y: 0 }, { x: 2, y: 3 }, { x: 0, y: 3 }] as Quad4 };
    expect(south(floorOf({ pads: [pad] }))).toEqual([
      [2.25, 6.25, 1.2],
      [6.65, 10.65, 1.2],
      [11.05, 15.05, 1.2],
      [15.45, 19.45, 1.2],
    ]);
  });

  it("keeps 0.25 m from a junction: touching that margin is fine, 1 cm into it is not", () => {
    const pad = (x0: number) => ({ id: "j", corners: [{ x: x0, y: 0 }, { x: x0 + 3, y: 0 }, { x: x0 + 3, y: 3 }, { x: x0, y: 3 }] as Quad4 });
    expect(south(floorOf({ pads: [pad(4.5)] }))[0]).toEqual([0.25, 4.25, 1.2]);
    expect(south(floorOf({ pads: [pad(4.49)] }))[0]).not.toEqual([0.25, 4.25, 1.2]);
  });

  it("keeps 0.25 m from a corridor beside it: a corridor 1.47 m off the wall lets a full front in, 1.3 m only a shallow one", () => {
    const corridor = (y0: number) => ({ from: "a", to: "b", kind: "walk" as const, corners: [{ x: -5, y: y0 }, { x: 25, y: y0 }, { x: 25, y: y0 + 3 }, { x: -5, y: y0 + 3 }] as Quad4 });
    expect(south(floorOf({ strips: [corridor(1.5)] }))[0]).toEqual([0.25, 4.25, 1.2]);
    // Shallow wall-front: 0.4 m deep, its front edge 0.42 m off the wall.
    const shallow = wallFronts(floorOf({ strips: [corridor(1.3)] })).filter(({ box: b }) => b.facing.y === 1);
    expect(shallow.length).toBe(4);
    for (const { box: b } of shallow) {
      expect(b.depthM).toBe(0.4);
      expect(r3(b.door.y)).toBe(0.42);
      expect(r3(b.corners[2].y)).toBe(0.02);
    }
    // Nothing fits at all when the corridor runs along the wall.
    expect(south(floorOf({ strips: [corridor(0.5)] }))).toEqual([]);
  });

  it("keeps 1.05 m from a flight of stairs (half its width plus the margin)", () => {
    const flight = (y: number) => ({ from: "x", to: "y", kind: "stairs" as const, start: { x: -5, y }, end: { x: 25, y }, dir: "up" as const });
    // Full front's edge at 1.22: exactly 1.05 m to a flight at 2.27 is enough; 0.98 m at 2.2 is not, so it goes shallow (0.42).
    expect(south(floorOf({ flights: [flight(2.27)] }))[0]).toEqual([0.25, 4.25, 1.2]);
    expect(south(floorOf({ flights: [flight(2.2)] }))[0]).toEqual([0.25, 4.25, 0.4]);
    expect(south(floorOf({ flights: [flight(1.4)] }))).toEqual([]);
  });
});

describe("wallFronts: awnings", () => {
  // A row of boxes facing the south wall, 2.2 m off it, across the whole wall.
  const row = (kind: MallBox["kind"]) =>
    shop(kind, [
      { x: 20, y: 2.2 },
      { x: 0, y: 2.2 },
      { x: 0, y: 5.2 },
      { x: 20, y: 5.2 },
    ]);

  it("stores and places hang an awning toward the wall: the fronts below go shallow; lifts and the desk have none", () => {
    // Full front + awning + margin reaches 2.17 m; a store's awning comes down to 1.5 m.
    for (const kind of ["store", "place"] as const) for (const [, , d] of south(floorOf({ boxes: [row(kind)] }))) expect(d).toBe(0.4);
    for (const kind of ["lift", "desk"] as const) for (const [, , d] of south(floorOf({ boxes: [row(kind)] }))) expect(d).toBe(1.2);
    expect(south(floorOf({ boxes: [row("lift")] }))).toHaveLength(4);
  });

  it("a box's own footprint still counts without its awning", () => {
    const low = shop("lift", [
      { x: 20, y: 1.3 },
      { x: 0, y: 1.3 },
      { x: 0, y: 4.3 },
      { x: 20, y: 4.3 },
    ]);
    for (const [, , d] of south(floorOf({ boxes: [low] }))) expect(d).toBe(0.4);
  });

  it("a front's own awning keeps clear of a lift right in front of it", () => {
    // Lift 2.0 m off the wall: the full front's awning (to 1.92 m, plus 0.25 m) would reach it; its footprint (1.47 m) would not.
    const lift = shop("lift", [
      { x: 20, y: 2.0 },
      { x: 0, y: 2.0 },
      { x: 0, y: 5.0 },
      { x: 20, y: 5.0 },
    ]);
    for (const [, , d] of south(floorOf({ boxes: [lift] }))) expect(d).toBe(0.4);
  });

  it("a corner front never cuts into its neighbour round the corner, awnings included", () => {
    // 17.7 m wide: the south wall's last front ends 0.25 m from the east wall, where the east wall's first would start.
    const fs = wallFronts(floorOf({ plate: plate(17.7, 12) }));
    expect(fs.length).toBeGreaterThan(6);
    const withAwning = (b: MallBox): Quad4 => {
      const o = (p: { x: number; y: number }) => ({ x: p.x + b.facing.x * 0.7, y: p.y + b.facing.y * 0.7 });
      return [o(b.corners[0]), o(b.corners[1]), b.corners[2], b.corners[3]];
    };
    for (let i = 0; i < fs.length; i++)
      for (let j = i + 1; j < fs.length; j++) {
        expect(quadsOverlap(fs[i].box.corners, fs[j].box.corners)).toBe(false);
        expect(quadsOverlap(withAwning(fs[i].box), withAwning(fs[j].box))).toBe(false);
      }
    // The east wall's first front had to slide up past the south-east corner front's awning.
    const east = fs.filter(({ box: b }) => b.facing.x === -1);
    expect(east.length).toBeGreaterThan(0);
    expect(east[0].box.corners[0].y).toBeGreaterThan(1.22 + 0.7);
  });
});

describe("wallFronts: the demo mall", () => {
  const r = validateMap(DEMO_MALL);
  if (!r.ok) throw new Error(r.errors.join("; "));
  for (const floor of [1, 2]) {
    it(`floor ${floor}: fronts are numbered in order from 0, named from the floor's place in the list, backs on the plate`, () => {
      const lay = mallLayout(r.map, floor);
      const fs = wallFronts(lay);
      const N = FRONT_NAMES.length;
      fs.forEach((f, k) => {
        expect(f.box.id).toBe(`front:${floor}:${k}`);
        const pick = FRONT_NAMES[(k + (floor - 1) * 7) % N];
        expect([f.box.label, f.theme]).toEqual([pick.name, pick.theme]);
      });
      const [lo, , hi] = lay.plate;
      for (const { box: b } of fs)
        for (const p of [b.corners[2], b.corners[3]]) {
          const gap = Math.min(p.x - lo.x, hi.x - p.x, p.y - lo.y, hi.y - p.y);
          expect(gap).toBeCloseTo(0.02, 6);
        }
    });
  }
});
