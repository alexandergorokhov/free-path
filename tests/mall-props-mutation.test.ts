// Owns: exact-layout tests for MallProps (storefront furniture and corridor furniture of the preview mall), written to pin positions, counts, clearances and facings that the broader tests in mall-props / mall-corridor-props only bound.  Talks to: MallProps, MallLayout, MapValidator, VenueValidator, the demo map and venue.  Must not: touch Lens.
import { describe, expect, it } from "vitest";
import { MallProp, corridorProps, mallProps, themeFor } from "../Assets/Scripts/core/MallProps";
import { MallBox, MallFloor, MallStrip, Quad4, mallLayout } from "../Assets/Scripts/core/MallLayout";
import { validateMap } from "../Assets/Scripts/core/MapValidator";
import { validateVenue } from "../Assets/Scripts/core/VenueValidator";
import { DEMO_MALL } from "../Assets/Scripts/core/maps/demoMall";
import { DEMO_VENUE } from "../Assets/Scripts/core/maps/demoVenue";
import { ITEM_MODEL_KEYS, Venue } from "../Assets/Scripts/core/VenueTypes";

/** A w x d box with its door at (0,0), facing -y, going back to y = d. */
const box = (w: number, d: number, over: Partial<MallBox> = {}): MallBox => ({
  id: "b",
  kind: "store",
  label: "Shop",
  corners: [
    { x: -w / 2, y: 0 },
    { x: w / 2, y: 0 },
    { x: w / 2, y: d },
    { x: -w / 2, y: d },
  ],
  widthM: w,
  depthM: d,
  heightM: 3.2,
  door: { x: 0, y: 0 },
  facing: { x: 0, y: -1 },
  ...over,
});
const floorOf = (over: Partial<MallFloor> = {}): MallFloor => ({
  floor: 1,
  plate: [
    { x: -30, y: -30 },
    { x: 30, y: -30 },
    { x: 30, y: 30 },
    { x: -30, y: 30 },
  ],
  strips: [],
  pads: [],
  boxes: [],
  flights: [],
  ...over,
});
const props = (b: MallBox, theme: string) => mallProps(floorOf({ boxes: [b] }), () => theme);
/** id, model, x, y, size: what a prop is and where it stands. */
const row = (p: MallProp) => [p.id, p.model, +p.at.x.toFixed(3), +p.at.y.toFixed(3), p.sizeM];

describe("themeFor: places by name, shops by category", () => {
  const anyVenue = (stores: { entranceNode: string; category: string }[]) => ({ stores }) as unknown as Venue;
  const place = (label: string) => box(6, 5, { kind: "place", label, id: "p" });

  it("cafés and coffee shops, whatever the spelling or case", () => {
    for (const label of ["Café", "cafe corner", "THE COFFEE BAR", "Coffee"]) expect(themeFor(place(label), null)).toBe("cafe");
  });

  it("restrooms, toilets and the WC stay empty", () => {
    for (const label of ["Restrooms", "Toilets", "WC", "toilet"]) expect(themeFor(place(label), null)).toBe("none");
  });

  it("any other place is general (a caftan shop is not a café)", () => {
    for (const label of ["Caftan Boutique", "Caf", "Food court", "Fountain"]) expect(themeFor(place(label), null)).toBe("general");
  });

  it("a shop whose store has a category with no recipe falls back to general", () => {
    const ven = anyVenue([
      { entranceNode: "x", category: "books" },
      { entranceNode: "b", category: "jewellery" },
    ]);
    expect(themeFor(box(6, 5), ven)).toBe("general");
    expect(themeFor(box(6, 5, { id: "x" }), ven)).toBe("books");
  });

  it("a shop finds its own store, not the first one in the list", () => {
    const ven = anyVenue([
      { entranceNode: "a", category: "toys" },
      { entranceNode: "b", category: "shoes" },
    ]);
    expect(themeFor(box(6, 5), ven)).toBe("shoes");
    expect(themeFor(box(6, 5, { id: "a" }), ven)).toBe("toys");
  });
});

describe("mallProps: exact layout of a 6 x 5 m store", () => {
  it("bookshop: five bookcases on the back wall, a low shelf on each side wall, one in the middle", () => {
    expect(props(box(6, 5), "books").map(row)).toEqual([
      ["b#0", "bookcaseOpen", 2, 4.45, 1],
      ["b#1", "bookcaseOpen", 1, 4.45, 1],
      ["b#2", "bookcaseOpen", 0, 4.45, 1],
      ["b#3", "bookcaseOpen", -1, 4.45, 1],
      ["b#4", "bookcaseOpen", -2, 4.45, 1],
      ["b#5", "bookcaseOpenLow", -2.5, 1.45, 0.9],
      ["b#6", "bookcaseOpenLow", 2.5, 1.45, 0.9],
      ["b#7", "bookcaseOpenLow", 0, 2.25, 0.9],
    ]);
  });

  it("café: three bars, a small fridge in the corner left over, stools by the door, tables and chairs spread across", () => {
    expect(props(box(6, 5), "cafe").map(row)).toEqual([
      ["b#0", "kitchenBar", 1, 4.45, 1],
      ["b#1", "kitchenBar", 0, 4.45, 1],
      ["b#2", "kitchenBar", -1, 4.45, 1],
      ["b#3", "kitchenFridgeSmall", -2.65, 4.65, 0.6],
      ["b#4", "stoolBar", -2.75, 1.2, 0.4],
      ["b#5", "stoolBar", 2.75, 1.2, 0.4],
      ["b#6", "tableRound", 1.8, 2.25, 0.8],
      ["b#7", "chair", 0.6, 2.25, 0.45],
      ["b#8", "tableRound", -0.6, 2.25, 0.8],
      ["b#9", "chair", -1.8, 2.25, 0.45],
    ]);
  });

  it("electronics: three wide cabinets (capped at three), speakers by the door, two TVs and a desk", () => {
    expect(props(box(6, 5), "electronics").map(row)).toEqual([
      ["b#0", "bookcaseClosedWide", 1.4, 4.25, 1.4],
      ["b#1", "bookcaseClosedWide", 0, 4.25, 1.4],
      ["b#2", "bookcaseClosedWide", -1.4, 4.25, 1.4],
      ["b#3", "speaker", -2.75, 1.2, 0.4],
      ["b#4", "speaker", 2.75, 1.2, 0.4],
      ["b#5", "televisionModern", 1.5, 2.25, 0.9],
      ["b#6", "televisionModern", 0, 2.25, 0.9],
      ["b#7", "desk", -1.5, 2.25, 1.2],
    ]);
  });

  it("every prop faces out of the door", () => {
    for (const p of props(box(6, 5), "cafe")) expect(p.facing).toEqual({ x: 0, y: -1 });
  });
});

describe("mallProps: counts, walls and the doorway", () => {
  it("a wide store still gets only as many of each piece as the recipe allows", () => {
    const ps = props(box(14, 5), "books");
    expect(ps.filter((p) => p.model === "bookcaseOpen")).toHaveLength(5);
    // Two on the side walls plus one in the middle.
    expect(ps.filter((p) => p.model === "bookcaseOpenLow")).toHaveLength(3);
  });

  it("side walls fill from the front back, both walls at each step, until the cap", () => {
    // Plant shop: four small plants on the sides, 0.5 m apart from 1.2 m in, against the walls.
    const side = props(box(6, 8), "home and garden").filter((p) => p.model === "plantSmall1");
    expect(side.map((p) => [+p.at.x.toFixed(3), +p.at.y.toFixed(3)])).toEqual([
      [-2.75, 1.2],
      [2.75, 1.2],
      [-2.75, 1.7],
      [2.75, 1.7],
    ]);
  });

  it("a deep store puts the middle row 45 % of the way in; a shallow one keeps it 1.3 m from the door", () => {
    // Toy shop: three boxes in the middle row, 1.5 m apart across the 6 m front.
    const mid = (d: number) => props(box(6, d), "toys").filter((p) => p.model === "cardboardBoxClosed" && Math.abs(p.at.x) < 2).map((p) => [+p.at.x.toFixed(3), +p.at.y.toFixed(3)]);
    expect(mid(10)).toEqual([[1.5, 4.5], [0, 4.5], [-1.5, 4.5]]);
    expect(mid(2.4)).toEqual([[1.5, 1.3], [0, 1.3], [-1.5, 1.3]]);
  });

  it("a store exactly 1.5 m deep is furnished, but only beside the doorway; 1.49 m is not", () => {
    const ps = props(box(6, 1.5), "books");
    expect(ps.map((p) => p.at.x).sort((a, b) => a - b)).toEqual([-2, -1, 1, 2]);
    for (const p of ps) expect(p.at.y).toBeCloseTo(0.95, 9);
    expect(props(box(6, 1.49), "books")).toEqual([]);
  });

  it("an unknown theme gets nothing", () => {
    expect(props(box(6, 5), "spaceship")).toEqual([]);
  });

  it("a store too narrow for the back row's first slot still gets the smaller back pieces in the corners", () => {
    // 2 m wide: one 1.0 m bar would stand in the doorway; the 0.6 m fridge does not fit beside the door either.
    const ps = props(box(2, 5), "cafe");
    for (const p of ps) {
      const u = -p.at.x;
      const v = p.at.y;
      expect(Math.abs(u) + p.sizeM / 2).toBeLessThanOrEqual(1 + 1e-9);
      expect(Math.abs(u) > 0.8 || v - p.sizeM / 2 > 0.8).toBe(true);
    }
    expect(ps.map((p) => p.model)).toContain("kitchenBar");
  });

  it("turns with the box: a store facing +x lays the same pieces out along -x", () => {
    const b = box(6, 5, {
      corners: [
        { x: 0, y: -3 },
        { x: 0, y: 3 },
        { x: -5, y: 3 },
        { x: -5, y: -3 },
      ],
      facing: { x: 1, y: 0 },
    });
    const ps = props(b, "books");
    expect(ps.map(row)).toEqual([
      ["b#0", "bookcaseOpen", -4.45, 2, 1],
      ["b#1", "bookcaseOpen", -4.45, 1, 1],
      ["b#2", "bookcaseOpen", -4.45, 0, 1],
      ["b#3", "bookcaseOpen", -4.45, -1, 1],
      ["b#4", "bookcaseOpen", -4.45, -2, 1],
      ["b#5", "bookcaseOpenLow", -1.45, -2.5, 0.9],
      ["b#6", "bookcaseOpenLow", -1.45, 2.5, 0.9],
      ["b#7", "bookcaseOpenLow", -2.25, 0, 0.9],
    ]);
    for (const p of ps) expect(p.facing).toEqual({ x: 1, y: 0 });
  });

  it("each box numbers its own props from #0 and they carry its id", () => {
    const a = box(6, 5, { id: "a" });
    const c = box(6, 5, {
      id: "c",
      door: { x: 10, y: 0 },
      corners: [
        { x: 7, y: 0 },
        { x: 13, y: 0 },
        { x: 13, y: 5 },
        { x: 7, y: 5 },
      ],
    });
    const ps = mallProps(floorOf({ boxes: [a, c] }), (b) => (b.id === "a" ? "books" : "toys"));
    expect(ps.filter((p) => p.boxId === "a").map((p) => p.id)).toEqual(["a#0", "a#1", "a#2", "a#3", "a#4", "a#5", "a#6", "a#7"]);
    const cs = ps.filter((p) => p.boxId === "c");
    expect(cs[0].id).toBe("c#0");
    for (const p of cs) expect(p.at.x).toBeGreaterThan(7);
  });
});

describe("mallProps: the demo mall", () => {
  const map = (() => {
    const r = validateMap(DEMO_MALL);
    if (!r.ok) throw new Error(r.errors.join("; "));
    return r.map;
  })();
  const venue = (() => {
    const r = validateVenue(DEMO_VENUE, map, ITEM_MODEL_KEYS);
    if (!r.ok) throw new Error(r.errors.join("; "));
    return r.venue as Venue;
  })();

  it("the bookshop, market and bakery each show their own furniture", () => {
    const lay = mallLayout(map, 1);
    const ps = mallProps(lay, (b) => themeFor(b, venue));
    const models = (id: string) => new Set(ps.filter((p) => p.boxId === id).map((p) => p.model));
    const ids = lay.boxes.map((b) => b.id);
    if (ids.includes("pageTurnerDoor")) expect(models("pageTurnerDoor").has("bookcaseOpen")).toBe(true);
    if (ids.includes("cornerMarketDoor")) expect(models("cornerMarketDoor").has("kitchenFridgeLarge")).toBe(true);
    if (ids.includes("goldenCrustDoor")) expect(models("goldenCrustDoor").has("kitchenBar")).toBe(true);
    expect(ps.length).toBeGreaterThan(10);
  });
});

/** A walking corridor 3 m wide along +x from x = 0 to len. */
const strip = (len: number, over: Partial<MallStrip> = {}): MallStrip => ({
  from: "a",
  to: "b",
  kind: "walk",
  corners: [
    { x: 0, y: -1.5 },
    { x: len, y: -1.5 },
    { x: len, y: 1.5 },
    { x: 0, y: 1.5 },
  ] as Quad4,
  ...over,
});
const crow = (p: MallProp) => [p.id, p.model, +p.at.x.toFixed(3), +p.at.y.toFixed(3), p.facing.x + 0, p.facing.y + 0, p.sizeM];

describe("corridorProps: exact spots", () => {
  it("a 20 m corridor: five spots 3.5 m apart from 2 m in, alternating sides, bench-plant-bench-bin then round again", () => {
    expect(corridorProps(floorOf({ strips: [strip(20)] })).map(crow)).toEqual([
      ["corridor:a-b#0", "bench", 2, 1.2, 0, -1, 1.2],
      ["corridor:a-b#1", "plantSmall1", 5.5, -1.2, 0, 1, 0.5],
      ["corridor:a-b#2", "bench", 9, 1.2, 0, -1, 1.2],
      ["corridor:a-b#3", "trashcan", 12.5, -1.2, 0, 1, 0.4],
      ["corridor:a-b#4", "bench", 16, 1.2, 0, -1, 1.2],
    ]);
  });

  it("a corridor given short edge first runs along its long side", () => {
    const st = strip(0, {
      corners: [
        { x: 0, y: 10 },
        { x: 3, y: 10 },
        { x: 3, y: 19 },
        { x: 0, y: 19 },
      ] as Quad4,
    });
    expect(corridorProps(floorOf({ strips: [st] })).map(crow)).toEqual([
      ["corridor:a-b#0", "bench", 0.3, 12, 1, 0, 1.2],
      ["corridor:a-b#1", "plantSmall1", 2.7, 15.5, -1, 0, 0.5],
    ]);
  });

  it("the last spot may sit exactly 2 m from the far end; a 6 m corridor gets one, 5.99 m none", () => {
    expect(corridorProps(floorOf({ strips: [strip(7.5)] })).map((p) => p.at.x)).toEqual([2, 5.5]);
    expect(corridorProps(floorOf({ strips: [strip(6)] })).map((p) => p.at.x)).toEqual([2]);
    expect(corridorProps(floorOf({ strips: [strip(5.99)] }))).toEqual([]);
  });

  it("a skipped spot keeps the side pattern but the furniture sequence carries on", () => {
    // A shop covering the spot at x = 5.5 (south side), its door far off.
    const shop = box(2, 3, {
      id: "s",
      corners: [
        { x: 4.5, y: -0.5 },
        { x: 6.5, y: -0.5 },
        { x: 6.5, y: -3.5 },
        { x: 4.5, y: -3.5 },
      ],
      door: { x: 5.5, y: -3.5 },
      facing: { x: 0, y: -1 },
    });
    expect(corridorProps(floorOf({ strips: [strip(20)], boxes: [shop] })).map(crow)).toEqual([
      ["corridor:a-b#0", "bench", 2, 1.2, 0, -1, 1.2],
      ["corridor:a-b#1", "plantSmall1", 9, 1.2, 0, -1, 0.5],
      ["corridor:a-b#2", "bench", 12.5, -1.2, 0, 1, 1.2],
      ["corridor:a-b#3", "trashcan", 16, 1.2, 0, -1, 0.4],
    ]);
  });

  it("a box drops the spot it covers whichever way round its corners run, and a spot on its edge counts as covered", () => {
    const xs = (corners: Quad4) => corridorProps(floorOf({ strips: [strip(20)], boxes: [box(2, 3, { id: "s", corners, door: { x: 9, y: 10 } })] })).map((p) => p.at.x);
    // Clockwise.
    expect(xs([{ x: 8, y: 0.5 }, { x: 8, y: 3 }, { x: 10, y: 3 }, { x: 10, y: 0.5 }])).toEqual([2, 5.5, 12.5, 16]);
    // Counter-clockwise.
    expect(xs([{ x: 8, y: 0.5 }, { x: 10, y: 0.5 }, { x: 10, y: 3 }, { x: 8, y: 3 }])).toEqual([2, 5.5, 12.5, 16]);
    // The spot (9, 1.2) lies on the box's front edge.
    expect(xs([{ x: 8, y: 1.2 }, { x: 10, y: 1.2 }, { x: 10, y: 3 }, { x: 8, y: 3 }])).toEqual([2, 5.5, 12.5, 16]);
    // A box beside the spot, not over it, takes nothing.
    expect(xs([{ x: 9.5, y: 0.5 }, { x: 11, y: 0.5 }, { x: 11, y: 3 }, { x: 9.5, y: 3 }])).toEqual([2, 5.5, 9, 12.5, 16]);
  });

  it("a door just under 2 m from a spot drops it; one just over keeps it", () => {
    const xs = (doorY: number) =>
      corridorProps(floorOf({ strips: [strip(20)], boxes: [box(1, 1, { id: "s", corners: [{ x: 20, y: 20 }, { x: 21, y: 20 }, { x: 21, y: 21 }, { x: 20, y: 21 }], door: { x: 9, y: doorY } })] })).map((p) => p.at.x);
    expect(xs(1.2 + 1.99)).toEqual([2, 5.5, 12.5, 16]);
    expect(xs(1.2 + 2.01)).toEqual([2, 5.5, 9, 12.5, 16]);
  });

  it("a stair or ramp crossing the corridor keeps its middle clear too, but a stub that stops short does not", () => {
    const stairs = (y0: number, y1: number): MallStrip => ({
      from: "s0",
      to: "s1",
      kind: "stairs",
      corners: [
        { x: 8.5, y: y0 },
        { x: 11.5, y: y0 },
        { x: 11.5, y: y1 },
        { x: 8.5, y: y1 },
      ] as Quad4,
    });
    const xs = (st: MallStrip) => corridorProps(floorOf({ strips: [strip(20), st] })).map((p) => p.at.x);
    // Crossing: the spot at (9, 1.2) is 1 m from x = 10.
    expect(xs(stairs(-6, 6))).toEqual([2, 5.5, 12.5, 16]);
    // Stops 3 m short below (the nearest point is its far end) or starts 1.8 m above (its near end).
    expect(xs(stairs(-13, -3))).toEqual([2, 5.5, 9, 12.5, 16]);
    expect(xs(stairs(3, 13))).toEqual([2, 5.5, 9, 12.5, 16]);
  });

  it("a small junction pad clears 3 m round its centre, not just its own square", () => {
    const pad = (cx: number) => ({
      id: "j",
      corners: [
        { x: cx - 0.25, y: -0.25 },
        { x: cx + 0.25, y: -0.25 },
        { x: cx + 0.25, y: 0.25 },
        { x: cx - 0.25, y: 0.25 },
      ] as Quad4,
    });
    const xs = (cx: number) => corridorProps(floorOf({ strips: [strip(20)], pads: [pad(cx)] })).map((p) => p.at.x);
    // (9, 1.2) is 1.56 m and (12.5, -1.2) 2.77 m from (10, 0); (5.5, -1.2) and (16, 1.2) are further.
    expect(xs(10)).toEqual([2, 5.5, 16]);
    // A pad over a spot drops it even when its centre is far: here a long pad.
    const long = { id: "L", corners: [{ x: 1, y: 1 }, { x: 3, y: 1 }, { x: 3, y: 12 }, { x: 1, y: 12 }] as Quad4 };
    expect(corridorProps(floorOf({ strips: [strip(20)], pads: [long] })).map((p) => p.at.x)).toEqual([5.5, 9, 12.5, 16]);
  });

  it("ids name the corridor's two ends", () => {
    const ps = corridorProps(floorOf({ strips: [strip(20, { from: "north", to: "south" })] }));
    expect(ps.map((p) => p.id)).toEqual(["corridor:north-south#0", "corridor:north-south#1", "corridor:north-south#2", "corridor:north-south#3", "corridor:north-south#4"]);
  });
});

describe("mallProps: recipes", () => {
  it("each theme's full-size store (6 x 5 m) holds exactly its own pieces", () => {
    const count = (theme: string) => {
      const c: Record<string, number> = {};
      for (const p of props(box(6, 5), theme)) c[p.model] = (c[p.model] ?? 0) + 1;
      return c;
    };
    expect(count("books")).toEqual({ bookcaseOpen: 5, bookcaseOpenLow: 3 });
    expect(count("convenience")).toEqual({ kitchenFridgeLarge: 5, bookcaseOpenLow: 4 });
    expect(count("electronics")).toEqual({ bookcaseClosedWide: 3, speaker: 2, televisionModern: 2, desk: 1 });
    expect(count("food")).toEqual({ kitchenBar: 3, kitchenFridgeSmall: 1, chair: 2, tableRound: 2 });
    expect(count("cafe")).toEqual({ kitchenBar: 3, kitchenFridgeSmall: 1, stoolBar: 2, tableRound: 2, chair: 2 });
    expect(count("clothing")).toEqual({ bookcaseOpenLow: 5, coatRackStanding: 5 });
    expect(count("outdoor")).toEqual({ bookcaseOpenLow: 5, coatRackStanding: 4, cardboardBoxClosed: 1 });
    expect(count("shoes")).toEqual({ bookcaseOpenLow: 5, stoolBar: 2, bench: 1 });
    expect(count("toys")).toEqual({ bookcaseOpenLow: 5, cardboardBoxClosed: 5 });
    expect(count("beauty")).toEqual({ bookcaseOpenLow: 5, plantSmall1: 2, desk: 1 });
    expect(count("home and garden")).toEqual({ pottedPlant: 9, plantSmall1: 4 });
    expect(count("general")).toEqual({ bookcaseOpen: 5, bookcaseOpenLow: 2 });
  });
});

describe("mallProps: tight fits", () => {
  const at = (w: number, d: number, theme: string) => props(box(w, d), theme).map((p) => [p.model, +p.at.x.toFixed(3), +p.at.y.toFixed(3)]);

  it("a 4.1 m back wall takes four 1 m bookcases (4 m of room once the 5 cm wall gaps are off)", () => {
    expect(at(4.1, 5, "books").filter(([m]) => m === "bookcaseOpen")).toEqual([
      ["bookcaseOpen", 1.5, 4.45],
      ["bookcaseOpen", 0.5, 4.45],
      ["bookcaseOpen", -0.5, 4.45],
      ["bookcaseOpen", -1.5, 4.45],
    ]);
  });

  it("a 5.05 m back wall still takes only four: the row keeps 5 cm off both side walls", () => {
    expect(at(5.05, 5, "books").filter(([m]) => m === "bookcaseOpen")).toHaveLength(4);
  });

  it("a 3 m clothes shop: three 0.9 m shelves across the back, racks by the door and three in the middle", () => {
    expect(at(3, 5, "clothing")).toEqual([
      ["bookcaseOpenLow", 0.9, 4.5],
      ["bookcaseOpenLow", 0, 4.5],
      ["bookcaseOpenLow", -0.9, 4.5],
      ["coatRackStanding", -1.2, 1.25],
      ["coatRackStanding", 1.2, 1.25],
      ["coatRackStanding", 0.75, 2.25],
      ["coatRackStanding", 0, 2.25],
      ["coatRackStanding", -0.75, 2.25],
    ]);
  });

  it("a 2 m electronics shop leaves out the desk that would poke through the side wall (and the second TV that would overlap the first)", () => {
    expect(at(2, 5, "electronics")).toEqual([
      ["bookcaseClosedWide", 0, 4.25],
      ["speaker", -0.75, 1.2],
      ["speaker", 0.75, 1.2],
      ["televisionModern", 0.5, 2.25],
    ]);
  });

  it("a 2 m café fits its outer table flush against the side wall", () => {
    expect(at(2, 5, "cafe")).toEqual([
      ["kitchenBar", 0, 4.45],
      ["kitchenFridgeSmall", -0.65, 4.65],
      ["stoolBar", -0.75, 1.2],
      ["stoolBar", 0.75, 1.2],
      ["tableRound", 0.6, 2.25],
      ["chair", 0.2, 2.25],
      ["tableRound", -0.2, 2.25],
      ["chair", -0.6, 2.25],
    ]);
  });

  it("a 1.55 m deep toy shop: the middle box just touches the back wall; the doorway shelf moves to a corner", () => {
    expect(at(6, 1.55, "toys")).toEqual([
      ["bookcaseOpenLow", 1.8, 1.05],
      ["bookcaseOpenLow", 0.9, 1.05],
      ["bookcaseOpenLow", -0.9, 1.05],
      ["bookcaseOpenLow", -1.8, 1.05],
      ["bookcaseOpenLow", -2.5, 1.05],
      ["cardboardBoxClosed", 2.7, 1.25],
      ["cardboardBoxClosed", 0, 1.3],
    ]);
  });

  it("a 1.7 m deep shoe shop still has room for a stool by the door", () => {
    expect(at(6, 1.7, "shoes").filter(([m]) => m === "stoolBar")).toEqual([["stoolBar", 2.75, 1.2]]);
  });

  it("the doorway rule is strict: a bookcase exactly 0.8 m in front of the door, or exactly 0.8 m beside it, is left out", () => {
    // 1.85 m deep: the middle bookcase's front is exactly 0.8 m in, so the low centre shelf takes its place.
    expect(at(6, 1.85, "books")).toEqual([
      ["bookcaseOpen", 2, 1.3],
      ["bookcaseOpen", 1, 1.3],
      ["bookcaseOpen", -1, 1.3],
      ["bookcaseOpen", -2, 1.3],
      ["bookcaseOpenLow", 0, 1.3],
    ]);
    // 2.7 m wide, 1.5 m deep: the corner bookcases sit exactly 0.8 m either side of the door.
    expect(at(2.7, 1.5, "books")).toEqual([]);
    // 2.8 m: 0.85 m either side, so both corners are used.
    expect(at(2.8, 1.5, "books")).toEqual([
      ["bookcaseOpen", -0.85, 0.95],
      ["bookcaseOpen", 0.85, 0.95],
    ]);
  });
});

describe("corridorProps: shapes and edges", () => {
  const xs = (over: Partial<MallFloor>) =>
    corridorProps(floorOf({ strips: [strip(20)], ...over }))
      .filter((p) => p.id.startsWith("corridor:a-b"))
      .map((p) => p.at.x);

  it("a square corridor runs along its first edge", () => {
    const sq = strip(0, { corners: [{ x: 0, y: 0 }, { x: 7.5, y: 0 }, { x: 7.5, y: 7.5 }, { x: 0, y: 7.5 }] as Quad4 });
    expect(corridorProps(floorOf({ strips: [sq] })).map((p) => [p.at.x, +p.at.y.toFixed(3)])).toEqual([
      [2, 4.95],
      [5.5, 2.55],
    ]);
  });

  it("a square stair landing on the corridor counts its middle line along its first edge too", () => {
    const landing: MallStrip = { from: "s0", to: "s1", kind: "stairs", corners: [{ x: 8.5, y: -1.5 }, { x: 11.5, y: -1.5 }, { x: 11.5, y: 1.5 }, { x: 8.5, y: 1.5 }] as Quad4 };
    // Its middle line is the corridor's own (y = 0), 1.2 m from every spot: nothing dropped.
    expect(xs({ strips: [strip(20), landing] })).toEqual([2, 5.5, 9, 12.5, 16]);
  });

  it("a ramp running alongside, 0.8 m from a spot, drops only the spot beside it", () => {
    const ramp: MallStrip = { from: "r0", to: "r1", kind: "ramp", corners: [{ x: 8, y: 0.5 }, { x: 12, y: 0.5 }, { x: 12, y: 3.5 }, { x: 8, y: 3.5 }] as Quad4 };
    expect(xs({ strips: [strip(20), ramp] })).toEqual([2, 5.5, 12.5, 16]);
  });

  it("a zero-length strip still keeps its point clear", () => {
    const p = { x: 9, y: 1.5 };
    const dot: MallStrip = { from: "z0", to: "z1", kind: "stairs", corners: [p, p, p, p] as Quad4 };
    expect(xs({ strips: [strip(20), dot] })).toEqual([2, 5.5, 12.5, 16]);
  });

  it("a turned (diamond) box over a spot drops it; one beside it does not", () => {
    const diamond = (cx: number, cy: number): MallBox =>
      box(1, 1, { id: "d", corners: [{ x: cx, y: cy - 1 }, { x: cx + 1, y: cy }, { x: cx, y: cy + 1 }, { x: cx - 1, y: cy }], door: { x: 30, y: 30 } });
    expect(xs({ boxes: [diamond(9, 2.1)] })).toEqual([2, 5.5, 12.5, 16]);
    expect(xs({ boxes: [diamond(10.2, 2.4)] })).toEqual([2, 5.5, 9, 12.5, 16]);
  });

  it("a spot on a box's last-checked edge still counts as covered", () => {
    const b = box(2, 2, { id: "e", corners: [{ x: 10, y: 3 }, { x: 8, y: 3 }, { x: 8, y: 1.2 }, { x: 10, y: 1.2 }], door: { x: 30, y: 30 } });
    expect(xs({ boxes: [b] })).toEqual([2, 5.5, 12.5, 16]);
  });

  it("a door exactly 2 m away, or a junction centre exactly 3 m away, leaves the spot standing", () => {
    const far = box(1, 1, { id: "f", corners: [{ x: 20, y: 20 }, { x: 21, y: 20 }, { x: 21, y: 21 }, { x: 20, y: 21 }], door: { x: 9, y: 3.2 } });
    expect(xs({ boxes: [far] })).toEqual([2, 5.5, 9, 12.5, 16]);
    const pad = { id: "j", corners: [{ x: 5.25, y: 1.55 }, { x: 5.75, y: 1.55 }, { x: 5.75, y: 2.05 }, { x: 5.25, y: 2.05 }] as Quad4 };
    expect(xs({ pads: [pad] })).toEqual([2, 5.5, 9, 12.5, 16]);
  });
});
