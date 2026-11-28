// Owns: tests for MapValidator.  Talks to: MapValidator, fixtures, demo map.  Must not: touch Lens.
import { describe, expect, it } from "vitest";
import { validateMap } from "../Assets/Scripts/core/MapValidator";
import { DEMO_MALL } from "../Assets/Scripts/core/maps/demoMall";
import { base } from "./fixtures/maps";

function errorsOf(raw: unknown): string[] {
  const r = validateMap(raw);
  return r.ok ? [] : r.errors;
}

describe("validateMap", () => {
  it("accepts a good map and returns it typed", () => {
    const r = validateMap(base());
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.map.venue.name).toBe("Test");
      expect(r.map.nodes).toHaveLength(6);
      expect(r.map.staffNode).toBe("info");
    }
  });

  it("accepts the built-in demo mall", () => {
    expect(errorsOf(DEMO_MALL)).toEqual([]);
  });

  it("rejects non-objects and missing parts", () => {
    expect(errorsOf(null)).toEqual(["map must be an object"]);
    expect(errorsOf("x")).toEqual(["map must be an object"]);
    expect(errorsOf({})).toEqual([
      "venue.id and venue.name must be text",
      "nodes must be a non-empty list",
      "edges must be a list",
    ]);
    expect(errorsOf({ venue: { id: "", name: "n" }, nodes: [], edges: [] })).toEqual([
      "venue.id and venue.name must be text",
      "nodes must be a non-empty list",
    ]);
    expect(errorsOf({ venue: { id: "i", name: 3 }, nodes: [{ id: "q", floor: 1, x: 0, y: 0, kind: "junction" }], edges: {} })).toEqual([
      "venue.id and venue.name must be text",
      "edges must be a list",
    ]);
    expect(errorsOf({ venue: { id: 4, name: "n" }, nodes: [{ id: "q", floor: 1, x: 0, y: 0, kind: "junction" }], edges: [] })).toEqual([
      "venue.id and venue.name must be text",
    ]);
  });

  it("rejects bad nodes", () => {
    const m = base() as any;
    m.nodes.push({ id: "a", floor: 1, x: 1, y: 1, kind: "junction" });
    expect(errorsOf(m)).toEqual(["duplicate node id a"]);

    const n = base() as any;
    n.nodes.push({ id: "", floor: 1, x: 0, y: 0, kind: "junction" });
    n.nodes.push({ id: "f", floor: 1.5, x: 0, y: 0, kind: "junction" });
    n.nodes.push({ id: "g", floor: 1, x: NaN, y: 0, kind: "junction" });
    n.nodes.push({ id: "h", floor: 1, x: 0, y: Infinity, kind: "junction" });
    n.nodes.push({ id: "k", floor: 1, x: 0, y: 0, kind: "teleporter" });
    n.nodes.push({ id: "p", floor: 1, x: 0, y: 0, kind: "place" });
    n.nodes.push({ id: "p2", floor: 1, x: 0, y: 0, kind: "place", label: "" });
    n.nodes.push(7);
    n.nodes.push({ id: "s", floor: "1", x: 0, y: 0, kind: "junction" });
    expect(errorsOf(n)).toEqual([
      "node #6 needs an id",
      "node f: floor must be a whole number",
      "node g: x and y must be finite numbers",
      "node h: x and y must be finite numbers",
      "node k: unknown kind teleporter",
      "node p: a place needs a label",
      "node p2: a place needs a label",
      "node #13 must be an object",
      "node s: floor must be a whole number",
    ]);
  });

  it("rejects duplicate sign codes", () => {
    const m = base() as any;
    m.nodes[1].signCode = "t:a";
    expect(errorsOf(m)).toEqual(["duplicate sign code t:a"]);
  });

  it("rejects bad edges", () => {
    const m = base() as any;
    m.edges.push({ from: "a", to: "zz", kind: "walk" });
    m.edges.push({ from: "a", to: "a", kind: "walk" });
    m.edges.push({ from: "a", to: "b", kind: "flying" });
    m.edges.push({ from: "b", to: "c", kind: "walk", lengthM: 3 });
    m.edges.push({ from: "a", to: "b", kind: "lift", lengthM: 3 });
    m.edges.push({ from: "liftDown", to: "liftUp", kind: "stairs" });
    m.edges.push({ from: "a", to: "b", kind: "walk", lengthM: 0 });
    m.edges.push({ from: "a", to: "b", kind: "walk", lengthM: -2 });
    m.edges.push({ from: "a", to: "b", kind: "walk", lengthM: NaN });
    m.edges.push("x");
    m.edges.push({ from: "a", to: "b", kind: "walk", lengthM: "3" });
    expect(errorsOf(m)).toEqual([
      "edge #6 a-zz: unknown node zz",
      "edge #7 a-a: connects a node to itself",
      "edge #8 a-b: unknown kind flying",
      "edge #9 b-c: walk must stay on one floor",
      "edge #10 a-b: lift must change floor",
      "edge #11 liftDown-liftUp: needs lengthM between floors",
      "edge #12 a-b: lengthM must be a positive number",
      "edge #13 a-b: lengthM must be a positive number",
      "edge #14 a-b: lengthM must be a positive number",
      "edge #15 must be an object",
      "edge #16 a-b: lengthM must be a positive number",
    ]);
  });

  it("reports an unknown from-node too", () => {
    const m = base() as any;
    m.edges.push({ from: "nope", to: "a", kind: "walk" });
    expect(errorsOf(m)).toEqual(["edge #6 nope-a: unknown node nope"]);
  });

  it("rejects a staff node that does not exist", () => {
    const m = base() as any;
    m.staffNode = "ghost";
    expect(errorsOf(m)).toEqual(["staffNode ghost is not a node"]);
  });

  it("allows a map without a staff node", () => {
    const m = base() as any;
    delete m.staffNode;
    const r = validateMap(m);
    expect(r.ok).toBe(true);
    expect(r.ok && "staffNode" in r.map).toBe(false);
  });

  it("a bad node does not add follow-on edge errors", () => {
    const m = base() as any;
    m.nodes[1].x = "far";
    expect(errorsOf(m)).toEqual(["node b: x and y must be finite numbers"]);
  });

  it("keeps oneWay, lengthM, label and signCode", () => {
    const m = base() as any;
    m.edges[2].oneWay = true;
    const r = validateMap(m);
    if (!r.ok) throw new Error(r.errors.join());
    expect(r.map.edges[2]).toStrictEqual({ from: "b", to: "c", kind: "stairs", lengthM: 6, oneWay: true });
    expect(r.map.edges[0]).toStrictEqual({ from: "a", to: "b", kind: "walk", oneWay: false });
    expect(r.map.nodes[0]).toStrictEqual({ id: "a", floor: 1, x: 0, y: 0, kind: "sign", signCode: "t:a" });
    expect(r.map.nodes[1]).toStrictEqual({ id: "b", floor: 1, x: 10, y: 0, kind: "junction" });
    expect(r.map.nodes[2].label).toBe("Information desk");
  });

  it("keeps aliases on a node; an empty list is dropped", () => {
    const m = base() as any;
    m.nodes.find((n: any) => n.id === "c").aliases = ["coffee shop", "bar"];
    m.nodes.find((n: any) => n.id === "b").aliases = [];
    const r = validateMap(m);
    if (!r.ok) throw new Error(r.errors.join());
    expect(r.map.nodes.find((n) => n.id === "c")).toStrictEqual({ id: "c", floor: 2, x: 10, y: 0, kind: "place", label: "Cafe", aliases: ["coffee shop", "bar"] });
    expect(r.map.nodes.find((n) => n.id === "b")).toStrictEqual({ id: "b", floor: 1, x: 10, y: 0, kind: "junction" });
  });

  it("rejects aliases that are not a list of names", () => {
    for (const bad of ["cafe", ["cafe", ""], ["cafe", 3], [null]]) {
      const m = base() as any;
      m.nodes.find((n: any) => n.id === "c").aliases = bad;
      expect(errorsOf(m)).toEqual(["node c: aliases must be a list of names"]);
    }
  });

  it("accepts a shop node (a store entrance) with a label; a shop needs a label", () => {
    const m = base() as any;
    m.nodes.push({ id: "door", floor: 1, x: 2, y: 2, kind: "shop", label: "Northwind Outdoor" });
    const r = validateMap(m);
    if (!r.ok) throw new Error(r.errors.join());
    expect(r.map.nodes.find((n) => n.id === "door")).toStrictEqual({ id: "door", floor: 1, x: 2, y: 2, kind: "shop", label: "Northwind Outdoor" });

    const n = base() as any;
    n.nodes.push({ id: "d1", floor: 1, x: 2, y: 2, kind: "shop" });
    n.nodes.push({ id: "d2", floor: 1, x: 2, y: 2, kind: "shop", label: "" });
    expect(errorsOf(n)).toEqual(["node d1: a shop needs a label", "node d2: a shop needs a label"]);
  });

  it("the demo mall keeps its aliases", () => {
    const r = validateMap(DEMO_MALL);
    if (!r.ok) throw new Error(r.errors.join());
    expect(r.map.nodes.find((n) => n.id === "coffee")?.aliases).toContain("cafe");
  });
});
