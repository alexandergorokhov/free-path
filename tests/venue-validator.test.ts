// Owns: validate-venue tests (demo venue passes; each bad case is rejected; stores are on the map, step-free).  Talks to: VenueValidator, VenueTypes, MapValidator, RouteModel, demo map + venue, the item GLB folder (names only).  Must not: touch Lens.
import { existsSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { validateMap } from "../Assets/Scripts/core/MapValidator";
import { findRoute, placesOf, shopsOf } from "../Assets/Scripts/core/RouteModel";
import { validateVenue } from "../Assets/Scripts/core/VenueValidator";
import { ITEM_MODEL_KEYS } from "../Assets/Scripts/core/VenueTypes";
import { DEMO_MALL } from "../Assets/Scripts/core/maps/demoMall";
import { DEMO_VENUE } from "../Assets/Scripts/core/maps/demoVenue";

const checked = validateMap(DEMO_MALL);
if (!checked.ok) throw new Error("bad map");
const map = checked.map;

const clone = (): any => JSON.parse(JSON.stringify(DEMO_VENUE));
function errorsOf(raw: unknown, models: readonly string[] = ITEM_MODEL_KEYS): string[] {
  const r = validateVenue(raw, map, models);
  return r.ok ? [] : r.errors;
}
/** A one-store venue on the northwind door, easy to break one field at a time. */
function tiny(): any {
  return {
    venue: { id: "demo-mall", name: "Demo Mall", updated: "2026-11-28" },
    stores: [
      {
        id: "s1",
        name: "Shop One",
        category: "misc",
        floor: 1,
        entranceNode: "northwindDoor",
        hours: { daily: "09:00-17:00" },
        inventory: [{ item: "mug", stock: "in", updated: "2026-11-27" }],
      },
    ],
  };
}
const store = (v: any) => v.stores[0];
const item = (v: any) => v.stores[0].inventory[0];

describe("validateVenue: the demo venue", () => {
  it("passes and comes back typed", () => {
    const r = validateVenue(DEMO_VENUE, map, ITEM_MODEL_KEYS);
    if (!r.ok) throw new Error(r.errors.join("\n"));
    expect(r.venue.venue.name).toBe("Demo Mall");
    expect(r.venue.stores).toHaveLength(12);
  });

  it("has 12 stores with 8 items each, no real brands needed", () => {
    expect(DEMO_VENUE.stores).toHaveLength(12);
    for (const s of DEMO_VENUE.stores) expect(s.inventory.length, s.id).toBeGreaterThanOrEqual(8);
  });

  it("has every stock state, 3-4 deals and exactly one sponsored", () => {
    const stocks = new Set(DEMO_VENUE.stores.flatMap((s) => s.inventory.map((i) => i.stock)));
    expect([...stocks].sort()).toEqual(["in", "low", "out", "unknown"]);
    const deals = DEMO_VENUE.stores.flatMap((s) => ("deal" in s && s.deal ? [s.deal] : []));
    expect(deals.length).toBeGreaterThanOrEqual(3);
    expect(deals.length).toBeLessThanOrEqual(4);
    expect(deals.filter((d) => d.sponsored)).toHaveLength(1);
  });

  it("Northwind Outdoor has compact umbrellas, $12-25, in stock, with the sponsored umbrella deal", () => {
    const nw = DEMO_VENUE.stores.find((s) => s.id === "northwind")!;
    expect(nw.name).toBe("Northwind Outdoor");
    expect(nw.inventory[0]).toMatchObject({ item: "compact umbrella", price: { from: 12, to: 25, currency: "USD" }, stock: "in", model: "umbrella" });
    expect(nw.deal).toMatchObject({ text: "20% off umbrellas today", sponsored: true });
  });

  it("uses every shop on the map exactly once, and every store is reachable step-free", () => {
    const doors = DEMO_VENUE.stores.map((s) => s.entranceNode).sort();
    expect(doors).toEqual(shopsOf(map).map((s) => s.id).sort());
    for (const s of DEMO_VENUE.stores) {
      const r = findRoute(map, "entrance", s.entranceNode, "stepFree");
      expect(r.ok, s.id).toBe(true);
      expect(r.ok && r.legs.some((l) => l.kind === "stairs" || l.kind === "escalator"), s.id).toBe(false);
    }
  });

  it("no store entrance is in the place panel", () => {
    const doors = new Set(DEMO_VENUE.stores.map((s) => s.entranceNode));
    expect(placesOf(map).some((p) => doors.has(p.id))).toBe(false);
  });

  // The Stryker sandbox does not copy Assets/models, so this runs in npm test only.
  const ITEMS_DIR = join(process.cwd(), "Assets", "models", "items");
  it.runIf(existsSync(ITEMS_DIR))("the known model keys are exactly the item GLBs we ship", () => {
    const dir = ITEMS_DIR;
    const glbs = (readdirSync(dir, { recursive: true }) as string[])
      .filter((f) => f.endsWith(".glb"))
      .map((f) => f.replace(/^.*[\\/]/, "").replace(/\.glb$/, ""));
    expect([...ITEM_MODEL_KEYS].sort()).toEqual(glbs.sort());
  });
});

describe("validateVenue: rejects", () => {
  it("a tiny good venue passes", () => {
    expect(errorsOf(tiny())).toEqual([]);
  });

  it("non-objects and missing parts", () => {
    expect(errorsOf(null)).toEqual(["venue must be an object"]);
    expect(errorsOf("x")).toEqual(["venue must be an object"]);
    expect(errorsOf({})).toEqual(["venue.id, venue.name and venue.updated (YYYY-MM-DD) are needed", "stores must be a non-empty list"]);
    const v = tiny();
    v.stores = [];
    expect(errorsOf(v)).toEqual(["stores must be a non-empty list"]);
    v.stores = {};
    expect(errorsOf(v)).toEqual(["stores must be a non-empty list"]);
  });

  it("a bad venue header", () => {
    for (const venue of [{ id: "demo-mall", name: "Demo Mall" }, { id: "demo-mall", name: "", updated: "2026-11-28" }, { id: 3, name: "D", updated: "2026-11-28" }, { id: "demo-mall", name: "D", updated: "Nov 28" }, "demo-mall"]) {
      const v = tiny();
      v.venue = venue;
      expect(errorsOf(v), JSON.stringify(venue)).toEqual(["venue.id, venue.name and venue.updated (YYYY-MM-DD) are needed"]);
    }
  });

  it("a venue for another map", () => {
    const v = tiny();
    v.venue.id = "other-mall";
    expect(errorsOf(v)).toEqual(["venue.id other-mall does not match the map (demo-mall)"]);
  });

  it("store ids: missing, not an object, duplicate", () => {
    const v = tiny();
    v.stores.push(7);
    v.stores.push({ ...store(tiny()), id: "" });
    v.stores.push({ ...store(tiny()), entranceNode: "pageTurnerDoor", name: "Shop Two" });
    expect(errorsOf(v)).toEqual(["store #1 must be an object", "store #2 needs an id", "duplicate store id s1"]);
  });

  it("name, category and floor", () => {
    const v = tiny();
    store(v).name = "";
    store(v).category = 4;
    store(v).floor = 1.5;
    expect(errorsOf(v)).toEqual(["store s1: name must be text", "store s1: category must be text", "store s1: floor must be a whole number"]);
  });

  it("an entrance that is not a shop node on the map, on the store's floor", () => {
    const cases: Array<[any, string]> = [
      [{ entranceNode: "nowhere" }, "store s1: entrance node nowhere is not on the map"],
      [{ entranceNode: "hall" }, "store s1: entrance node hall is not a shop node"],
      [{ entranceNode: "coffee" }, "store s1: entrance node coffee is not a shop node"],
      [{ entranceNode: "goldenCrustDoor" }, "store s1: entrance node goldenCrustDoor is on floor 2, not 1"],
      [{ entranceNode: undefined }, "store s1: entrance node undefined is not on the map"],
    ];
    for (const [patch, error] of cases) {
      const v = tiny();
      Object.assign(store(v), patch);
      expect(errorsOf(v)).toEqual([error]);
    }
  });

  it("two stores on one entrance", () => {
    const v = tiny();
    v.stores.push({ ...store(tiny()), id: "s2", name: "Shop Two" });
    expect(errorsOf(v)).toEqual(["store s2: entrance node northwindDoor is also used by s1"]);
  });

  it("names and aliases must be unique across stores (case, punctuation and spaces ignored)", () => {
    const v = tiny();
    v.stores.push({ ...store(tiny()), id: "s2", name: "Shop Two", entranceNode: "pageTurnerDoor", aliases: ["shop-one"] });
    expect(errorsOf(v)).toEqual(['store s2: name or alias "shop-one" is also used by s1']);
    const w = tiny();
    store(w).aliases = ["corner"];
    w.stores.push({ ...store(tiny()), id: "s2", name: "Corner", entranceNode: "pageTurnerDoor" });
    expect(errorsOf(w)).toEqual(['store s2: name or alias "Corner" is also used by s1']);
  });

  it("a store may repeat its own name as an alias", () => {
    const v = tiny();
    store(v).aliases = ["shop one", "Shop One"];
    expect(errorsOf(v)).toEqual([]);
  });

  it("lists of names: aliases, tags, services, payment", () => {
    for (const field of ["aliases", "tags", "services", "payment"]) {
      for (const bad of ["x", [""], [3], [null], ["cafe", ""]]) {
        const v = tiny();
        store(v)[field] = bad;
        expect(errorsOf(v), `${field} ${JSON.stringify(bad)}`).toEqual([`store s1: ${field} must be a list of names`]);
      }
    }
  });

  it("bad hours (prefixed with the store)", () => {
    const v = tiny();
    store(v).hours = { "sat-mon": "09:00-10:00", tue: "9-5" };
    expect(errorsOf(v)).toEqual([
      'store s1: hours: "sat-mon" is not a day, a day range or daily',
      'store s1: hours "tue": "9-5" is not HH:MM-HH:MM or closed',
    ]);
    store(v).hours = undefined;
    expect(errorsOf(v)).toEqual(["store s1: hours must be an object"]);
  });

  it("accessibility needs stepFree true/false when given", () => {
    for (const bad of ["yes", { stepFree: "yes" }, {}]) {
      const v = tiny();
      store(v).accessibility = bad;
      expect(errorsOf(v)).toEqual(["store s1: accessibility needs stepFree (true/false)"]);
    }
    const ok = tiny();
    store(ok).accessibility = { stepFree: false, doorWidthCm: 80 };
    expect(errorsOf(ok)).toEqual([]);
  });

  it("faq must be a list of {q, a}", () => {
    for (const bad of ["x", [{ q: "Q?" }], [{ q: "", a: "A" }], [7], [{ q: "Q?", a: "A" }, { q: "Q2?" }]]) {
      const v = tiny();
      store(v).faq = bad;
      expect(errorsOf(v)).toEqual(["store s1: faq must be a list of {q, a}"]);
    }
  });

  it("inventory must be a list of objects with an item name", () => {
    const v = tiny();
    store(v).inventory = "mugs";
    expect(errorsOf(v)).toEqual(["store s1: inventory must be a list"]);
    store(v).inventory = [7, { stock: "in", updated: "2026-11-27" }];
    expect(errorsOf(v)).toEqual(["store s1 item #0 must be an object", "store s1 item #1 needs an item name"]);
  });

  it("stock must be in, low, out or unknown", () => {
    for (const ok of ["in", "low", "out", "unknown"]) {
      const v = tiny();
      item(v).stock = ok;
      expect(errorsOf(v)).toEqual([]);
    }
    for (const bad of ["yes", "", undefined, "IN"]) {
      const v = tiny();
      item(v).stock = bad;
      expect(errorsOf(v)).toEqual(["store s1 item mug: stock must be in, low, out or unknown"]);
    }
  });

  it("every item has an updated date", () => {
    for (const bad of [undefined, "", "x2026-11-27", "2026-11-277", "yesterday", "2026-13-01", "2026-11-32", "2026-00-10", "2026-1-1", "26-11-27"]) {
      const v = tiny();
      item(v).updated = bad;
      expect(errorsOf(v), String(bad)).toEqual(["store s1 item mug: updated must be a date (YYYY-MM-DD)"]);
    }
    for (const ok of ["2026-01-01", "2026-12-31", "2026-10-30", "2026-09-19"]) {
      const v = tiny();
      item(v).updated = ok;
      expect(errorsOf(v), ok).toEqual([]);
    }
  });

  it("price: non-negative from <= to, and a currency", () => {
    for (const bad of [{ from: 5, to: 4, currency: "USD" }, { from: -1, to: 4, currency: "USD" }, { from: 1, to: 4 }, { from: "1", to: 4, currency: "USD" }, { from: 1, to: NaN, currency: "USD" }, { from: 1, to: 4, currency: "" }, 12]) {
      const v = tiny();
      item(v).price = bad;
      expect(errorsOf(v), JSON.stringify(bad)).toEqual(["store s1 item mug: price needs from <= to (numbers, 0 or more) and a currency"]);
    }
    for (const ok of [{ from: 0, to: 0, currency: "USD" }, { from: 4, to: 4, currency: "USD" }, { from: 1.5, to: 2, currency: "EUR" }]) {
      const v = tiny();
      item(v).price = ok;
      expect(errorsOf(v)).toEqual([]);
    }
  });

  it("model keys must be in the list we pass in", () => {
    const v = tiny();
    item(v).model = "mug";
    expect(errorsOf(v, ["mug"])).toEqual([]);
    expect(errorsOf(v, ["bag"])).toEqual(["store s1 item mug: unknown model mug"]);
    item(v).model = "";
    expect(errorsOf(v, ["mug"])).toEqual(["store s1 item mug: unknown model "]);
  });

  it("item aliases and tags are lists of names; plural and category are text", () => {
    const v = tiny();
    item(v).aliases = [""];
    item(v).tags = "x";
    item(v).plural = "";
    item(v).category = 3;
    expect(errorsOf(v)).toEqual([
      "store s1 item mug: aliases must be a list of names",
      "store s1 item mug: tags must be a list of names",
      "store s1 item mug: plural must be text",
      "store s1 item mug: category must be text",
    ]);
  });

  it("deals: text, until date, sponsored flag; items must be in the inventory", () => {
    for (const bad of [{ text: "", until: "2026-12-31", sponsored: false }, { text: "10% off", until: "soon", sponsored: false }, { text: "10% off", until: "2026-12-31" }, { text: "10% off", until: "2026-12-31", sponsored: "yes" }, "10% off"]) {
      const v = tiny();
      store(v).deal = bad;
      expect(errorsOf(v), JSON.stringify(bad)).toEqual(["store s1: deal needs text, until (YYYY-MM-DD) and sponsored (true/false)"]);
    }
    const v = tiny();
    store(v).deal = { text: "10% off mugs", until: "2026-12-31", sponsored: true, items: ["mug", "teapot"] };
    expect(errorsOf(v)).toEqual(["store s1: deal item teapot is not in the inventory"]);
    store(v).deal.items = "mug";
    expect(errorsOf(v)).toEqual(["store s1: deal items must be a list of names"]);
    store(v).deal.items = ["mug"];
    expect(errorsOf(v)).toEqual([]);
  });

  it("collects errors from several stores", () => {
    const v = clone();
    v.stores[0].inventory[0].stock = "plenty";
    v.stores[11].floor = 1;
    expect(errorsOf(v)).toEqual([
      "store northwind item compact umbrella: stock must be in, low, out or unknown",
      "store aurora: entrance node auroraDoor is on floor 2, not 1",
    ]);
  });
});
