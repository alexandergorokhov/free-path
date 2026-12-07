// Owns: tests for MallMesh (MallLayout shapes → faces and name signs, plan metres + height).  Talks to: MallMesh, MallLayout, MapValidator, the demo map.  Must not: touch Lens.
import { describe, expect, it } from "vitest";
import { FASCIA_M, Face, MallSign, OUTER_WALL_M, PILLAR_M, mallMesh } from "../Assets/Scripts/core/MallMesh";
import { MallBox, MallFloor, mallLayout } from "../Assets/Scripts/core/MallLayout";
import { validateMap } from "../Assets/Scripts/core/MapValidator";
import { DEMO_MALL } from "../Assets/Scripts/core/maps/demoMall";
import { PlanXY } from "../Assets/Scripts/core/PlanFrame";

const demo = () => {
  const r = validateMap(DEMO_MALL);
  if (!r.ok) throw new Error(r.errors.join("; "));
  return r.map;
};
const near = (a: number, b: number) => expect(Math.abs(a - b)).toBeLessThan(1e-6);
const near0 = (a: PlanXY, b: PlanXY) => Math.abs(a.x - b.x) < 1e-9 && Math.abs(a.y - b.y) < 1e-9;
const sub = (a: PlanXY, b: PlanXY) => ({ x: a.x - b.x, y: a.y - b.y });
const dot = (a: PlanXY, b: PlanXY) => a.x * b.x + a.y * b.y;
const cross = (a: PlanXY, b: PlanXY) => a.x * b.y - a.y * b.x;

const box = (over: Partial<MallBox> = {}): MallBox => ({
  id: "b",
  kind: "store",
  label: "Shop",
  // Door on y = 0 facing -y (toward a corridor below), box goes back to y = 4.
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
/** Faces that are vertical and lie on the line y = 0 (the front of `box()`). */
const frontFaces = (faces: Face[]) => faces.filter((f) => f.pts.every((p) => Math.abs(p.y) < 1e-9));

describe("mallMesh: floor", () => {
  it("draws the plate lowest, then corridor strips and pads, each as one flat face", () => {
    const strip = { from: "a", to: "b", kind: "walk" as const, corners: [{ x: 0, y: -1 }, { x: 0, y: 1 }, { x: 5, y: 1 }, { x: 5, y: -1 }] as MallFloor["plate"] };
    const pad = { id: "a", corners: [{ x: -1, y: -1 }, { x: 1, y: -1 }, { x: 1, y: 1 }, { x: -1, y: 1 }] as MallFloor["plate"] };
    const m = mallMesh(floorOf({ strips: [strip], pads: [pad] }));
    const plate = m.faces.filter((f) => f.tone === "plate");
    const corr = m.faces.filter((f) => f.tone === "corridor");
    expect(plate).toHaveLength(1);
    expect(corr).toHaveLength(2);
    const ph = plate[0].pts[0].h;
    for (const f of [...plate, ...corr]) for (const p of f.pts) near(p.h, f.pts[0].h);
    for (const f of corr) expect(f.pts[0].h).toBeGreaterThan(ph);
    expect(ph).toBeGreaterThan(0);
    // Below the route thread (2 cm).
    for (const f of corr) expect(f.pts[0].h).toBeLessThan(0.02);
    expect(corr[0].pts.map((p) => ({ x: p.x, y: p.y }))).toEqual(strip.corners);
  });

  it("colours stairs and ramp strips by their kind", () => {
    const c = [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 1, y: 1 }, { x: 0, y: 1 }] as MallFloor["plate"];
    const m = mallMesh(floorOf({ strips: [{ from: "a", to: "b", kind: "stairs", corners: c }, { from: "b", to: "c", kind: "ramp", corners: c }] }));
    expect(m.faces.map((f) => f.tone).filter((t) => t !== "outer" && t !== "ceiling").sort()).toEqual(["plate", "ramp", "stairs"]);
  });

  it("marks a flight leaving the floor with a flat face from start to end", () => {
    const m = mallMesh(floorOf({ flights: [{ from: "a", to: "b", kind: "escalator", start: { x: 0, y: 0 }, end: { x: 0, y: 5 }, dir: "up" }] }));
    const f = m.faces.filter((x) => x.tone === "flight");
    expect(f).toHaveLength(1);
    const ys = f[0].pts.map((p) => p.y);
    near(Math.min(...ys), 0);
    near(Math.max(...ys), 5);
    const xs = f[0].pts.map((p) => p.x);
    expect(Math.max(...xs) - Math.min(...xs)).toBeGreaterThan(1);
    expect(Math.max(...xs) - Math.min(...xs)).toBeLessThan(3);
    expect(f[0].pts[0].h).toBeGreaterThan(m.faces.find((x) => x.tone === "plate")!.pts[0].h);
  });

  it("a slanted flight: exact corners, 1.6 m wide, centred on the line", () => {
    const m = mallMesh(floorOf({ flights: [{ from: "a", to: "b", kind: "stairs", start: { x: 1, y: 2 }, end: { x: 4, y: 6 }, dir: "down" }] }));
    const f = m.faces.find((x) => x.tone === "flight")!;
    const want = [
      { x: 1.64, y: 1.52 },
      { x: 0.36, y: 2.48 },
      { x: 3.36, y: 6.48 },
      { x: 4.64, y: 5.52 },
    ];
    f.pts.forEach((p, i) => {
      near(p.x, want[i].x);
      near(p.y, want[i].y);
    });
  });

  it("an empty floor has only its plate, its outer walls, its ceiling and no signs", () => {
    const m = mallMesh(floorOf());
    expect(m.faces.map((f) => f.tone).sort()).toEqual(["ceiling", "outer", "outer", "outer", "outer", "plate"]);
    expect(m.signs).toEqual([]);
  });

  it("rings the plate with outer walls from the floor up to OUTER_WALL_M, one along each plate edge", () => {
    const m = mallMesh(floorOf());
    const outer = m.faces.filter((f) => f.tone === "outer");
    expect(OUTER_WALL_M).toBeGreaterThan(3);
    expect(OUTER_WALL_M).toBeLessThan(4);
    const plate = floorOf().plate;
    const edges = plate.map((a, i) => [a, plate[(i + 1) % 4]]);
    for (const [a, b] of edges) {
      const f = outer.find((o) => near0(o.pts[0], a) && near0(o.pts[1], b));
      expect(f).toBeDefined();
      expect(f!.pts.map((p) => p.h)).toEqual([0, 0, OUTER_WALL_M, OUTER_WALL_M]);
      expect(near0(f!.pts[2], b) && near0(f!.pts[3], a)).toBe(true);
      expect(f!.boxId).toBeUndefined();
    }
  });

  it("closes the top with one ceiling over the plate at OUTER_WALL_M, its corners in the plate's reverse order (it faces down)", () => {
    const m = mallMesh(floorOf());
    const c = m.faces.filter((f) => f.tone === "ceiling");
    expect(c).toHaveLength(1);
    const plate = floorOf().plate;
    const want = [plate[3], plate[2], plate[1], plate[0]];
    c[0].pts.forEach((p, i) => {
      expect(near0(p, want[i])).toBe(true);
      expect(p.h).toBe(OUTER_WALL_M);
    });
  });

  it("a floor with no plate (nothing on it) gets no outer walls or ceiling", () => {
    const z = { x: 0, y: 0 };
    const m = mallMesh(floorOf({ plate: [z, z, z, z] }));
    expect(m.faces.filter((f) => f.tone === "outer" || f.tone === "ceiling")).toEqual([]);
  });
});

describe("mallMesh: storefronts", () => {
  const m = mallMesh(floorOf({ boxes: [box()] }));

  it("walls the back and sides from the floor to the roof, and puts a roof on", () => {
    const front = frontFaces(m.faces);
    const walls = m.faces.filter((f) => f.tone === "wall" && !front.includes(f));
    // left and right (the pillars are on the front); the back wall is "backwall" (the shop's colour)
    expect(walls).toHaveLength(2);
    walls.push(...m.faces.filter((f) => f.tone === "backwall"));
    expect(walls).toHaveLength(3);
    for (const w of walls) {
      expect(Math.min(...w.pts.map((p) => p.h))).toBe(0);
      near(Math.max(...w.pts.map((p) => p.h)), 3.2);
    }
    const roof = m.faces.filter((f) => f.tone === "roof");
    expect(roof).toHaveLength(1);
    for (const p of roof[0].pts) near(p.h, 3.2);
  });

  it("leaves the door open: a fascia above it and two thin pillars at the ends (windows and their bases are glass and trim)", () => {
    const front = frontFaces(m.faces);
    const fascia = front.filter((f) => f.tone === "fascia");
    expect(fascia).toHaveLength(1);
    near(Math.min(...fascia[0].pts.map((p) => p.h)), 3.2 - FASCIA_M);
    near(Math.max(...fascia[0].pts.map((p) => p.h)), 3.2);
    expect(Math.min(...fascia[0].pts.map((p) => p.x))).toBe(-3);
    expect(Math.max(...fascia[0].pts.map((p) => p.x))).toBe(3);
    const pillars = front.filter((f) => f.tone === "wall");
    expect(pillars).toHaveLength(2);
    for (const p of pillars) {
      const xs = p.pts.map((q) => q.x);
      near(Math.max(...xs) - Math.min(...xs), PILLAR_M);
      near(Math.max(...p.pts.map((q) => q.h)), 3.2 - FASCIA_M);
    }
    // Nothing in the doorway at waist height.
    const blocks = front.filter((f) => f.pts.some((p) => p.h <= 1) && f.pts.some((p) => p.h >= 1) && Math.min(...f.pts.map((p) => p.x)) <= 0 && Math.max(...f.pts.map((p) => p.x)) >= 0);
    expect(blocks).toEqual([]);
  });

  it("works for any orientation: the fascia sits on the front edge", () => {
    const b = box({
      corners: [
        { x: 0, y: 3 },
        { x: 0, y: -3 },
        { x: 4, y: -3 },
        { x: 4, y: 3 },
      ],
      door: { x: 0, y: 0 },
      facing: { x: -1, y: 0 },
    });
    const f = mallMesh(floorOf({ boxes: [b] })).faces.find((x) => x.tone === "fascia")!;
    for (const p of f.pts) near(p.x, 0);
  });

  it("hangs a name sign just in front of the fascia, facing the corridor", () => {
    expect(m.signs).toHaveLength(1);
    const s: MallSign = m.signs[0];
    expect(s).toMatchObject({ id: "b", label: "Shop", kind: "store", facing: { x: 0, y: -1 } });
    const out = dot(sub(s.at, { x: 0, y: 0 }), { x: 0, y: -1 });
    expect(out).toBeGreaterThan(0);
    expect(out).toBeLessThan(0.1);
    near(cross(sub(s.at, { x: 0, y: 0 }), { x: 0, y: -1 }), 0);
    expect(s.at.h).toBeGreaterThan(3.2 - FASCIA_M);
    expect(s.at.h).toBeLessThan(3.2);
  });

  it("a slanted storefront: pillars measured along the front, sign out along its facing, mid-fascia", () => {
    const b = box({
      corners: [
        { x: 1, y: 1 },
        { x: 4, y: 5 },
        { x: 2.4, y: 6.2 },
        { x: -0.6, y: 2.2 },
      ],
      widthM: 5,
      depthM: 2,
      door: { x: 2.5, y: 3 },
      facing: { x: 0.8, y: -0.6 },
    });
    const s = mallMesh(floorOf({ boxes: [b] }));
    const pillars = s.faces.filter((f) => f.tone === "wall" && f.pts[2].h < 3.2);
    expect(pillars).toHaveLength(2);
    const ends = pillars.map((p) => [p.pts[0], p.pts[1]]);
    near(ends[0][0].x, 1);
    near(ends[0][0].y, 1);
    near(ends[0][1].x, 1.15);
    near(ends[0][1].y, 1.2);
    near(ends[1][0].x, 3.85);
    near(ends[1][0].y, 4.8);
    near(ends[1][1].x, 4);
    near(ends[1][1].y, 5);
    const sign = s.signs[0];
    near(sign.at.x, 2.524);
    near(sign.at.y, 2.982);
    near(sign.at.h, 3.2 - FASCIA_M / 2);
  });

  it("a place (restroom, store, coffee) is built like a store", () => {
    const p = mallMesh(floorOf({ boxes: [box({ kind: "place" })] }));
    expect(p.faces.map((f) => f.tone).sort()).toEqual(m.faces.map((f) => f.tone).sort());
    expect(p.signs[0].kind).toBe("place");
  });
});

describe("mallMesh: lifts and the desk", () => {
  it("a lift is a closed shaft with lift doors on its front", () => {
    const m = mallMesh(floorOf({ boxes: [box({ kind: "lift", label: "Lift", heightM: 3.4 })] }));
    const doors = m.faces.filter((f) => f.tone === "lift");
    expect(doors).toHaveLength(1);
    for (const p of doors[0].pts) near(p.y, 0);
    expect(Math.min(...doors[0].pts.map((p) => p.h))).toBe(0);
    near(Math.max(...doors[0].pts.map((p) => p.h)), 3.4);
    expect(m.faces.filter((f) => f.tone === "wall")).toHaveLength(3);
    expect(m.faces.filter((f) => f.tone === "roof")).toHaveLength(1);
    expect(m.faces.filter((f) => f.tone === "fascia")).toEqual([]);
    expect(m.signs).toHaveLength(1);
    // Over the doors at the same height rule as a store's sign (mid sign band under the top).
    near(m.signs[0].at.h, 3.4 - FASCIA_M / 2);
  });

  it("a lift's sign says it is a lift and where it goes, over its door side", () => {
    const lift = (over: Partial<MallBox>) => mallMesh(floorOf({ boxes: [box({ kind: "lift", label: "Lift", heightM: 3.4, ...over })] })).signs[0];
    expect(lift({ toFloors: [2] }).label).toBe("Lift · to floor 2");
    expect(lift({ label: "East lift", toFloors: [1] }).label).toBe("East lift · to floor 1");
    expect(lift({ toFloors: [1, 3] }).label).toBe("Lift · to floors 1, 3");
    expect(lift({ label: "A", toFloors: [2] }).label).toBe("Lift A · to floor 2");
    expect(lift({ label: "LIFT 2" }).label).toBe("LIFT 2");
    expect(lift({ toFloors: [] }).label).toBe("Lift");
    const s = lift({ toFloors: [2] });
    expect(s.kind).toBe("lift");
    // On the door side, a little out in front of the doors, facing the corridor.
    near(s.at.x, 0);
    expect(s.at.y).toBeLessThan(0);
    expect(s.at.y).toBeGreaterThan(-0.1);
    expect(s.facing).toEqual({ x: 0, y: -1 });
  });

  it("only lifts get the floors: a store keeps its plain name", () => {
    const m = mallMesh(floorOf({ boxes: [box({ label: "Shop", toFloors: [2] })] }));
    expect(m.signs[0].label).toBe("Shop");
    near(m.signs[0].at.h, 3.2 - FASCIA_M / 2);
  });

  it("the desk is a closed counter with its sign above it", () => {
    const m = mallMesh(floorOf({ boxes: [box({ kind: "desk", label: "Information desk", heightM: 1.1 })] }));
    const desk = m.faces.filter((f) => f.tone === "desk");
    // four sides and the top
    expect(desk).toHaveLength(5);
    expect(m.faces.filter((f) => f.tone !== "desk" && f.tone !== "plate" && f.tone !== "outer" && f.tone !== "ceiling")).toEqual([]);
    expect(m.signs[0].at.h).toBeGreaterThan(1.1);
    expect(m.signs[0].at.h).toBeLessThan(2.5);
  });
});

describe("mallMesh: the demo mall", () => {
  const map = demo();
  const f1 = mallMesh(mallLayout(map, 1));
  const f2 = mallMesh(mallLayout(map, 2));

  it("signs each floor with its own store names", () => {
    const n1 = f1.signs.map((s) => s.label);
    const n2 = f2.signs.map((s) => s.label);
    expect(n1).toEqual(expect.arrayContaining(["Northwind Outdoor", "Page Turner Books", "Restroom", "Store", "Information desk", "Lift · to floor 2", "East lift · to floor 2"]));
    expect(n2).toEqual(expect.arrayContaining(["Golden Crust Bakery", "Coffee", "Aurora Beauty", "Lift · to floor 1", "East lift · to floor 1"]));
    expect(n2).not.toContain("Northwind Outdoor");
    expect(n1).not.toContain("Coffee");
  });

  it("keeps every face inside the floor plate and below 4 m", () => {
    for (const [mesh, lay] of [
      [f1, mallLayout(map, 1)],
      [f2, mallLayout(map, 2)],
    ] as const) {
      const [lo, , hi] = lay.plate;
      for (const f of mesh.faces)
        for (const p of f.pts) {
          expect(p.x).toBeGreaterThanOrEqual(lo.x - 1e-9);
          expect(p.x).toBeLessThanOrEqual(hi.x + 1e-9);
          expect(p.y).toBeGreaterThanOrEqual(lo.y - 1e-9);
          expect(p.y).toBeLessThanOrEqual(hi.y + 1e-9);
          expect(p.h).toBeGreaterThanOrEqual(0);
          expect(p.h).toBeLessThan(4);
        }
    }
  }, 30000); // Heavy (both floors, every face): it timed out at 5 s with the whole suite running.

  it("is the same every time", () => {
    expect(mallMesh(mallLayout(map, 1))).toEqual(f1);
  });

  it("tags every storefront, lift and desk face with its box (so each shop can get its own colour), and nothing else", () => {
    const lay = mallLayout(map, 1);
    const ids = new Set(lay.boxes.map((b) => b.id));
    const boxTones = new Set(["wall", "roof", "fascia", "lift", "desk", "glass", "trim", "awning", "goods", "backwall", "door"]);
    for (const f of f1.faces) {
      if (boxTones.has(f.tone)) expect(ids.has(f.boxId ?? "")).toBe(true);
      else expect(f.boxId).toBeUndefined();
    }
    for (const b of lay.boxes) expect(f1.faces.some((f) => f.boxId === b.id)).toBe(true);
    const fascia = f1.faces.filter((f) => f.tone === "fascia");
    expect(new Set(fascia.map((f) => f.boxId)).size).toBe(fascia.length);
  });
});
