// Owns: tests for MallLayout (the preview-only mall mock-up shapes, plan metres).  Talks to: MallLayout, MapValidator, the demo map.  Must not: touch Lens.
import { describe, expect, it } from "vitest";
import {
  CORRIDOR_M,
  MallBox,
  mallLayout,
  quadsOverlap,
  segmentQuadDistance,
} from "../Assets/Scripts/core/MallLayout";
import { validateMap } from "../Assets/Scripts/core/MapValidator";
import { DEMO_MALL } from "../Assets/Scripts/core/maps/demoMall";
import { MapEdge, MapNode, VenueMap } from "../Assets/Scripts/core/MapTypes";
import { PlanXY } from "../Assets/Scripts/core/PlanFrame";

const demo = (): VenueMap => {
  const r = validateMap(DEMO_MALL);
  if (!r.ok) throw new Error(r.errors.join("; "));
  return r.map;
};
const n = (id: string, x: number, y: number, kind: MapNode["kind"] = "junction", floor = 1, label?: string): MapNode => ({
  id,
  floor,
  x,
  y,
  kind,
  ...(label ? { label } : {}),
});
const e = (from: string, to: string, kind: MapEdge["kind"] = "walk"): MapEdge => ({ from, to, kind, oneWay: false });
const tiny = (nodes: MapNode[], edges: MapEdge[]): VenueMap => ({ venue: { id: "t", name: "T" }, nodes, edges });
const sq = (x0: number, y0: number, x1: number, y1: number): [PlanXY, PlanXY, PlanXY, PlanXY] => [
  { x: x0, y: y0 },
  { x: x1, y: y0 },
  { x: x1, y: y1 },
  { x: x0, y: y1 },
];
const dist = (a: PlanXY, b: PlanXY) => Math.hypot(a.x - b.x, a.y - b.y);
const near = (a: number, b: number) => expect(Math.abs(a - b)).toBeLessThan(1e-6);

describe("quadsOverlap (convex quads)", () => {
  it("apart, touching only at an edge, and overlapping", () => {
    expect(quadsOverlap(sq(0, 0, 1, 1), sq(2, 0, 3, 1))).toBe(false);
    expect(quadsOverlap(sq(0, 0, 1, 1), sq(1, 0, 2, 1))).toBe(false);
    expect(quadsOverlap(sq(0, 0, 1, 1), sq(0.5, 0.5, 2, 2))).toBe(true);
    expect(quadsOverlap(sq(0, 0, 4, 4), sq(1, 1, 2, 2))).toBe(true);
  });
  it("a rotated quad near a corner but apart", () => {
    const diamond: [PlanXY, PlanXY, PlanXY, PlanXY] = [
      { x: 2.6, y: 2 },
      { x: 3.2, y: 2.6 },
      { x: 2.6, y: 3.2 },
      { x: 2, y: 2.6 },
    ];
    expect(quadsOverlap(sq(0, 0, 2, 2), diamond)).toBe(false);
    expect(quadsOverlap(sq(0, 0, 2.5, 2.5), diamond)).toBe(true);
  });
});

describe("segmentQuadDistance", () => {
  it("works for a clockwise quad too", () => {
    const cw = [...sq(0, 0, 1, 1)].reverse() as [PlanXY, PlanXY, PlanXY, PlanXY];
    expect(segmentQuadDistance({ x: 0.2, y: 0.5 }, { x: 0.8, y: 0.5 }, cw)).toBe(0);
    near(segmentQuadDistance({ x: -1, y: 3 }, { x: 2, y: 3 }, cw), 2);
  });
  it("0 when the segment crosses or sits inside; else the gap", () => {
    expect(segmentQuadDistance({ x: -1, y: 0.5 }, { x: 2, y: 0.5 }, sq(0, 0, 1, 1))).toBe(0);
    expect(segmentQuadDistance({ x: 0.2, y: 0.5 }, { x: 0.8, y: 0.5 }, sq(0, 0, 1, 1))).toBe(0);
    near(segmentQuadDistance({ x: -1, y: 3 }, { x: 2, y: 3 }, sq(0, 0, 1, 1)), 2);
    near(segmentQuadDistance({ x: 4, y: 5 }, { x: 9, y: 5 }, sq(0, 0, 1, 1)), 5);
  });
});

describe("mallLayout on a tiny map", () => {
  // A corridor along y with one shop door at the far end: the store sits behind the door, its front on the door.
  const m = tiny([n("a", 0, 0), n("b", 0, 8), n("shop", 0, 12, "shop", 1, "Bookshop"), n("up", 0, 0, "junction", 2)], [
    e("a", "b"),
    e("b", "shop"),
    e("a", "up", "stairs"),
  ]);
  const f = mallLayout(m, 1);

  it("one corridor strip per same-floor edge, CORRIDOR_M wide, along the edge", () => {
    expect(f.strips.map((s) => `${s.from}-${s.to}:${s.kind}`)).toEqual(["a-b:walk", "b-shop:walk"]);
    const s = f.strips[0];
    near(dist(s.corners[0], s.corners[1]), CORRIDOR_M);
    near(dist(s.corners[1], s.corners[2]), 8);
  });

  it("the store is behind its door, facing the corridor, with the node's label", () => {
    expect(f.boxes.length).toBe(1);
    const b = f.boxes[0];
    expect(b).toMatchObject({ id: "shop", kind: "store", label: "Bookshop" });
    near(b.facing.x, 0);
    near(b.facing.y, -1);
    expect(dist(b.door, { x: 0, y: 12 })).toBeLessThan(0.5);
    for (const c of b.corners) expect(c.y).toBeGreaterThanOrEqual(12);
    expect(b.heightM).toBeGreaterThan(2.5);
  });

  it("a flight between floors starts at its node and leads toward the other end: up on the lower floor, down on the upper", () => {
    const lower = mallLayout(
      tiny([n("s1", 0, 0), n("s2", 0, 6, "junction", 2)], [e("s1", "s2", "stairs")]),
      1,
    );
    expect(lower.flights).toEqual([{ from: "s1", to: "s2", kind: "stairs", start: { x: 0, y: 0 }, end: { x: 0, y: 6 }, dir: "up" }]);
    const upper = mallLayout(
      tiny([n("s1", 0, 0), n("s2", 0, 6, "junction", 2)], [e("s1", "s2", "stairs")]),
      2,
    );
    expect(upper.flights).toEqual([{ from: "s2", to: "s1", kind: "stairs", start: { x: 0, y: 6 }, end: { x: 0, y: 0 }, dir: "down" }]);
  });

  it("a long flight is capped so it stays a short marker", () => {
    const f2 = mallLayout(tiny([n("s1", 0, 0), n("s2", 0, 20, "junction", 2)], [e("s1", "s2", "escalator")]), 1);
    near(dist(f2.flights[0].start, f2.flights[0].end), 6);
  });

  it("a lift box knows the floors its lift goes to (both ways; other boxes none)", () => {
    const map = tiny(
      [n("l1", 0, 0, "lift"), n("l2", 0, 0, "lift", 2), n("l3", 0, 0, "lift", 3), n("s", 6, 0, "shop", 1, "S"), n("j", 3, 0), n("j2", 3, 0, "junction", 2)],
      [e("l1", "l2", "lift"), e("l2", "l3", "lift"), e("l1", "j"), e("j", "s"), e("l2", "j2"), e("j", "j2", "ramp")],
    );
    const f1 = mallLayout(map, 1);
    expect(f1.boxes.find((b) => b.id === "l1")!.toFloors).toEqual([2]);
    expect(f1.boxes.find((b) => b.id === "s")!.toFloors).toBeUndefined();
    expect(mallLayout(map, 2).boxes.find((b) => b.id === "l2")!.toFloors).toEqual([1, 3]);
    expect(mallLayout(map, 3).boxes.find((b) => b.id === "l3")!.toFloors).toEqual([2]);
  });

  it("a lift's floors are listed lowest first, whatever the edge order", () => {
    const map = tiny([n("l1", 0, 0, "lift"), n("l2", 0, 0, "lift", 2), n("l3", 0, 0, "lift", 3)], [e("l2", "l3", "lift"), e("l2", "l1", "lift")]);
    expect(mallLayout(map, 2).boxes[0].toFloors).toEqual([1, 3]);
  });

  it("a one-way lift only goes the way it runs", () => {
    const map = tiny([n("l1", 0, 0, "lift"), n("l2", 0, 0, "lift", 2)], [{ from: "l1", to: "l2", kind: "lift", oneWay: true }]);
    expect(mallLayout(map, 1).boxes[0].toFloors).toEqual([2]);
    expect(mallLayout(map, 2).boxes[0].toFloors).toEqual([]);
  });

  it("lift and ramp edges between floors are not flights; a same-floor ramp is a strip", () => {
    const f3 = mallLayout(
      tiny([n("l1", 0, 0, "lift"), n("l2", 0, 0, "lift", 2), n("r", 5, 0)], [e("l1", "l2", "lift"), e("l1", "r", "ramp")]),
      1,
    );
    expect(f3.flights).toEqual([]);
    expect(f3.strips.map((s) => s.kind)).toEqual(["ramp"]);
  });

  it("junction pads only where 2+ strips meet", () => {
    expect(f.pads.map((p) => p.id)).toEqual(["b"]);
  });

  it("the floor plate holds every strip and box", () => {
    const [lo, , hi] = f.plate;
    for (const q of [...f.strips.map((s) => s.corners), ...f.boxes.map((b) => b.corners)])
      for (const c of q) {
        expect(c.x).toBeGreaterThanOrEqual(lo.x);
        expect(c.y).toBeGreaterThanOrEqual(lo.y);
        expect(c.x).toBeLessThanOrEqual(hi.x);
        expect(c.y).toBeLessThanOrEqual(hi.y);
      }
  });

  it("a store whose back is blocked by a corridor turns to the side instead", () => {
    // The shop sits in the middle of a corridor line (like the demo Restroom on the west corridor).
    const m2 = tiny(
      [n("h", 0, 0), n("p", -5, 0, "place", 1, "Restroom"), n("w", -12, 0)],
      [e("h", "p"), e("h", "w")],
    );
    const b = mallLayout(m2, 1).boxes[0];
    expect(b.facing).toEqual({ x: 0, y: -1 });
    expect(segmentQuadDistance({ x: 0, y: 0 }, { x: -12, y: 0 }, b.corners)).toBeGreaterThanOrEqual(CORRIDOR_M / 2);
  });

  it("strip and pad corners are exact", () => {
    expect(f.strips[0].corners).toEqual([
      { x: 1.5, y: 0 },
      { x: -1.5, y: 0 },
      { x: -1.5, y: 8 },
      { x: 1.5, y: 8 },
    ]);
    expect(f.pads[0].corners).toEqual([
      { x: -1.5, y: 6.5 },
      { x: 1.5, y: 6.5 },
      { x: 1.5, y: 9.5 },
      { x: -1.5, y: 9.5 },
    ]);
  });

  it("facing is exact (no -0), and a door that starts its edge sits right on it too", () => {
    expect(f.boxes[0].facing).toEqual({ x: 0, y: -1 });
    const b = mallLayout(tiny([n("shop", -4, 0, "shop", 1, "S"), n("a", 0, 0)], [e("shop", "a")]), 1).boxes[0];
    expect(b.facing).toEqual({ x: 1, y: 0 });
    expect(dist(b.door, { x: -4, y: 0 })).toBeLessThan(0.5);
  });

  it("a door with corridors on both sides (straight through) faces sideways", () => {
    const b = mallLayout(
      tiny([n("w", -6, 0), n("shop", 0, 0, "shop", 1, "S"), n("east", 6, 0)], [e("w", "shop"), e("shop", "east")]),
      1,
    ).boxes[0];
    near(Math.abs(b.facing.y), 1);
    near(b.facing.x, 0);
  });

  it("a store keeps clear of a stair marker", () => {
    const m3 = tiny([n("a", 0, 0), n("shop", 0, 4, "shop", 1, "S"), n("st", 1, 5), n("st2", 1, 11, "junction", 2)], [
      e("a", "shop"),
      e("st", "st2", "stairs"),
    ]);
    const f3 = mallLayout(m3, 1);
    expect(segmentQuadDistance(f3.flights[0].start, f3.flights[0].end, f3.boxes[0].corners)).toBeGreaterThanOrEqual(CORRIDOR_M / 2);
  });

  it("flights of other floors are left out", () => {
    const m4 = tiny([n("a", 0, 0), n("s2", 0, 0, "junction", 2), n("s3", 0, 6, "junction", 3)], [e("s2", "s3", "stairs")]);
    expect(mallLayout(m4, 1).flights).toEqual([]);
  });

  it("the plate also holds the stair and escalator markers, with a 2.5 m margin (room for shopfronts along the walls)", () => {
    const f5 = mallLayout(tiny([n("s1", 0, 0), n("s2", 0, 6, "junction", 2)], [e("s1", "s2", "stairs")]), 1);
    expect(f5.plate[0]).toEqual({ x: -2.5, y: -2.5 });
    expect(f5.plate[2]).toEqual({ x: 2.5, y: 8.5 });
  });

  it("an empty floor is empty", () => {
    const f4 = mallLayout(m, 3);
    expect(f4.strips).toEqual([]);
    expect(f4.boxes).toEqual([]);
    expect(f4.pads).toEqual([]);
    expect(f4.plate).toEqual([
      { x: 0, y: 0 },
      { x: 0, y: 0 },
      { x: 0, y: 0 },
      { x: 0, y: 0 },
    ]);
  });
});

describe("mallLayout on the demo mall", () => {
  const map = demo();
  for (const floor of [1, 2]) {
    const f = mallLayout(map, floor);
    const onFloor = map.nodes.filter((x) => x.floor === floor);
    const byId = new Map(map.nodes.map((x) => [x.id, x]));

    it(`floor ${floor}: every store, place, lift and desk has a box with its label`, () => {
      const want = onFloor.filter((x) => ["shop", "place", "lift", "staff"].includes(x.kind));
      expect(f.boxes.map((b) => b.id).sort()).toEqual(want.map((x) => x.id).sort());
      for (const b of f.boxes) expect(b.label).toBe(byId.get(b.id)!.label);
      const kinds: Record<string, MallBox["kind"]> = { shop: "store", place: "place", lift: "lift", staff: "desk" };
      for (const b of f.boxes) expect(b.kind).toBe(kinds[byId.get(b.id)!.kind]);
    });

    it(`floor ${floor}: each front door is on its node and faces its corridor`, () => {
      for (const b of f.boxes) {
        const node = byId.get(b.id)!;
        expect(dist(b.door, node)).toBeLessThanOrEqual(CORRIDOR_M / 2 + 0.2);
        const ns = map.edges
          .filter((x) => (x.from === b.id || x.to === b.id) && x.kind !== "lift")
          .map((x) => byId.get(x.from === b.id ? x.to : x.from)!)
          .filter((x) => x.floor === floor);
        // Faces at least one corridor it opens onto.
        const faces = ns.some((o) => (o.x - node.x) * b.facing.x + (o.y - node.y) * b.facing.y > 0);
        const sideways = ns.some((o) => Math.abs((o.x - node.x) * b.facing.x + (o.y - node.y) * b.facing.y) < 1e-6);
        expect(faces || sideways).toBe(true);
      }
    });

    it(`floor ${floor}: no box blocks another corridor, and no two boxes overlap`, () => {
      for (const b of f.boxes) {
        for (const s of f.strips) expect(quadsOverlap(b.corners, s.corners), `${b.id} on ${s.from}-${s.to}`).toBe(false);
        for (const fl of f.flights) expect(segmentQuadDistance(fl.start, fl.end, b.corners), `${b.id} vs flight`).toBeGreaterThanOrEqual(CORRIDOR_M / 2);
        for (const s of f.strips) {
          if (s.from === b.id || s.to === b.id) continue;
          const a = byId.get(s.from)!;
          const c = byId.get(s.to)!;
          expect(segmentQuadDistance(a, c, b.corners), `${b.id} vs ${s.from}-${s.to}`).toBeGreaterThanOrEqual(CORRIDOR_M / 2);
        }
      }
      for (let i = 0; i < f.boxes.length; i++)
        for (let j = i + 1; j < f.boxes.length; j++)
          expect(quadsOverlap(f.boxes[i].corners, f.boxes[j].corners), `${f.boxes[i].id} vs ${f.boxes[j].id}`).toBe(false);
    });

    it(`floor ${floor}: stores are real storefronts (at least 3 m wide), not just signs`, () => {
      for (const b of f.boxes.filter((x) => x.kind === "store")) expect(b.widthM, b.id).toBeGreaterThanOrEqual(3);
    });
  }

  it("the same map and floor always give the same layout", () => {
    expect(mallLayout(map, 1)).toEqual(mallLayout(map, 1));
  });
});
