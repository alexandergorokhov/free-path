// Owns: tests for RouteCursor (progress, sliceAhead, next turn / ride, off route > 4 m for 3 s, arrival within 3 m, ride jump, pill).  Talks to: RouteCursor, RouteModel, MapValidator, fixtures.  Must not: touch Lens.
import { describe, expect, it } from "vitest";
import { validateMap } from "../Assets/Scripts/core/MapValidator";
import { findRoute } from "../Assets/Scripts/core/RouteModel";
import { RouteCursor, OFF_ROUTE_M, OFF_ROUTE_S, ARRIVE_M, LEAD_M, TURN_DEG } from "../Assets/Scripts/core/RouteCursor";
import type { Mode, VenueMap } from "../Assets/Scripts/core/MapTypes";
import { lShape } from "./fixtures/maps";

function load(raw: unknown): VenueMap {
  const r = validateMap(raw);
  if (!r.ok) throw new Error(r.errors.join("; "));
  return r.map;
}
function cursor(raw: unknown, from: string, to: string, mode: Mode = "walk"): RouteCursor {
  const r = findRoute(load(raw), from, to, mode);
  if (!r.ok) throw new Error("no route");
  return new RouteCursor(r);
}
/** A one-floor chain n0 → n1 → … with the given points and edge kinds (walk by default). */
function line(points: Array<[number, number]>, kinds: string[] = []) {
  return {
    venue: { id: "x", name: "X" },
    nodes: points.map(([x, y], i) => ({
      id: `n${i}`,
      floor: 1,
      x,
      y,
      kind: i === 0 ? "sign" : i === points.length - 1 ? "place" : "junction",
      label: i === points.length - 1 ? "End" : undefined,
    })),
    edges: points.slice(1).map((_, i) => ({ from: `n${i}`, to: `n${i + 1}`, kind: kinds[i] ?? "walk", lengthM: kinds[i] === "stairs" ? 5 : undefined })),
  };
}
const pts = (ps: Array<{ x: number; y: number }>) => ps.map((p) => [+p.x.toFixed(3), +p.y.toFixed(3)]);

describe("constants (one place, review item 8)", () => {
  it("off route is > 4 m for 3 s, arrive within 3 m, lead 3 m, turns over 30°", () => {
    expect([OFF_ROUTE_M, OFF_ROUTE_S, ARRIVE_M, LEAD_M, TURN_DEG]).toEqual([4, 3, 3, 3, 30]);
  });
});

describe("RouteCursor on the L-shape (walk s → Cafe)", () => {
  it("starts at the sign on floor 1, on route, turn right in 10 m", () => {
    const c = cursor(lShape(), "s", "q");
    expect(c.floor).toBe(1);
    expect(c.progressM).toBe(0);
    expect(c.offByM).toBe(0);
    expect(c.status).toBe("onRoute");
    expect(c.next()).toEqual({ kind: "turn", side: "right", at: expect.objectContaining({ id: "j" }), distanceM: 10 });
  });

  it("progress follows your projection onto the line", () => {
    const c = cursor(lShape(), "s", "q");
    expect(c.update({ x: 0.5, y: 5 }, 0)).toBe("onRoute");
    expect(c.progressM).toBeCloseTo(5, 6);
    expect(c.offByM).toBeCloseTo(0.5, 6);
    expect(c.next()).toMatchObject({ kind: "turn", side: "right", distanceM: 5 });
    c.update({ x: 5, y: 10.5 }, 1);
    expect(c.progressM).toBeCloseTo(15, 6);
    expect(c.next()).toMatchObject({ kind: "turn", side: "left", distanceM: 5, at: { id: "k" } });
  });

  it("announces the lift as a ride with the floor it goes to", () => {
    const c = cursor(lShape(), "s", "q");
    c.update({ x: 0, y: 10 }, 0);
    c.update({ x: 10, y: 10 }, 0);
    c.update({ x: 10, y: 12 }, 0);
    expect(c.next()).toEqual({ kind: "ride", ride: "lift", at: expect.objectContaining({ id: "l1" }), toFloor: 2, distanceM: 2 });
  });

  it("sliceAhead gives the next 3 m, around the corner, and stops at the lift", () => {
    const c = cursor(lShape(), "s", "q");
    expect(pts(c.sliceAhead())).toEqual([[0, 0], [0, 3]]);
    c.update({ x: 0, y: 8 }, 0);
    expect(pts(c.sliceAhead(3))).toEqual([[0, 8], [0, 10], [1, 10]]);
    c.update({ x: 0, y: 10 }, 0);
    c.update({ x: 10, y: 10 }, 0);
    c.update({ x: 10, y: 13 }, 0);
    expect(pts(c.sliceAhead(3))).toEqual([[10, 13], [10, 14]]);
  });

  it("sliceAhead starts on the line, not at you", () => {
    const c = cursor(lShape(), "s", "q");
    c.update({ x: 1, y: 2 }, 0);
    expect(pts(c.sliceAhead(1))).toEqual([[0, 2], [0, 3]]);
  });

  it("floorLine is the whole route on your floor", () => {
    const c = cursor(lShape(), "s", "q");
    expect(pts(c.floorLine())).toEqual([[0, 0], [0, 10], [10, 10], [10, 14]]);
  });

  it("ride() takes the lift: floor 2, line and next change", () => {
    const c = cursor(lShape(), "s", "q");
    expect(c.ride()).toBe(true);
    expect(c.floor).toBe(2);
    expect(c.progressM).toBeCloseTo(24, 6);
    expect(pts(c.floorLine())).toEqual([[10, 14], [10, 20]]);
    expect(c.next()).toEqual({ kind: "arrive", at: expect.objectContaining({ id: "q" }), distanceM: 6 });
    expect(pts(c.sliceAhead(3))).toEqual([[10, 14], [10, 17]]);
    expect(c.ride()).toBe(false);
    expect(c.floor).toBe(2);
  });

  it("the pill shows metres, floors and minutes left", () => {
    const c = cursor(lShape(), "s", "q");
    expect(c.pill()).toEqual({ metres: 30, floors: 1, minutes: 1 });
    c.update({ x: 0, y: 5 }, 0);
    expect(c.pill()).toEqual({ metres: 25, floors: 1, minutes: 1 });
    c.ride();
    expect(c.pill()).toEqual({ metres: 6, floors: 0, minutes: 1 });
  });

  it("minutes count lift time too and round up", () => {
    // 100 m at 1.2 m/s ≈ 83 s → 2 min.
    const c = cursor(line([[0, 0], [0, 100]]), "n0", "n1");
    expect(c.pill()).toEqual({ metres: 100, floors: 0, minutes: 2 });
    // (30 m walk + 6 m lift) / 0.1 m/s = 360 s → 6 min.
    expect(cursor(lShape(), "s", "q").pill({ speedMps: 0.1 })).toEqual({ metres: 30, floors: 1, minutes: 6 });
  });

  it("off route only after more than 4 m for 3 s (fake clock)", () => {
    const c = cursor(lShape(), "s", "q");
    expect(c.update({ x: 4, y: 2 }, 0)).toBe("onRoute"); // exactly 4 m: still on
    expect(c.update({ x: 5, y: 2 }, 10)).toBe("onRoute");
    expect(c.offByM).toBeCloseTo(5, 6);
    expect(c.update({ x: 5, y: 2 }, 12.9)).toBe("onRoute");
    expect(c.update({ x: 5, y: 2 }, 13)).toBe("offRoute");
    expect(c.status).toBe("offRoute");
    expect(c.update({ x: 0.5, y: 2 }, 14)).toBe("onRoute");
    expect(c.update({ x: 6, y: 2 }, 15)).toBe("onRoute"); // timer restarted
    expect(c.update({ x: 6, y: 2 }, 17.5)).toBe("onRoute");
    expect(c.update({ x: 6, y: 2 }, 18)).toBe("offRoute");
  });

  it("arrives within 3 m of the place, only on its floor, and stays arrived", () => {
    const c = cursor(lShape(), "s", "q");
    expect(c.update({ x: 10, y: 19 }, 0)).toBe("onRoute"); // right x/y, wrong floor
    c.ride();
    expect(c.update({ x: 10, y: 16.9 }, 1)).toBe("onRoute");
    expect(c.update({ x: 10, y: 17 }, 2)).toBe("arrived");
    expect(c.update({ x: 40, y: 40 }, 10)).toBe("arrived");
    expect(c.next()).toMatchObject({ kind: "arrive", distanceM: 0 });
    expect(c.pill()).toEqual({ metres: 0, floors: 0, minutes: 0 });
  });

  it("arrival uses straight-line distance (x and y)", () => {
    const c = cursor(lShape(), "s", "q");
    c.ride();
    expect(c.update({ x: 12.5, y: 17.9 }, 0)).toBe("onRoute"); // ≈ 3.26 m
    expect(c.update({ x: 12, y: 18 }, 1)).toBe("arrived"); // ≈ 2.83 m
  });

  it("does not snap onto a later leg it has not reached", () => {
    // U-turn: n0(0,0) → n1(0,10) → n2(8,10) → n3(8,-10). (6, 1) is nearer the last leg.
    const c = cursor(line([[0, 0], [0, 10], [8, 10], [8, -10]]), "n0", "n3");
    c.update({ x: 0, y: 1 }, 0);
    c.update({ x: 6, y: 1 }, 1);
    expect(c.progressM).toBeCloseTo(1, 6);
    expect(c.offByM).toBeCloseTo(6, 6);
    c.update({ x: 0, y: 9 }, 2);
    c.update({ x: 4, y: 10 }, 3);
    c.update({ x: 8, y: 5 }, 4);
    expect(c.progressM).toBeCloseTo(23, 6);
  });
});

describe("RouteCursor edge cases", () => {
  it("walks over a zero-length leg (two nodes on one spot)", () => {
    const c = cursor(line([[0, 0], [0, 5], [0, 5], [0, 10]]), "n0", "n3");
    c.update({ x: 0, y: 4 }, 0);
    c.update({ x: 0, y: 8 }, 1);
    expect(c.progressM).toBeCloseTo(8, 6);
    expect(Number.isNaN(c.offByM)).toBe(false);
  });

  it("riding onto a zero-length leg still tracks you after", () => {
    const c = cursor(line([[0, 0], [0, 5], [0, 5], [0, 10]], ["ramp", "walk", "walk"]), "n0", "n3");
    c.ride();
    c.update({ x: 0, y: 8 }, 0);
    expect(c.progressM).toBeCloseTo(8, 6);
  });

  it("projects onto legs that do not start at x = 0", () => {
    const c = cursor(line([[0, 0], [4, 0], [10, 0]]), "n0", "n2");
    c.update({ x: 3, y: 0 }, 0);
    c.update({ x: 7, y: 1 }, 1);
    expect(c.progressM).toBeCloseTo(7, 6);
  });

  it("at the last node, off-by is the distance to it", () => {
    const c = cursor(line([[0, 0], [0, 5], [5, 5], [5, 10]], ["walk", "walk", "stairs"]), "n0", "n3");
    c.ride();
    c.update({ x: 9, y: 13 }, 0);
    expect(c.offByM).toBeCloseTo(5, 6);
  });

  it("sliceAhead starts mid-leg, ends exactly at a corner, and never repeats a point", () => {
    const c = cursor(lShape(), "s", "q");
    c.update({ x: 0, y: 7 }, 0);
    expect(pts(c.sliceAhead(3))).toEqual([[0, 7], [0, 10]]);
    c.update({ x: 0, y: 9 }, 0);
    expect(pts(c.sliceAhead(3))).toEqual([[0, 9], [0, 10], [2, 10]]);
    c.update({ x: 0, y: 10 }, 0);
    expect(pts(c.sliceAhead(3))).toEqual([[0, 10], [3, 10]]);
    c.update({ x: 5, y: 10.5 }, 0);
    expect(pts(c.sliceAhead(3))).toEqual([[5, 10], [8, 10]]);
  });

  it("floorLine keeps the part of the floor you already walked", () => {
    const c = cursor(lShape(), "s", "q");
    c.update({ x: 0, y: 10 }, 0);
    c.update({ x: 5, y: 10 }, 0);
    expect(pts(c.floorLine())).toEqual([[0, 0], [0, 10], [10, 10], [10, 14]]);
  });

  it("an escalator whose ends are offset is not a turn after you ride it", () => {
    const map = {
      venue: { id: "e", name: "E" },
      nodes: [
        { id: "a", floor: 1, x: 0, y: 0, kind: "sign" },
        { id: "b", floor: 1, x: 0, y: 5, kind: "junction" },
        { id: "b2", floor: 2, x: 5, y: 5, kind: "junction" },
        { id: "c", floor: 2, x: 5, y: 15, kind: "place", label: "C" },
      ],
      edges: [
        { from: "a", to: "b", kind: "walk" },
        { from: "b", to: "b2", kind: "escalator", lengthM: 7 },
        { from: "b2", to: "c", kind: "walk" },
      ],
    };
    const c = cursor(map, "a", "c");
    c.ride();
    expect(c.next()).toMatchObject({ kind: "arrive", distanceM: 10 });
  });

  it("turn angles use the real start of the incoming leg", () => {
    expect(cursor(line([[2, 0], [2, 10], [9, 17]]), "n0", "n2").next()).toMatchObject({ kind: "turn", side: "right" });
  });

  it("the pill of a zero-length route is all zeros before any update", () => {
    expect(cursor(lShape(), "s", "s").pill()).toEqual({ metres: 0, floors: 0, minutes: 0 });
  });
});

describe("RouteCursor turns and rides", () => {
  it("bends under 30° are not turns", () => {
    const c = cursor(line([[0, 0], [0, 10], [2, 20]]), "n0", "n2");
    expect(c.next()).toMatchObject({ kind: "arrive", distanceM: 10 + Math.hypot(2, 10) });
  });

  it("a bend over 30° is a turn on the correct side", () => {
    expect(cursor(line([[0, 0], [0, 10], [-7, 17]]), "n0", "n2").next()).toMatchObject({ kind: "turn", side: "left" });
    expect(cursor(line([[0, 0], [0, 10], [7, 17]]), "n0", "n2").next()).toMatchObject({ kind: "turn", side: "right" });
    expect(cursor(line([[0, 0], [10, 0], [10, 10]]), "n0", "n2").next()).toMatchObject({ kind: "turn", side: "left" });
  });

  it("a ramp on the same floor is a ride; ride() jumps to its end", () => {
    const c = cursor(line([[0, 0], [0, 5], [0, 10], [0, 12]], ["walk", "ramp", "walk"]), "n0", "n3");
    expect(c.next()).toEqual({ kind: "ride", ride: "ramp", at: expect.objectContaining({ id: "n1" }), toFloor: 1, distanceM: 5 });
    expect(c.ride()).toBe(true);
    expect(c.progressM).toBeCloseTo(10, 6);
    expect(c.floor).toBe(1);
    expect(c.next()).toMatchObject({ kind: "arrive", distanceM: 2 });
  });

  it("ride() works from anywhere before the ride, past earlier turns", () => {
    const c = cursor(line([[0, 0], [0, 5], [5, 5], [5, 10]], ["walk", "walk", "stairs"]), "n0", "n3");
    expect(c.next()).toMatchObject({ kind: "turn", side: "right" });
    expect(c.ride()).toBe(true);
    expect(c.progressM).toBeCloseTo(15, 6);
    expect(c.next()).toMatchObject({ kind: "arrive", distanceM: 0 });
  });

  it("a zero-length route is arrived at once", () => {
    const c = cursor(lShape(), "s", "s");
    expect(c.next()).toMatchObject({ kind: "arrive", distanceM: 0 });
    expect(pts(c.floorLine())).toEqual([[0, 0]]);
    expect(pts(c.sliceAhead())).toEqual([[0, 0]]);
    expect(c.update({ x: 0, y: 0 }, 0)).toBe("arrived");
    expect(c.pill()).toEqual({ metres: 0, floors: 0, minutes: 0 });
  });

  it("step-free on the L-shape also rides the lift up a floor", () => {
    const c = cursor(lShape(), "s", "q", "stepFree");
    expect(c.ride()).toBe(true);
    expect(c.floor).toBe(2);
  });
});
