// Owns: tests for the storefront look of the preview mall (glass windows, door, awning, goods on display, coloured back wall, a closed restroom front, ceiling lights over the corridors).  Talks to: MallMesh, MallLayout, MapValidator, the demo map.  Must not: touch Lens.
import { describe, expect, it } from "vitest";
import { AWNING_M, DOORWAY_M, FASCIA_M, Face, OUTER_WALL_M, PILLAR_M, RISER_M, mallMesh } from "../Assets/Scripts/core/MallMesh";
import { MallBox, MallFloor, mallLayout } from "../Assets/Scripts/core/MallLayout";
import { validateMap } from "../Assets/Scripts/core/MapValidator";
import { DEMO_MALL } from "../Assets/Scripts/core/maps/demoMall";

// Alex (Dec 5): "the venue doesn't look like a shopping mall at all. There are no stores."
const near = (a: number, b: number) => expect(Math.abs(a - b)).toBeLessThan(1e-6);
const hs = (f: Face) => f.pts.map((p) => p.h);
const xs = (f: Face) => f.pts.map((p) => p.x);
const ys = (f: Face) => f.pts.map((p) => p.y);

/** Door on y = 0 facing -y, 6 m wide, 4 m deep, 3.2 m high. */
const box = (over: Partial<MallBox> = {}): MallBox => ({
  id: "b",
  kind: "store",
  label: "Shop",
  corners: [
    { x: -3, y: 0 },
    { x: 3, y: 0 },
    { x: 3, y: 4 },
    { x: -3, y: 4 },
  ],
  widthM: 6,
  depthM: 4,
  heightM: 3.2,
  door: { x: 0, y: 0 },
  facing: { x: 0, y: -1 },
  ...over,
});
const floorOf = (over: Partial<MallFloor> = {}): MallFloor => ({
  floor: 1,
  plate: [
    { x: -10, y: -10 },
    { x: 10, y: -10 },
    { x: 10, y: 10 },
    { x: -10, y: 10 },
  ],
  strips: [],
  pads: [],
  boxes: [],
  flights: [],
  ...over,
});
const LOW = 3.2 - FASCIA_M;

describe("storefront: windows and door", () => {
  const m = mallMesh(floorOf({ boxes: [box()] }));
  const glass = m.faces.filter((f) => f.tone === "glass");

  it("has a glass shop window on each side of the doorway, on the front, from the window base up to the sign band", () => {
    expect(glass).toHaveLength(2);
    for (const g of glass) {
      for (const p of g.pts) near(p.y, 0);
      near(Math.min(...hs(g)), RISER_M);
      near(Math.max(...hs(g)), LOW);
    }
    const [left, right] = [...glass].sort((a, b) => Math.min(...xs(a)) - Math.min(...xs(b)));
    near(Math.min(...xs(left)), -3 + PILLAR_M);
    near(Math.max(...xs(left)), -DOORWAY_M / 2);
    near(Math.min(...xs(right)), DOORWAY_M / 2);
    near(Math.max(...xs(right)), 3 - PILLAR_M);
  });

  it("keeps the doorway open: nothing in it from the floor to the sign band", () => {
    const inDoor = m.faces.filter(
      (f) => f.pts.every((p) => Math.abs(p.y) < 1e-9) && Math.min(...hs(f)) < LOW - 1e-9 && Math.max(...xs(f)) > -DOORWAY_M / 2 + 1e-9 && Math.min(...xs(f)) < DOORWAY_M / 2 - 1e-9,
    );
    expect(inDoor).toEqual([]);
  });

  it("puts a solid base under each window", () => {
    const base = m.faces.filter((f) => f.tone === "trim" && f.pts.every((p) => Math.abs(p.y) < 1e-9));
    expect(base).toHaveLength(2);
    for (const b of base) {
      near(Math.min(...hs(b)), 0);
      near(Math.max(...hs(b)), RISER_M);
    }
  });

  it("a narrow front still gets a doorway, and no window narrower than 0.3 m", () => {
    const n = mallMesh(floorOf({ boxes: [box({ corners: [{ x: -1.2, y: 0 }, { x: 1.2, y: 0 }, { x: 1.2, y: 2 }, { x: -1.2, y: 2 }], widthM: 2.4, depthM: 2 })] }));
    for (const g of n.faces.filter((f) => f.tone === "glass")) expect(Math.max(...xs(g)) - Math.min(...xs(g))).toBeGreaterThanOrEqual(0.3 - 1e-9);
    const blocks = n.faces.filter((f) => f.pts.every((p) => Math.abs(p.y) < 1e-9) && Math.min(...hs(f)) < 1 && Math.max(...hs(f)) > 1 && Math.min(...xs(f)) < 0 && Math.max(...xs(f)) > 0);
    expect(blocks).toEqual([]);
  });
});

describe("storefront: awning, display, back wall", () => {
  const m = mallMesh(floorOf({ boxes: [box()] }));

  it("hangs a coloured awning over the front: from the sign band, out into the corridor and down", () => {
    const aw = m.faces.filter((f) => f.tone === "awning");
    expect(aw).toHaveLength(1);
    expect(aw[0].boxId).toBe("b");
    const inner = aw[0].pts.filter((p) => Math.abs(p.y) < 1e-9);
    const outer = aw[0].pts.filter((p) => Math.abs(p.y + AWNING_M) < 1e-9);
    expect(inner).toHaveLength(2);
    expect(outer).toHaveLength(2);
    for (const p of inner) near(p.h, LOW);
    for (const p of outer) expect(p.h).toBeLessThan(LOW);
    for (const p of outer) expect(p.h).toBeGreaterThan(2.1);
  });

  it("shows goods behind each window, inside the shop and lower than the window top", () => {
    const goods = m.faces.filter((f) => f.tone === "goods");
    expect(goods.length).toBeGreaterThanOrEqual(2);
    for (const g of goods) {
      expect(g.boxId).toBe("b");
      for (const p of g.pts) {
        expect(p.y).toBeGreaterThan(0);
        expect(p.y).toBeLessThan(1.2);
        expect(Math.abs(p.x)).toBeLessThan(3);
        expect(p.h).toBeLessThan(LOW);
      }
    }
    // Some on each side of the door, none in the doorway.
    expect(goods.some((g) => Math.max(...xs(g)) < -DOORWAY_M / 2)).toBe(true);
    expect(goods.some((g) => Math.min(...xs(g)) > DOORWAY_M / 2)).toBe(true);
    for (const g of goods) expect(Math.max(...xs(g)) <= -DOORWAY_M / 2 + 1e-9 || Math.min(...xs(g)) >= DOORWAY_M / 2 - 1e-9).toBe(true);
  });

  it("a shallow wall-front (0.4 m deep) has no room for a display", () => {
    const s = mallMesh(floorOf({ boxes: [box({ corners: [{ x: -1.2, y: 0 }, { x: 1.2, y: 0 }, { x: 1.2, y: 0.4 }, { x: -1.2, y: 0.4 }], widthM: 2.4, depthM: 0.4, heightM: 3 })] }));
    expect(s.faces.filter((f) => f.tone === "goods")).toEqual([]);
  });

  it("paints the back wall in the shop's colour (tone backwall), the side walls stay plain", () => {
    const back = m.faces.filter((f) => f.tone === "backwall");
    expect(back).toHaveLength(1);
    for (const p of back[0].pts) near(p.y, 4);
    const sides = m.faces.filter((f) => f.tone === "wall" && f.pts.every((p) => Math.abs(Math.abs(p.x) - 3) < 1e-9));
    expect(sides).toHaveLength(2);
  });
});

describe("storefront: the restroom", () => {
  const r = mallMesh(floorOf({ boxes: [box({ kind: "place", label: "Restroom" })] }));

  it("has a closed front with a door (no shop window, no display, no awning)", () => {
    expect(r.faces.filter((f) => f.tone === "glass" || f.tone === "goods" || f.tone === "awning")).toEqual([]);
    const door = r.faces.filter((f) => f.tone === "door");
    expect(door).toHaveLength(1);
    near(Math.min(...hs(door[0])), 0);
    expect(Math.max(...hs(door[0]))).toBeGreaterThan(2);
    expect(Math.max(...hs(door[0]))).toBeLessThan(LOW + 1e-9);
    for (const p of door[0].pts) near(p.y, -0.01);
    // The wall closes the rest of the front up to the sign band.
    const front = r.faces.filter((f) => f.tone === "wall" && f.pts.every((p) => Math.abs(p.y) < 1e-9) && Math.min(...hs(f)) < 1e-9);
    const width = front.reduce((s, f) => s + Math.max(...xs(f)) - Math.min(...xs(f)), 0);
    near(width, 6 - DOORWAY_M);
  });

  it("the wall closes the band above the door up to the sign (no gap)", () => {
    const above = r.faces.filter((f) => f.tone === "wall" && f.pts.every((p) => Math.abs(p.y) < 1e-9) && Math.max(...hs(f)) > LOW - 1e-9 && Math.min(...hs(f)) < 2.2 && Math.min(...xs(f)) < 0 && Math.max(...xs(f)) > 0);
    expect(above.length).toBeGreaterThan(0);
  });
});

describe("corridor ceiling lights", () => {
  const strip = { from: "a", to: "b", kind: "walk" as const, corners: [{ x: 0, y: -1.5 }, { x: 8, y: -1.5 }, { x: 8, y: 1.5 }, { x: 0, y: 1.5 }] as MallFloor["plate"] };
  const m = mallMesh(floorOf({ strips: [strip] }));
  const lights = m.faces.filter((f) => f.tone === "light");

  it("runs a light strip down the middle of each corridor, just under the ceiling", () => {
    expect(lights).toHaveLength(1);
    for (const p of lights[0].pts) {
      expect(p.h).toBeLessThan(OUTER_WALL_M);
      expect(p.h).toBeGreaterThan(OUTER_WALL_M - 0.1);
      expect(p.x).toBeGreaterThanOrEqual(0);
      expect(p.x).toBeLessThanOrEqual(8);
      expect(Math.abs(p.y)).toBeLessThan(0.5);
    }
    expect(lights[0].boxId).toBeUndefined();
  });

  it("faces down (wound the other way from the floor), so it shows from below", () => {
    const [a, b, c] = lights[0].pts;
    const n = (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
    const [sa, sb, sc] = strip.corners;
    const ns = (sb.x - sa.x) * (sc.y - sa.y) - (sb.y - sa.y) * (sc.x - sa.x);
    expect(Math.sign(n)).toBe(-Math.sign(ns));
  });

  it("on the demo mall, every light is wound like the ceiling (both one-sided: a light wound like the floor is culled from below)", () => {
    const rr = validateMap(DEMO_MALL);
    if (!rr.ok) throw new Error(rr.errors.join("; "));
    const sgn = (f: Face) => {
      const [a, b, c] = f.pts;
      return Math.sign((b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x));
    };
    for (const floor of [1, 2]) {
      const mm = mallMesh(mallLayout(rr.map, floor));
      const ceil = mm.faces.find((f) => f.tone === "ceiling")!;
      const ls = mm.faces.filter((f) => f.tone === "light");
      expect(ls.length).toBeGreaterThan(0);
      for (const l of ls) expect(sgn(l)).toBe(sgn(ceil));
    }
  });

  it("stairs and ramp strips get no light strip of their own", () => {
    const s = mallMesh(floorOf({ strips: [{ ...strip, kind: "stairs" as const }] }));
    expect(s.faces.filter((f) => f.tone === "light")).toEqual([]);
  });
});

describe("the demo mall reads as a mall", () => {
  const r = validateMap(DEMO_MALL);
  if (!r.ok) throw new Error(r.errors.join("; "));
  for (const floor of [1, 2]) {
    it(`floor ${floor}: every store has windows and an awning; every face stays inside the plate and under 4 m`, () => {
      const lay = mallLayout(r.map, floor);
      const m = mallMesh(lay);
      for (const b of lay.boxes.filter((x) => x.kind === "store")) {
        expect(m.faces.some((f) => f.boxId === b.id && f.tone === "glass")).toBe(true);
        expect(m.faces.some((f) => f.boxId === b.id && f.tone === "awning")).toBe(true);
      }
      const [lo, , hi] = lay.plate;
      for (const f of m.faces)
        for (const p of f.pts) {
          expect(p.x).toBeGreaterThanOrEqual(lo.x - 1e-9);
          expect(p.x).toBeLessThanOrEqual(hi.x + 1e-9);
          expect(p.y).toBeGreaterThanOrEqual(lo.y - 1e-9);
          expect(p.y).toBeLessThanOrEqual(hi.y + 1e-9);
          expect(p.h).toBeLessThan(4);
        }
      expect(m.faces.filter((f) => f.tone === "light").length).toBeGreaterThan(2);
    });
  }
});
