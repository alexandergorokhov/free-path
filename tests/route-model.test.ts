// Owns: tests for RouteModel (Dijkstra, Walk / Step-Free).  Talks to: RouteModel, MapValidator, fixtures, demo map.  Must not: touch Lens.
import { describe, expect, it } from "vitest";
import { validateMap } from "../Assets/Scripts/core/MapValidator";
import { findRoute, placesOf, shopsOf, nodeForSign, nearestNode } from "../Assets/Scripts/core/RouteModel";
import { DEMO_MALL } from "../Assets/Scripts/core/maps/demoMall";
import type { VenueMap } from "../Assets/Scripts/core/MapTypes";
import { base, lShape } from "./fixtures/maps";

function load(raw: unknown): VenueMap {
  const r = validateMap(raw);
  if (!r.ok) throw new Error(r.errors.join("; "));
  return r.map;
}
const ids = (r: ReturnType<typeof findRoute>) => (r.ok ? r.nodes.map((n) => n.id) : r.reason);

describe("findRoute", () => {
  const map = load(base());

  it("walk mode takes the shortest path, stairs included", () => {
    const r = findRoute(map, "a", "c", "walk");
    expect(ids(r)).toEqual(["a", "b", "c"]);
    expect(r.ok && r.lengthM).toBe(16);
    expect(r.ok && r.legs).toEqual([
      { from: "a", to: "b", kind: "walk", lengthM: 10 },
      { from: "b", to: "c", kind: "stairs", lengthM: 6 },
    ]);
    expect(r.ok && r.floorsChanged).toBe(1);
    expect(r.ok && r.mode).toBe("walk");
  });

  it("step-free never uses stairs and goes by lift instead", () => {
    const r = findRoute(map, "a", "c", "stepFree");
    expect(ids(r)).toEqual(["a", "liftDown", "liftUp", "c"]);
    expect(r.ok && r.lengthM).toBeCloseTo(20 + 5 + Math.hypot(10, 20), 6);
    expect(r.ok && r.legs.some((l) => l.kind === "stairs" || l.kind === "escalator")).toBe(false);
    expect(r.ok && r.mode).toBe("stepFree");
  });

  it("uses edges both ways unless oneWay", () => {
    expect(ids(findRoute(map, "c", "a", "walk"))).toEqual(["c", "b", "a"]);
    const m = base() as any;
    m.edges[2].oneWay = true;
    const one = load(m);
    expect(ids(findRoute(one, "a", "c", "walk"))).toEqual(["a", "b", "c"]);
    expect(ids(findRoute(one, "c", "a", "walk"))).toEqual(["c", "liftUp", "liftDown", "a"]);
  });

  it("step-free also drops escalators, walk keeps them", () => {
    const m = base() as any;
    m.edges[2].kind = "escalator";
    m.edges.splice(4, 1); // no lift
    expect(findRoute(load(m), "a", "c", "stepFree").ok).toBe(false);
    expect(ids(findRoute(load(m), "a", "c", "walk"))).toEqual(["a", "b", "c"]);
  });

  it("step-free keeps ramps", () => {
    const m = base() as any;
    m.edges[2].kind = "ramp";
    expect(ids(findRoute(load(m), "a", "c", "stepFree"))).toEqual(["a", "b", "c"]);
  });

  it("unreachable gives 'ask staff' with the staff point", () => {
    const m = base() as any;
    m.edges.splice(4, 1);
    const r = findRoute(load(m), "a", "c", "stepFree");
    expect(r).toEqual({
      ok: false,
      reason: "unreachable",
      askStaff: expect.objectContaining({ id: "info", label: "Information desk" }),
    });
  });

  it("unreachable with no staff point gives askStaff null", () => {
    const m = base() as any;
    m.edges.splice(4, 1);
    delete m.staffNode;
    expect(findRoute(load(m), "a", "c", "stepFree")).toEqual({ ok: false, reason: "unreachable", askStaff: null });
  });

  it("unknown nodes are reported, not thrown", () => {
    expect(findRoute(map, "nope", "c", "walk")).toEqual({
      ok: false,
      reason: "unknown-node",
      askStaff: expect.objectContaining({ id: "info" }),
    });
    expect(findRoute(map, "a", "nope", "walk")).toMatchObject({ ok: false, reason: "unknown-node" });
  });

  it("same start and end is a zero-length route", () => {
    const r = findRoute(map, "a", "a", "walk");
    expect(r).toMatchObject({ ok: true, lengthM: 0, legs: [], floorsChanged: 0 });
    expect(ids(r)).toEqual(["a"]);
  });

  it("uses lengthM over plan distance when given", () => {
    const m = base() as any;
    m.edges[0].lengthM = 100; // a-b now long
    expect(ids(findRoute(load(m), "a", "c", "walk"))).toEqual(["a", "liftDown", "liftUp", "c"]);
  });

  it("plan distance uses both ends of the edge", () => {
    const m = load({
      venue: { id: "d", name: "D" },
      nodes: [
        { id: "p", floor: 1, x: 1, y: 2, kind: "junction" },
        { id: "q", floor: 1, x: 4, y: 6, kind: "junction" },
      ],
      edges: [{ from: "p", to: "q", kind: "walk" }],
    });
    expect(findRoute(m, "p", "q", "walk")).toMatchObject({ ok: true, lengthM: 5 });
  });

  it("picks the cheaper of two partial paths (relaxation)", () => {
    const m = load({
      venue: { id: "r", name: "R" },
      nodes: [
        { id: "s", floor: 1, x: 0, y: 0, kind: "junction" },
        { id: "m", floor: 1, x: 1, y: 0, kind: "junction" },
        { id: "n", floor: 1, x: 0, y: 1, kind: "junction" },
        { id: "t", floor: 1, x: 2, y: 0, kind: "junction" },
      ],
      edges: [
        { from: "s", to: "t", kind: "walk", lengthM: 10 },
        { from: "s", to: "n", kind: "walk", lengthM: 1 },
        { from: "n", to: "t", kind: "walk", lengthM: 5 },
        { from: "s", to: "m", kind: "walk", lengthM: 1.5 },
        { from: "m", to: "t", kind: "walk", lengthM: 1 },
      ],
    });
    const r = findRoute(m, "s", "t", "walk");
    expect(ids(r)).toEqual(["s", "m", "t"]);
    expect(r.ok && r.lengthM).toBe(2.5);
  });

  it("counts every floor change, also going back down", () => {
    const m = load({
      venue: { id: "f", name: "F" },
      nodes: [
        { id: "a", floor: 1, x: 0, y: 0, kind: "junction" },
        { id: "b", floor: 3, x: 0, y: 0, kind: "junction" },
        { id: "c", floor: 2, x: 0, y: 0, kind: "junction" },
      ],
      edges: [
        { from: "a", to: "b", kind: "lift", lengthM: 4 },
        { from: "b", to: "c", kind: "lift", lengthM: 4 },
      ],
    });
    expect(findRoute(m, "a", "c", "walk")).toMatchObject({ ok: true, floorsChanged: 2, lengthM: 8 });
  });
});

describe("demo mall", () => {
  const mall = load(DEMO_MALL);
  const start = nodeForSign(mall, "fywi:demo-mall:entrance")!;

  it("has Coffee on floor 2, Restroom and Store on floor 1", () => {
    expect(placesOf(mall).map((p) => [p.label, p.floor])).toEqual([
      ["Coffee", 2],
      ["Restroom", 1],
      ["Store", 1],
    ]);
  });

  it("stairs would be shorter, but step-free goes by lift to Coffee", () => {
    const walk = findRoute(mall, start.id, "coffee", "walk");
    const free = findRoute(mall, start.id, "coffee", "stepFree");
    expect(walk.ok && walk.legs.some((l) => l.kind === "stairs")).toBe(true);
    expect(free.ok && free.legs.some((l) => l.kind === "lift")).toBe(true);
    expect(free.ok && free.legs.some((l) => l.kind === "stairs" || l.kind === "escalator")).toBe(false);
    expect(walk.ok && free.ok && walk.lengthM < free.lengthM).toBe(true);
  });

  it("step-free goes by ramp to the Store, walk by the short stairs", () => {
    const walk = findRoute(mall, start.id, "store", "walk");
    const free = findRoute(mall, start.id, "store", "stepFree");
    expect(walk.ok && walk.legs.some((l) => l.kind === "stairs")).toBe(true);
    expect(free.ok && free.legs.some((l) => l.kind === "ramp")).toBe(true);
    expect(free.ok && free.legs.some((l) => l.kind === "stairs")).toBe(false);
  });

  it("every place is reachable step-free from the entrance", () => {
    for (const p of placesOf(mall)) expect(findRoute(mall, start.id, p.id, "stepFree").ok).toBe(true);
  });
});

describe("demo mall shops (store entrances)", () => {
  const mall = load(DEMO_MALL);
  const shops = shopsOf(mall);

  it("has 12 shops, 6 on each floor, sorted by label, none in the place list", () => {
    expect(shops).toHaveLength(12);
    expect(shops.filter((s) => s.floor === 1)).toHaveLength(6);
    expect(shops.filter((s) => s.floor === 2)).toHaveLength(6);
    expect(shops.every((s) => s.kind === "shop")).toBe(true);
    const labels = shops.map((s) => s.label!);
    expect(labels).toEqual([...labels].sort((a, b) => a.localeCompare(b)));
    expect(placesOf(mall).some((p) => p.kind === "shop")).toBe(false);
  });

  it("every shop is reachable step-free from the entrance, also with the main lift out", () => {
    for (const s of shops) {
      const r = findRoute(mall, "entrance", s.id, "stepFree");
      expect(r.ok, s.id).toBe(true);
      expect(r.ok && r.legs.some((l) => l.kind === "stairs" || l.kind === "escalator")).toBe(false);
      expect(findRoute(mall, "entrance", s.id, "stepFree", new Set(["liftF1"])).ok, s.id).toBe(true);
    }
  });

  it("the old routes are unchanged by the shops", () => {
    expect(ids(findRoute(mall, "entrance", "coffee", "stepFree"))).toEqual(["entrance", "hall", "liftF1", "liftF2", "coffee"]);
    expect(ids(findRoute(mall, "entrance", "coffee", "walk"))).toEqual(["entrance", "hall", "stairsF1", "stairsF2", "coffee"]);
    expect(ids(findRoute(mall, "entrance", "store", "stepFree"))).toEqual(["entrance", "hall", "east", "rampFoot", "storeLanding", "store"]);
    expect(ids(findRoute(mall, "entrance", "store", "walk"))).toEqual(["entrance", "hall", "east", "stairsLow", "storeLanding", "store"]);
    expect(ids(findRoute(mall, "entrance", "restroom", "walk"))).toEqual(["entrance", "hall", "restroom"]);
  });
});

describe("shopsOf", () => {
  it("lists only shop nodes, sorted by label", () => {
    const m = base() as any;
    m.nodes.push({ id: "z", floor: 1, x: 3, y: 3, kind: "shop", label: "Zed Books" });
    m.nodes.push({ id: "y", floor: 1, x: 4, y: 3, kind: "shop", label: "Acorn Toys" });
    expect(shopsOf(load(m)).map((p) => p.id)).toEqual(["y", "z"]);
    expect(shopsOf(load(base()))).toEqual([]);
  });
});

describe("nodeForSign / placesOf", () => {
  const map = load(base());
  it("finds the node for a scanned sign code, or null", () => {
    expect(nodeForSign(map, "t:a")?.id).toBe("a");
    expect(nodeForSign(map, "t:zz")).toBe(null);
  });
  it("lists only places, sorted by label", () => {
    const m = base() as any;
    m.nodes.push({ id: "z", floor: 1, x: 3, y: 3, kind: "place", label: "Atm" });
    m.nodes.push({ id: "y", floor: 1, x: 4, y: 3, kind: "place", label: "Zoo" });
    m.edges.push({ from: "a", to: "z", kind: "walk" });
    m.edges.push({ from: "a", to: "y", kind: "walk" });
    expect(placesOf(load(m)).map((p) => p.id)).toEqual(["z", "c", "y"]);
  });
});

describe("out of service (B4)", () => {
  const map = load(lShape());

  it("a closed lift sends you to the other lift", () => {
    expect(ids(findRoute(map, "s", "q", "stepFree"))).toEqual(["s", "j", "k", "l1", "l2", "q"]);
    expect(ids(findRoute(map, "s", "q", "stepFree", new Set(["l1"])))).toEqual(["s", "j", "m1", "m2", "q"]);
    expect(ids(findRoute(map, "s", "q", "stepFree", new Set(["l2"])))).toEqual(["s", "j", "m1", "m2", "q"]);
  });

  it("no lift left → ask staff", () => {
    const r = findRoute(map, "s", "q", "stepFree", new Set(["l1", "m2"]));
    expect(r.ok).toBe(false);
    expect(!r.ok && r.reason).toBe("unreachable");
    expect(!r.ok && r.askStaff?.id).toBe("info");
  });

  it("closing a node you start or end at is reported unreachable", () => {
    expect(findRoute(map, "s", "q", "walk", new Set(["q"])).ok).toBe(false);
  });

  it("an empty closed set changes nothing", () => {
    expect(ids(findRoute(map, "s", "q", "walk", new Set()))).toEqual(ids(findRoute(map, "s", "q", "walk")));
  });
});

describe("nearestNode", () => {
  const map = load(lShape());
  it("picks the closest node on that floor only", () => {
    expect(nearestNode(map, 1, { x: 9, y: 11 })?.id).toBe("k");
    expect(nearestNode(map, 1, { x: 10, y: 13 })?.id).toBe("l1");
    expect(nearestNode(map, 2, { x: 10, y: 13 })?.id).toBe("l2");
    expect(nearestNode(map, 2, { x: 10, y: 19 })?.id).toBe("q");
  });
  it("uses both x and y", () => {
    expect(nearestNode(map, 1, { x: 1, y: 9 })?.id).toBe("j");
    expect(nearestNode(map, 1, { x: -9, y: 10 })?.id).toBe("m1");
  });
  it("can skip closed nodes", () => {
    expect(nearestNode(map, 1, { x: 10, y: 13 }, new Set(["l1"]))?.id).toBe("k");
  });
  it("a tie goes to the first node in the map", () => {
    expect(nearestNode(map, 1, { x: 5, y: 10 })?.id).toBe("j");
  });
  it("null when the floor has no nodes", () => {
    expect(nearestNode(map, 7, { x: 0, y: 0 })).toBe(null);
  });
});

describe("demo mall lifts", () => {
  const mall = load(DEMO_MALL);
  it("main lift out → step-free Coffee uses the east lift; both out → ask staff", () => {
    const one = findRoute(mall, "entrance", "coffee", "stepFree", new Set(["liftF1"]));
    expect(one.ok && one.nodes.some((n) => n.id === "liftEastF1")).toBe(true);
    const none = findRoute(mall, "entrance", "coffee", "stepFree", new Set(["liftF1", "liftEastF1"]));
    expect(!none.ok && none.askStaff?.id).toBe("info");
  });
  it("the east lift is the longer way while the main lift works", () => {
    const r = findRoute(mall, "entrance", "coffee", "stepFree");
    expect(r.ok && r.nodes.map((n) => n.id)).toContain("liftF1");
  });
});
