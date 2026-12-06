// Owns: exact-geometry tests for MallMesh (window / doorway split, trim and glass heights, awning slope, goods on display, the restroom front, corridor lights, sign heights, flat-layer heights) plus edge cases of LiftGlass and SignShown, written to pin what the broader tests leave loose.  Talks to: MallMesh, MallLayout, MapValidator, the demo map, LiftGlass, SignShown.  Must not: touch Lens.
import { describe, expect, it } from "vitest";
import { AWNING_M, DOORWAY_M, FASCIA_M, Face, OUTER_WALL_M, PILLAR_M, RISER_M, mallMesh } from "../Assets/Scripts/core/MallMesh";
import { MallBox, MallFloor, MallStrip, Quad4, mallLayout } from "../Assets/Scripts/core/MallLayout";
import { validateMap } from "../Assets/Scripts/core/MapValidator";
import { DEMO_MALL } from "../Assets/Scripts/core/maps/demoMall";
import { liftAround, LIFT_NEAR_M } from "../Assets/Scripts/core/LiftGlass";
import { signShown } from "../Assets/Scripts/core/SignShown";

type V3 = [number, number, number];
const EPS = 1e-6;
/** Every point of `f` matches `want` (x, y, h) in order. */
const pts = (f: Face | undefined, want: V3[]) => {
  expect(f).toBeDefined();
  expect(f!.pts).toHaveLength(4);
  f!.pts.forEach((p, i) => {
    expect(Math.abs(p.x - want[i][0]), `pt ${i} x ${p.x} vs ${want[i][0]}`).toBeLessThan(EPS);
    expect(Math.abs(p.y - want[i][1]), `pt ${i} y ${p.y} vs ${want[i][1]}`).toBeLessThan(EPS);
    expect(Math.abs(p.h - want[i][2]), `pt ${i} h ${p.h} vs ${want[i][2]}`).toBeLessThan(EPS);
  });
};
/** An upright face from plan a to plan b, h0 to h1. */
const up = (a: [number, number], b: [number, number], h0: number, h1: number): V3[] => [
  [a[0], a[1], h0],
  [b[0], b[1], h0],
  [b[0], b[1], h1],
  [a[0], a[1], h1],
];
const flatAt = (q: [number, number][], h: number): V3[] => q.map(([x, y]) => [x, y, h] as V3);

/** 6 m wide, 4 m deep, 3.2 m tall store: front on y = 0 from x = -3 to 3, facing -y. */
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
/** A store `w` m wide centred on x = 0 (front y = 0, facing -y). */
const wide = (w: number, over: Partial<MallBox> = {}): MallBox =>
  box({
    corners: [
      { x: -w / 2, y: 0 },
      { x: w / 2, y: 0 },
      { x: w / 2, y: 4 },
      { x: -w / 2, y: 4 },
    ],
    widthM: w,
    ...over,
  });
const PLATE: Quad4 = [
  { x: -10, y: -10 },
  { x: 10, y: -10 },
  { x: 10, y: 10 },
  { x: -10, y: 10 },
];
const floorOf = (over: Partial<MallFloor> = {}): MallFloor => ({ floor: 1, plate: PLATE, strips: [], pads: [], boxes: [], flights: [], ...over });
const boxFacesOf = (b: MallBox): Face[] => mallMesh(floorOf({ boxes: [b] })).faces.filter((f) => f.boxId === b.id);
const tones = (fs: Face[]) => fs.map((f) => f.tone);
const ofTone = (fs: Face[], t: Face["tone"]) => fs.filter((f) => f.tone === t);
const xSpan = (f: Face) => [Math.min(...f.pts.map((p) => p.x)), Math.max(...f.pts.map((p) => p.x))];

describe("mallMesh exact: a store front", () => {
  const fs = boxFacesOf(box());

  it("lays the faces out in order: shell, pillars, two windows with goods, then the awning", () => {
    const goods5 = ["goods", "goods", "goods", "goods", "goods"];
    const win = ["trim", "glass", ...goods5, ...goods5, ...goods5];
    expect(tones(fs)).toEqual(["backwall", "wall", "wall", "roof", "fascia", "wall", "wall", ...win, ...win, "awning"]);
    for (const f of fs) expect(f.boxId).toBe("b");
  });

  it("shell: back wall, two side walls, the roof and the fascia band at exact corners", () => {
    pts(fs[0], up([-3, 4], [3, 4], 0, 3.2));
    pts(fs[1], up([-3, 0], [-3, 4], 0, 3.2));
    pts(fs[2], up([3, 0], [3, 4], 0, 3.2));
    pts(fs[3], flatAt([[-3, 0], [3, 0], [3, 4], [-3, 4]], 3.2));
    pts(fs[4], up([-3, 0], [3, 0], 3.2 - FASCIA_M, 3.2));
  });

  it("pillars are PILLAR_M wide at each end, up to the fascia", () => {
    pts(fs[5], up([-3, 0], [-3 + PILLAR_M, 0], 0, 2.5));
    pts(fs[6], up([3 - PILLAR_M, 0], [3, 0], 0, 2.5));
  });

  it("each window: a trim base up to RISER_M and glass from there to the fascia, either side of a DOORWAY_M doorway", () => {
    const half = DOORWAY_M / 2;
    pts(fs[7], up([-2.75, 0], [-half, 0], 0, RISER_M));
    pts(fs[8], up([-2.75, 0], [-half, 0], RISER_M, 2.5));
    pts(fs[24], up([half, 0], [2.75, 0], 0, RISER_M));
    pts(fs[25], up([half, 0], [2.75, 0], RISER_M, 2.5));
  });

  it("three goods blocks per window, evenly spread, 0.35 m behind the glass, 0.3 deep, 0.35 wide, heights 0.5 / 0.75 / 0.6", () => {
    const blocks = [9, 14, 19, 26, 31, 36];
    const mids = [-2.408333333, -1.725, -1.041666667, 1.041666667, 1.725, 2.408333333];
    const hs = [0.5, 0.75, 0.6, 0.5, 0.75, 0.6];
    blocks.forEach((s, k) => {
      const m = mids[k];
      const h = hs[k];
      const q: [number, number][] = [
        [m - 0.175, 0.35],
        [m + 0.175, 0.35],
        [m + 0.175, 0.65],
        [m - 0.175, 0.65],
      ];
      pts(fs[s], up(q[0], q[1], 0, h));
      pts(fs[s + 1], up(q[1], q[2], 0, h));
      pts(fs[s + 2], up(q[2], q[3], 0, h));
      pts(fs[s + 3], up(q[3], q[0], 0, h));
      pts(fs[s + 4], flatAt(q, h));
    });
  });

  it("the awning leaves the top of the windows and slopes AWNING_M out and 0.35 m down", () => {
    pts(fs[41], [
      [-3, 0, 2.5],
      [3, 0, 2.5],
      [3, -AWNING_M, 2.15],
      [-3, -AWNING_M, 2.15],
    ]);
  });

  it("the awning goes out along the facing, whatever it is", () => {
    const b = box({
      corners: [
        { x: 0, y: 3 },
        { x: 0, y: -3 },
        { x: 4, y: -3 },
        { x: 4, y: 3 },
      ],
      facing: { x: -1, y: 0 },
    });
    pts(ofTone(boxFacesOf(b), "awning")[0], [
      [0, 3, 2.5],
      [0, -3, 2.5],
      [-AWNING_M, -3, 2.15],
      [-AWNING_M, 3, 2.15],
    ]);
  });
});

describe("mallMesh exact: awning drop keeps its low edge above head height", () => {
  const awn = (H: number) => ofTone(boxFacesOf(box({ heightM: H })), "awning")[0];
  it("a 2.9 m store: low 2.2 m, drops only 0.1 m to 2.1", () => {
    pts(awn(2.9), [
      [-3, 0, 2.2],
      [3, 0, 2.2],
      [3, -AWNING_M, 2.1],
      [-3, -AWNING_M, 2.1],
    ]);
  });
  it("a 2.8 m store: low at 2.1 m, flat", () => {
    const a = awn(2.8);
    for (const p of a.pts) expect(Math.abs(p.h - 2.1)).toBeLessThan(EPS);
  });
  it("a 2.6 m store: low under head height, still flat (never rises)", () => {
    const a = awn(2.6);
    for (const p of a.pts) expect(Math.abs(p.h - 1.9)).toBeLessThan(EPS);
  });
  it("a tall 4 m store: drop capped at 0.35 m", () => {
    const a = awn(4);
    expect(a.pts[0].h - a.pts[3].h).toBeCloseTo(0.35, 9);
  });
});

describe("mallMesh exact: narrow fronts squeeze the doorway, then the windows", () => {
  it("a 2.5 m front still gets the full 1.4 m doorway and two 0.3 m windows", () => {
    const fs = boxFacesOf(wide(2.5));
    const g = ofTone(fs, "glass");
    expect(g).toHaveLength(2);
    pts(g[0], up([-1, 0], [-0.7, 0], RISER_M, 2.5));
    pts(g[1], up([0.7, 0], [1, 0], RISER_M, 2.5));
    // 0.3 m windows hold no goods (a slot is 0.6 m).
    expect(ofTone(fs, "goods")).toEqual([]);
  });

  it("a 2.0 m front narrows the doorway to 0.9 m to keep 0.3 m windows", () => {
    const g = ofTone(boxFacesOf(wide(2)), "glass");
    expect(g).toHaveLength(2);
    pts(g[0], up([-0.75, 0], [-0.45, 0], RISER_M, 2.5));
    pts(g[1], up([0.45, 0], [0.75, 0], RISER_M, 2.5));
  });

  it("a 1.8 m front: the doorway stays 0.9 m and the 0.2 m gaps are wall, not glass", () => {
    const fs = boxFacesOf(wide(1.8));
    expect(ofTone(fs, "glass")).toEqual([]);
    expect(ofTone(fs, "trim")).toEqual([]);
    const walls = ofTone(fs, "wall").filter((f) => f.pts.every((p) => Math.abs(p.y) < EPS));
    expect(walls).toHaveLength(4);
    pts(walls[2], up([-0.65, 0], [-0.45, 0], 0, 2.5));
    pts(walls[3], up([0.45, 0], [0.65, 0], 0, 2.5));
    // Doorway (|x| < 0.45) stays open below the fascia.
    for (const w of walls) expect(xSpan(w)[1] <= -0.45 + EPS || xSpan(w)[0] >= 0.45 - EPS).toBe(true);
  });

  it("a 1.4 m front: pillars meet the doorway, no gap face at all", () => {
    const fs = boxFacesOf(wide(1.4));
    const front = ofTone(fs, "wall").filter((f) => f.pts.every((p) => Math.abs(p.y) < EPS));
    expect(front).toHaveLength(2);
  });

  it("a 1.2 m front: the doorway overlaps the pillars, still no extra wall", () => {
    const fs = boxFacesOf(wide(1.2));
    const front = ofTone(fs, "wall").filter((f) => f.pts.every((p) => Math.abs(p.y) < EPS));
    expect(front).toHaveLength(2);
    expect(ofTone(fs, "glass")).toEqual([]);
  });
});

describe("mallMesh exact: goods on display", () => {
  it("a 0.6 m window holds exactly one block, centred", () => {
    // 3.1 m wide: windows 0.25..0.85 and 2.25..2.85 along the front.
    const g = ofTone(boxFacesOf(wide(3.1)), "goods");
    expect(g).toHaveLength(10);
    const top = g[4];
    pts(top, flatAt([[-1.55 + 0.55 - 0.175, 0.35], [-1.55 + 0.55 + 0.175, 0.35], [-1.55 + 0.55 + 0.175, 0.65], [-1.55 + 0.55 - 0.175, 0.65]], 0.5));
  });

  it("a 1.2 m window holds two blocks (0.5 and 0.75 tall) at its quarter points", () => {
    // 4.3 m wide: windows 0.25..1.45 along the front (x -1.9..-0.7).
    const g = ofTone(boxFacesOf(wide(4.3)), "goods");
    expect(g).toHaveLength(20);
    pts(g[4], flatAt([[-1.6 - 0.175, 0.35], [-1.6 + 0.175, 0.35], [-1.6 + 0.175, 0.65], [-1.6 - 0.175, 0.65]], 0.5));
    pts(g[9], flatAt([[-1.0 - 0.175, 0.35], [-1.0 + 0.175, 0.35], [-1.0 + 0.175, 0.65], [-1.0 - 0.175, 0.65]], 0.75));
  });

  it("never more than three blocks, however wide the window", () => {
    expect(ofTone(boxFacesOf(wide(12)), "goods")).toHaveLength(30);
  });

  it("goods stand behind the glass on the inside of the shop, whatever way it faces", () => {
    const b = box({
      corners: [
        { x: 0, y: 3 },
        { x: 0, y: -3 },
        { x: 4, y: -3 },
        { x: 4, y: 3 },
      ],
      facing: { x: -1, y: 0 },
    });
    const g = ofTone(boxFacesOf(b), "goods");
    expect(g).toHaveLength(30);
    for (const f of g) for (const p of f.pts) {
      expect(p.x).toBeGreaterThanOrEqual(0.35 - EPS);
      expect(p.x).toBeLessThanOrEqual(0.65 + EPS);
    }
  });

  it("a shallow shop (under 1 m deep) shows no goods; exactly 1 m does", () => {
    expect(ofTone(boxFacesOf(box({ depthM: 0.99 })), "goods")).toEqual([]);
    expect(ofTone(boxFacesOf(box({ depthM: 1 })), "goods")).toHaveLength(30);
  });

  it("goods stay 0.1 m under the top of a low window", () => {
    // 1.3 m tall: windows top out at 0.6 m, so all goods are 0.5 m.
    const g = ofTone(boxFacesOf(box({ heightM: 1.3 })), "goods");
    expect(g).toHaveLength(30);
    for (let i = 4; i < g.length; i += 5) for (const p of g[i].pts) expect(p.h).toBeCloseTo(0.5, 9);
    const g2 = ofTone(boxFacesOf(box({ heightM: 1.25 })), "goods");
    for (let i = 4; i < g2.length; i += 5) for (const p of g2[i].pts) expect(p.h).toBeCloseTo(0.45, 9);
  });
});

describe("mallMesh exact: the restroom front", () => {
  const rest = (over: Partial<MallBox> = {}) => boxFacesOf(box({ kind: "place", label: "Restroom", ...over }));

  it("is closed: walls either side of a door set 1 cm out, and a wall band over the door up to the sign", () => {
    const fs = rest();
    expect(tones(fs)).toEqual(["backwall", "wall", "wall", "roof", "fascia", "wall", "wall", "door", "wall"]);
    pts(fs[5], up([-3, 0], [-0.7, 0], 0, 2.5));
    pts(fs[6], up([0.7, 0], [3, 0], 0, 2.5));
    pts(fs[7], up([-0.7, -0.01], [0.7, -0.01], 0, 2.1));
    pts(fs[8], up([-0.7, 0], [0.7, 0], 2.1, 2.5));
  });

  it("a low restroom front: the door reaches the fascia and needs no band over it", () => {
    const fs = rest({ heightM: 2.6 });
    expect(tones(fs)).toEqual(["backwall", "wall", "wall", "roof", "fascia", "wall", "wall", "door"]);
    pts(fs[7], up([-0.7, -0.01], [0.7, -0.01], 0, 1.9));
  });

  it("a front exactly door-high: no band either", () => {
    expect(tones(rest({ heightM: 2.8 }))).not.toContain("glass");
    expect(rest({ heightM: 2.8 })).toHaveLength(8);
  });

  it("the door steps out along the facing", () => {
    const b = { kind: "place" as const, label: "Toilets", corners: [{ x: 0, y: 3 }, { x: 0, y: -3 }, { x: 4, y: -3 }, { x: 4, y: 3 }] as Quad4, facing: { x: -1, y: 0 } };
    const d = ofTone(boxFacesOf(box(b)), "door")[0];
    for (const p of d.pts) expect(p.x).toBeCloseTo(-0.01, 9);
  });

  it("knows a restroom by its label (restroom, toilet, WC as a word; any case), only for places", () => {
    const isRest = (kind: MallBox["kind"], label: string) => tones(boxFacesOf(box({ kind, label }))).includes("door");
    expect(isRest("place", "RESTROOMS")).toBe(true);
    expect(isRest("place", "Toilet")).toBe(true);
    expect(isRest("place", "WC")).toBe(true);
    expect(isRest("place", "Public wc 2")).toBe(true);
    expect(isRest("place", "Bowcraft")).toBe(false);
    expect(isRest("place", "Coffee")).toBe(false);
    expect(isRest("store", "Restroom")).toBe(false);
  });

  it("the demo restroom is built closed, with a door and no glass", () => {
    const r = validateMap(DEMO_MALL);
    if (!r.ok) throw new Error(r.errors.join("; "));
    const lay = mallLayout(r.map, 1);
    const b = lay.boxes.find((x) => x.label === "Restroom")!;
    const fs = mallMesh(lay).faces.filter((f) => f.boxId === b.id);
    expect(ofTone(fs, "door")).toHaveLength(1);
    expect(ofTone(fs, "glass")).toEqual([]);
    expect(ofTone(fs, "awning")).toEqual([]);
  });
});

describe("mallMesh exact: lift and desk", () => {
  it("lift: back wall, side walls, roof, then the doors across the front", () => {
    const fs = boxFacesOf(box({ kind: "lift", heightM: 3.4 }));
    expect(tones(fs)).toEqual(["wall", "wall", "wall", "roof", "lift"]);
    pts(fs[0], up([-3, 4], [3, 4], 0, 3.4));
    pts(fs[1], up([-3, 0], [-3, 4], 0, 3.4));
    pts(fs[2], up([3, 0], [3, 4], 0, 3.4));
    pts(fs[3], flatAt([[-3, 0], [3, 0], [3, 4], [-3, 4]], 3.4));
    pts(fs[4], up([-3, 0], [3, 0], 0, 3.4));
  });

  it("desk: four sides and a top, all in desk tone", () => {
    const fs = boxFacesOf(box({ kind: "desk", heightM: 1.1 }));
    expect(tones(fs)).toEqual(["desk", "desk", "desk", "desk", "desk"]);
    pts(fs[0], up([-3, 0], [3, 0], 0, 1.1));
    pts(fs[1], up([3, 0], [3, 4], 0, 1.1));
    pts(fs[2], up([3, 4], [-3, 4], 0, 1.1));
    pts(fs[3], up([-3, 4], [-3, 0], 0, 1.1));
    pts(fs[4], flatAt([[-3, 0], [3, 0], [3, 4], [-3, 4]], 1.1));
  });
});

describe("mallMesh exact: signs", () => {
  const sign = (over: Partial<MallBox>) => mallMesh(floorOf({ boxes: [box(over)] })).signs[0];
  it("3 cm out from the door along the facing, at mid-fascia for a store", () => {
    const s = sign({ door: { x: 1, y: 2 }, facing: { x: 0.6, y: 0.8 } });
    expect(s.at.x).toBeCloseTo(1.018, 9);
    expect(s.at.y).toBeCloseTo(2.024, 9);
    expect(s.at.h).toBeCloseTo(3.2 - FASCIA_M / 2, 9);
    expect(s.facing).toEqual({ x: 0.6, y: 0.8 });
  });
  it("0.6 m over a desk, 0.3 m under a lift top", () => {
    expect(sign({ kind: "desk", heightM: 1.1 }).at.h).toBeCloseTo(1.7, 9);
    expect(sign({ kind: "lift", heightM: 3.4 }).at.h).toBeCloseTo(3.1, 9);
  });
  it("one sign per box, in order, including the scenery shopfronts", () => {
    const m = mallMesh(floorOf({ boxes: [box({ id: "a", label: "A" })] }), [box({ id: "x", label: "X", kind: "place" })]);
    expect(m.signs.map((s) => [s.id, s.label, s.kind])).toEqual([
      ["a", "A", "store"],
      ["x", "X", "place"],
    ]);
    expect(m.faces.filter((f) => f.boxId === "x")).toHaveLength(42);
  });
});

describe("mallMesh exact: flat layers and corridor lights", () => {
  const walk = (corners: [number, number][], kind: MallStrip["kind"] = "walk"): MallStrip => ({ from: "a", to: "b", kind, corners: corners.map(([x, y]) => ({ x, y })) as Quad4 });

  it("plate at 3 mm, corridor strips and pads at 1 cm, flights at 1.5 cm", () => {
    const m = mallMesh(
      floorOf({
        strips: [walk([[0, 0], [0.5, 0], [0.5, 0.5], [0, 0.5]])],
        pads: [{ id: "p", corners: [{ x: 1, y: 1 }, { x: 2, y: 1 }, { x: 2, y: 2 }, { x: 1, y: 2 }] }],
        flights: [{ from: "a", to: "b", kind: "stairs", start: { x: 0, y: 0 }, end: { x: 0, y: 4 }, dir: "up" }],
      }),
    );
    for (const p of ofTone(m.faces, "plate")[0].pts) expect(p.h).toBe(0.003);
    const corr = ofTone(m.faces, "corridor");
    expect(corr).toHaveLength(2);
    for (const f of corr) for (const p of f.pts) expect(p.h).toBe(0.01);
    pts(corr[1], flatAt([[1, 1], [2, 1], [2, 2], [1, 2]], 0.01));
    for (const p of ofTone(m.faces, "flight")[0].pts) expect(p.h).toBe(0.015);
  });

  it("draws in order: plate, outer walls, ceiling, strips, lights, pads, flights, boxes", () => {
    const m = mallMesh(
      floorOf({
        strips: [walk([[0, -1], [0, 1], [5, 1], [5, -1]])],
        pads: [{ id: "p", corners: [{ x: 1, y: 1 }, { x: 2, y: 1 }, { x: 2, y: 2 }, { x: 1, y: 2 }] }],
        flights: [{ from: "a", to: "b", kind: "stairs", start: { x: 0, y: 0 }, end: { x: 0, y: 4 }, dir: "up" }],
        boxes: [box({ kind: "lift" })],
      }),
    );
    expect(tones(m.faces)).toEqual(["plate", "outer", "outer", "outer", "outer", "ceiling", "corridor", "light", "corridor", "flight", "wall", "wall", "wall", "roof", "lift"]);
  });

  it("a walk strip gets a 0.4 m light down its middle, 0.5 m short of each end, 5 cm under the ceiling, wound like the ceiling", () => {
    const m = mallMesh(floorOf({ strips: [walk([[0, -1], [0, 1], [5, 1], [5, -1]])] }));
    const l = ofTone(m.faces, "light");
    expect(l).toHaveLength(1);
    expect(l[0].boxId).toBeUndefined();
    const h = OUTER_WALL_M - 0.05;
    // The plate is counter-clockwise, so the ceiling (and the light) is clockwise.
    pts(l[0], flatAt([[0.5, 0.2], [4.5, 0.2], [4.5, -0.2], [0.5, -0.2]], h));
  });

  it("the same light whichever way round the strip's corners start (long side first or second)", () => {
    const m = mallMesh(floorOf({ strips: [walk([[0, -1], [5, -1], [5, 1], [0, 1]])] }));
    pts(ofTone(m.faces, "light")[0], flatAt([[0.5, 0.2], [4.5, 0.2], [4.5, -0.2], [0.5, -0.2]], OUTER_WALL_M - 0.05));
  });

  it("a strip running along y gets its light along y", () => {
    const m = mallMesh(floorOf({ strips: [walk([[-1, 0], [1, 0], [1, 6], [-1, 6]])] }));
    const l = ofTone(m.faces, "light")[0];
    const ys = l.pts.map((p) => p.y);
    const xs = l.pts.map((p) => p.x);
    expect(Math.min(...ys)).toBeCloseTo(0.5, 9);
    expect(Math.max(...ys)).toBeCloseTo(5.5, 9);
    expect(Math.min(...xs)).toBeCloseTo(-0.2, 9);
    expect(Math.max(...xs)).toBeCloseTo(0.2, 9);
    pts(l, flatAt([[-0.2, 0.5], [-0.2, 5.5], [0.2, 5.5], [0.2, 0.5]], OUTER_WALL_M - 0.05));
  });

  it("a slanted strip: the light is a true 0.4 m rectangle along its middle", () => {
    // 5 m along (0.6, 0.8), 2 m across.
    const m = mallMesh(floorOf({ strips: [walk([[0, 0], [3, 4], [1.4, 5.2], [-1.6, 1.2]])] }));
    pts(ofTone(m.faces, "light")[0], flatAt([[-0.66, 1.12], [1.74, 4.32], [2.06, 4.08], [-0.34, 0.88]], OUTER_WALL_M - 0.05));
  });

  it("an off-centre plate (not around the origin) winds its lights like its ceiling", () => {
    const off: Quad4 = [{ x: -10, y: -10 }, { x: 6, y: -10 }, { x: 6, y: 6 }, { x: -10, y: 6 }];
    const m = mallMesh(floorOf({ plate: off, strips: [walk([[0, -1], [0, 1], [5, 1], [5, -1]])] }));
    pts(ofTone(m.faces, "light")[0], flatAt([[0.5, 0.2], [4.5, 0.2], [4.5, -0.2], [0.5, -0.2]], OUTER_WALL_M - 0.05));
  });

  it("a square strip lights along its first side's direction", () => {
    const m = mallMesh(floorOf({ strips: [walk([[0, 0], [2, 0], [2, 2], [0, 2]])] }));
    pts(ofTone(m.faces, "light")[0], flatAt([[0.5, 1.2], [1.5, 1.2], [1.5, 0.8], [0.5, 0.8]], OUTER_WALL_M - 0.05));
  });

  it("with a clockwise plate the ceiling and light wind the other way", () => {
    const cw: Quad4 = [PLATE[0], PLATE[3], PLATE[2], PLATE[1]];
    // Low corner first and high corner third still holds.
    const m = mallMesh(floorOf({ plate: cw, strips: [walk([[0, -1], [0, 1], [5, 1], [5, -1]])] }));
    pts(ofTone(m.faces, "light")[0], flatAt([[0.5, -0.2], [4.5, -0.2], [4.5, 0.2], [0.5, 0.2]], OUTER_WALL_M - 0.05));
  });

  it("no light on a strip 1 m long or shorter; one on a strip just over", () => {
    const len = (L: number) => ofTone(mallMesh(floorOf({ strips: [walk([[0, -0.2], [0, 0.2], [L, 0.2], [L, -0.2]])] })).faces, "light");
    expect(len(1)).toEqual([]);
    expect(len(0.6)).toEqual([]);
    const l = len(1.1);
    expect(l).toHaveLength(1);
    expect(xSpan(l[0])[0]).toBeCloseTo(0.5, 9);
    expect(xSpan(l[0])[1]).toBeCloseTo(0.6, 9);
  });

  it("no lights over stairs or ramp strips, nor without a ceiling", () => {
    const c: [number, number][] = [[0, -1], [0, 1], [5, 1], [5, -1]];
    expect(ofTone(mallMesh(floorOf({ strips: [walk(c, "stairs"), walk(c, "ramp")] })).faces, "light")).toEqual([]);
    const z = { x: 0, y: 0 };
    expect(ofTone(mallMesh(floorOf({ plate: [z, z, z, z], strips: [walk(c)] })).faces, "light")).toEqual([]);
  });

  it("a plate with no depth or no width gets no walls, ceiling or lights", () => {
    const c: [number, number][] = [[0, -1], [0, 1], [5, 1], [5, -1]];
    const noDepth: Quad4 = [{ x: -5, y: 0 }, { x: 5, y: 0 }, { x: 5, y: 0 }, { x: -5, y: 0 }];
    const noWidth: Quad4 = [{ x: 0, y: -5 }, { x: 0, y: -5 }, { x: 0, y: 5 }, { x: 0, y: 5 }];
    for (const plate of [noDepth, noWidth]) {
      const fs = mallMesh(floorOf({ plate, strips: [walk(c)] })).faces;
      expect(tones(fs)).toEqual(["plate", "corridor"]);
    }
  });

  it("the demo mall lights its walk corridors, each light inside the plate and wound to face down", () => {
    const r = validateMap(DEMO_MALL);
    if (!r.ok) throw new Error(r.errors.join("; "));
    const lay = mallLayout(r.map, 1);
    const lights = ofTone(mallMesh(lay).faces, "light");
    expect(lights.length).toBeGreaterThan(0);
    const ceil = ofTone(mallMesh(lay).faces, "ceiling")[0];
    const sgn = (f: Face) => {
      const [a, b, c] = f.pts;
      return Math.sign((b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x));
    };
    for (const l of lights) expect(sgn(l)).toBe(sgn(ceil));
  });
});

describe("liftAround: edges", () => {
  const lift = (id: string, corners: [number, number][], kind: MallBox["kind"] = "lift"): MallBox => ({
    ...box({ id, kind }),
    corners: corners.map(([x, y]) => ({ x, y })) as Quad4,
  });
  const sq = lift("a", [[0, 0], [2, 0], [2, 3], [0, 3]]);

  it("the margin is 0.6 m and inclusive on every side", () => {
    expect(LIFT_NEAR_M).toBe(0.6);
    expect(liftAround({ x: -0.6, y: 1 }, [sq])).toBe("a");
    expect(liftAround({ x: 2.6, y: 1 }, [sq])).toBe("a");
    expect(liftAround({ x: 1, y: -0.6 }, [sq])).toBe("a");
    expect(liftAround({ x: 1, y: 3.5 }, [sq])).toBe("a");
    expect(liftAround({ x: -0.61, y: 1 }, [sq])).toBeNull();
    expect(liftAround({ x: 2.61, y: 1 }, [sq])).toBeNull();
    expect(liftAround({ x: 1, y: -0.61 }, [sq])).toBeNull();
    expect(liftAround({ x: 1, y: 3.61 }, [sq])).toBeNull();
  });

  it("a custom margin replaces the default", () => {
    expect(liftAround({ x: 1, y: -0.3 }, [sq], 0)).toBeNull();
    expect(liftAround({ x: 1, y: 0 }, [sq], 0)).toBe("a");
    expect(liftAround({ x: 2, y: 3 }, [sq], 0)).toBe("a");
    expect(liftAround({ x: 1, y: -1 }, [sq], 1)).toBe("a");
  });

  it("works for a shaft away from the origin and turned 45 degrees", () => {
    const r = Math.SQRT1_2;
    // Origin (10, 5), sides 2 m along (r, r) and 1 m along (-r, r).
    const t = lift("t", [[10, 5], [10 + 2 * r, 5 + 2 * r], [10 + 2 * r - r, 5 + 2 * r + r], [10 - r, 5 + r]]);
    expect(liftAround({ x: 10 + r - 0.5 * r, y: 5 + r + 0.5 * r }, [t], 0)).toBe("t");
    // 0.3 m behind the origin along the long side.
    expect(liftAround({ x: 10 - 0.3 * r, y: 5 - 0.3 * r }, [t], 0)).toBeNull();
    expect(liftAround({ x: 10 - 0.3 * r, y: 5 - 0.3 * r }, [t], 0.35)).toBe("t");
    // Beyond the far end of the short side.
    expect(liftAround({ x: 10 - 1.3 * r, y: 5 + 1.3 * r }, [t], 0)).toBeNull();
    expect(liftAround({ x: 10 - 1.3 * r, y: 5 + 1.3 * r }, [t], 0.35)).toBe("t");
    // Halfway along the long side, 1.3 m across (0.3 m past the short side).
    expect(liftAround({ x: 10 + 0.5 * r - 1.3 * r, y: 5 + 0.5 * r + 1.3 * r }, [t], 0)).toBeNull();
    expect(liftAround({ x: 10 + 0.5 * r - 0.9 * r, y: 5 + 0.5 * r + 0.9 * r }, [t], 0)).toBe("t");
    // Beyond the far end of the long side.
    expect(liftAround({ x: 10 + 2.3 * r, y: 5 + 2.3 * r }, [t], 0)).toBeNull();
  });

  it("a long thin shaft: the long and short sides are not mixed up", () => {
    const thin = lift("n", [[0, 0], [4, 0], [4, 1], [0, 1]]);
    expect(liftAround({ x: 3.5, y: 0.5 }, [thin], 0)).toBe("n");
    expect(liftAround({ x: 0.5, y: 3.5 }, [thin], 0)).toBeNull();
    expect(liftAround({ x: 0.5, y: 1.5 }, [thin], 0)).toBeNull();
    expect(liftAround({ x: 4.5, y: 0.5 }, [thin], 0)).toBeNull();
  });

  it("skips a shaft with no size and keeps looking", () => {
    const flat0 = lift("z", [[0, 0], [0, 0], [0, 2], [0, 2]]);
    const flat1 = lift("w", [[0, 0], [2, 0], [2, 0], [0, 0]]);
    expect(liftAround({ x: 0, y: 0 }, [flat0, flat1, sq])).toBe("a");
    expect(liftAround({ x: 0, y: 0 }, [flat0])).toBeNull();
    expect(liftAround({ x: 0, y: 0 }, [flat1])).toBeNull();
  });

  it("skips non-lift boxes even when you stand in them, and finds the lift after", () => {
    const shop = lift("s", [[0, 0], [2, 0], [2, 3], [0, 3]], "store");
    expect(liftAround({ x: 1, y: 1 }, [shop, sq])).toBe("a");
    expect(liftAround({ x: 1, y: 1 }, [shop])).toBeNull();
    expect(liftAround({ x: 1, y: 1 }, [])).toBeNull();
  });
});

describe("signShown: every case", () => {
  it("matches the truth table", () => {
    const cases: [boolean, boolean, boolean, boolean][] = [
      [false, false, false, true],
      [false, false, true, true],
      [false, true, false, true],
      [false, true, true, true],
      [true, false, false, true],
      [true, false, true, false],
      [true, true, false, false],
      [true, true, true, false],
    ];
    for (const [scanned, menuOpen, routing, want] of cases) expect(signShown({ scanned, menuOpen, routing })).toBe(want);
  });
});
