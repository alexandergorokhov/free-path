// Owns: tests for StoreQuery + StoreTemplates (found / not found / out of stock / unknown stock / who sells / opening hours on a fake clock / deals / store targets).  Talks to: StoreQuery, StoreTemplates, VenueValidator, MapValidator, VoiceMatch, demo map + venue.  Must not: touch Lens or read the real clock.
import { describe, expect, it } from "vitest";
import { validateMap } from "../Assets/Scripts/core/MapValidator";
import { answerShown, askStore, storeTargets } from "../Assets/Scripts/core/StoreQuery";
import { formatPrice, nextOpening, pluralOf } from "../Assets/Scripts/core/StoreTemplates";
import { validateVenue } from "../Assets/Scripts/core/VenueValidator";
import { ITEM_MODEL_KEYS, Venue } from "../Assets/Scripts/core/VenueTypes";
import { matchByVoice } from "../Assets/Scripts/core/VoiceMatch";
import { DEMO_MALL } from "../Assets/Scripts/core/maps/demoMall";
import { DEMO_VENUE } from "../Assets/Scripts/core/maps/demoVenue";

const m = validateMap(DEMO_MALL);
if (!m.ok) throw new Error("bad map");
const v = validateVenue(DEMO_VENUE, m.map, ITEM_MODEL_KEYS);
if (!v.ok) throw new Error(v.errors.join("\n"));
const venue = v.venue;

const SUN = 0, MON = 1, SAT = 6;
/** Saturday 28 Nov 2026, 2 pm: every demo store is open. */
const SAT_2PM = { day: SAT, minutes: 14 * 60, date: "2026-11-28" };
const at = (day: number, h: number, min = 0, date = "2026-11-28") => ({ day, minutes: h * 60 + min, date });
const ask = (query: string, time = SAT_2PM) => askStore(venue, { query }, time);

describe("StoreQuery: an item somebody sells", () => {
  it("umbrellas → Northwind Outdoor, price, in stock, sponsored deal, take me there", () => {
    const a = ask("umbrellas");
    expect(a.found).toBe(true);
    expect(a.text).toBe("Northwind Outdoor has compact umbrellas, $12–25, in stock. 20% off umbrellas today (Sponsored). Take me there?");
    expect(a.entranceNode).toBe("northwindDoor");
    expect(a.storeId).toBe("northwind");
    expect(a.model).toBe("umbrella");
    expect(a.deal).toEqual({ text: "20% off umbrellas today", until: "2026-12-31", sponsored: true, items: ["compact umbrella"] });
    expect(a.offerRoute).toBe(true);
    expect(a.facts).toHaveLength(1);
    expect(a.facts[0]).toMatchObject({
      kind: "item",
      store: { id: "northwind", name: "Northwind Outdoor", floor: 1, entranceNode: "northwindDoor" },
      item: "compact umbrella",
      plural: "compact umbrellas",
      price: { from: 12, to: 25, currency: "USD" },
      stock: "in",
      model: "umbrella",
    });
    expect(a.lead).toBe(a.facts[0]);
  });

  it.each(["umbrella", "an umbrella", "any umbrellas please", "brolly", "brollies", "umbrela", "Umbrellas?", "a travel umbrella", "parasol"])(
    "%s also finds the umbrellas",
    (q) => {
      expect(ask(q).storeId).toBe("northwind");
      expect(ask(q).facts[0]).toMatchObject({ kind: "item", item: "compact umbrella" });
    },
  );

  it("synonyms: shades → sunglasses, sneakers → trainers, cologne → perfume, earphones → headphones, mobile → phone", () => {
    expect(ask("shades").facts[0]).toMatchObject({ item: "sunglasses", store: { id: "threadline" } });
    expect(ask("sneakers").facts[0]).toMatchObject({ item: "running trainer", store: { id: "strideworks" } });
    expect(ask("cologne").facts[0]).toMatchObject({ item: "perfume", store: { id: "aurora" } });
    expect(ask("earphones").facts[0]).toMatchObject({ item: "wireless headphones", store: { id: "voltbox" } });
    expect(ask("a mobile").facts[0]).toMatchObject({ item: "smartphone", store: { id: "voltbox" } });
  });

  it("who sells X: one fact per store, best first, at most 3", () => {
    const a = ask("socks");
    expect(a.facts.map((f) => [f.store.id, f.kind === "item" && f.item])).toEqual([
      ["threadline", "socks"],
      ["strideworks", "sports socks"],
    ]);
    expect(a.text).toBe(
      "Threadline Apparel has socks, $6–12, in stock. Stride Works Shoes has sports socks, $8, in stock. Free sports socks with any pair of shoes. Take me there?",
    );
    expect(a.entranceNode).toBe("threadlineDoor");
  });

  it("an item low on stock says only a few left (a deal for the whole store is shown)", () => {
    expect(ask("boots").text).toBe("Stride Works Shoes has leather boots, $80–150, only a few left. Free sports socks with any pair of shoes. Take me there?");
  });

  it("unknown stock stays unknown", () => {
    const a = ask("headlamp");
    expect(a.text).toBe("Northwind Outdoor has headlamps, $22, stock unknown. Take me there?");
    expect(a.facts[0]).toMatchObject({ stock: "unknown" });
    expect(a.model).toBe(null);
    expect(a.deal).toBe(null);
    expect(a.offerRoute).toBe(true);
  });

  it("in stock is listed before unknown stock", () => {
    const a = ask("phone chargers");
    expect(a.facts.map((f) => f.store.id)).toEqual(["voltbox", "cornermarket"]);
    expect(a.text).toBe("Voltbox Electronics has power banks, $25–40, in stock. Daily Corner Market has phone chargers, $15, stock unknown. Take me there?");
  });

  it("a deal for other items of the store is not shown", () => {
    const a = ask("backpack");
    expect(a.text).toBe("Northwind Outdoor has hiking backpacks, $45–89, in stock. Take me there?");
    expect(a.deal).toBe(null);
  });

  it("an item at a store that is closed now says so, and when it opens", () => {
    expect(ask("umbrellas", at(MON, 8)).text).toBe(
      "Northwind Outdoor has compact umbrellas, $12–25, in stock. It's closed now (opens 9 am today). 20% off umbrellas today (Sponsored). Take me there?",
    );
    expect(ask("umbrellas", at(SUN, 19)).text).toContain("It's closed now (opens 9 am tomorrow).");
    expect(ask("umbrellas").text).not.toContain("closed");
  });

  it("a non-sponsored deal has no label; cents are kept", () => {
    expect(ask("croissants").text).toBe("Golden Crust Bakery has croissants, $3.50, in stock. 2 croissants for $5 before 11 am. Take me there?");
    expect(ask("croissants").deal?.sponsored).toBe(false);
  });

  it("a deal past its date is not shown", () => {
    const a = ask("umbrellas", at(SAT, 14, 0, "2027-01-02"));
    expect(a.text).toBe("Northwind Outdoor has compact umbrellas, $12–25, in stock. Take me there?");
    expect(a.deal).toBe(null);
    expect(ask("umbrellas", at(SAT, 14, 0, "2026-12-31")).deal?.sponsored).toBe(true);
    expect(askStore(venue, { query: "umbrellas" }, { day: SAT, minutes: 840 }).deal?.sponsored).toBe(true);
  });
});

describe("StoreQuery: out of stock", () => {
  it("out of stock everywhere: say so, no route offer", () => {
    const a = ask("tiramisu");
    expect(a.found).toBe(true);
    expect(a.text).toBe("Slice Society Pizza has tiramisu, $6, out of stock right now.");
    expect(a.offerRoute).toBe(false);
    expect(a.entranceNode).toBe("sliceSocietyDoor");
  });

  it("an out-of-stock store is dropped when another store has it", () => {
    expect(ask("umbrellas").facts.map((f) => f.store.id)).toEqual(["northwind"]);
  });

  it("asking one store that is out: say so, then the store that has it in stock", () => {
    const a = ask("umbrellas at the corner market");
    expect(a.text).toBe(
      "Daily Corner Market has compact umbrellas, $10, out of stock right now. Northwind Outdoor has compact umbrellas, $12–25, in stock. 20% off umbrellas today (Sponsored). Take me there?",
    );
    expect(a.facts.map((f) => f.store.id)).toEqual(["cornermarket", "northwind"]);
    expect(a.lead?.store.id).toBe("northwind");
    expect(a.entranceNode).toBe("northwindDoor");
    expect(a.model).toBe("umbrella");
    expect(a.offerRoute).toBe(true);
  });

  it("asking one store that has it: only that store", () => {
    const a = ask("northwind umbrella");
    expect(a.facts.map((f) => f.store.id)).toEqual(["northwind"]);
    const b = ask("sunscreen at daily corner market");
    expect(b.facts.map((f) => f.store.id)).toEqual(["cornermarket"]);
    expect(b.text).toBe("Daily Corner Market has sunscreen, $9, only a few left. Take me there?");
  });

  it("asking one store that does not list it: say so, then who has it", () => {
    const a = ask("socks at voltbox");
    expect(a.text).toBe("Voltbox Electronics doesn't list socks. Threadline Apparel has socks, $6–12, in stock. Stride Works Shoes has sports socks, $8, in stock. Free sports socks with any pair of shoes. Take me there?");
    expect(a.lead?.store.id).toBe("threadline");
    expect(a.facts[0]).toEqual({ kind: "absent", store: { id: "voltbox", name: "Voltbox Electronics", floor: 1, entranceNode: "voltboxDoor" }, item: "socks" });
    const b = ask("surfboards at voltbox");
    expect(b.facts.map((f) => f.kind)).toEqual(["absent"]);
    expect(b.lead).toBe(null);
    expect(b.entranceNode).toBe(null);
    expect(b.found).toBe(false);
    expect(b.text).toBe("Voltbox Electronics doesn't list surfboards. I couldn't find surfboards in this mall.");
  });
});

describe("StoreQuery: not found", () => {
  it("is honest and offers nothing", () => {
    const a = ask("surfboards");
    expect(a).toEqual({ found: false, text: "I couldn't find surfboards in this mall.", textBesideChip: "I couldn't find surfboards in this mall.", facts: [], lead: null, entranceNode: null, storeId: null, model: null, deal: null, offerRoute: false });
  });
  it("an empty question", () => {
    expect(ask("  ").text).toBe("I couldn't find that in this mall.");
    expect(ask("the").text).toBe("I couldn't find that in this mall.");
  });
  it("one shared word is not enough for a two-word item", () => {
    expect(ask("water").facts.map((f) => f.kind === "item" && f.item)).toEqual(["bottled water", "insulated water bottle"]);
    expect(ask("pencil case").found).toBe(false);
  });
});

describe("StoreQuery: a store by name or kind", () => {
  it("a store name gives where it is, open state and its deal", () => {
    const a = ask("northwind");
    expect(a.text).toBe("Northwind Outdoor is on floor 1, open now until 9 pm. 20% off umbrellas today (Sponsored). Take me there?");
    expect(a.facts).toHaveLength(1);
    expect(a.facts[0]).toMatchObject({ kind: "store", store: { id: "northwind" }, open: { open: true, closesAt: 1260 } });
    expect(a.deal?.sponsored).toBe(true);
    expect(a.model).toBe(null);
  });

  it("a closed store says when it opens", () => {
    expect(ask("northwind", at(SUN, 19)).text).toBe("Northwind Outdoor is on floor 1, closed now (opens 9 am tomorrow). 20% off umbrellas today (Sponsored). Take me there?");
  });

  it("an alias or a kind of store works", () => {
    expect(ask("the bakery").storeId).toBe("goldencrust");
    expect(ask("a toy shop").storeId).toBe("cuddlecorner");
    expect(ask("bakry").storeId).toBe("goldencrust");
    expect(ask("rain gear").facts[0]).toMatchObject({ kind: "store", store: { id: "northwind" } });
  });

  it("an item name beats a store name; a store name beats a tag", () => {
    expect(ask("pizza").facts[0]).toMatchObject({ kind: "item", item: "pizza slice" });
    // Aurora's gift set is out of stock, so Aurora comes in as a gifts store (a tag), after the two item matches.
    expect(ask("gifts").facts.map((f) => f.store.id)).toEqual(["cuddlecorner", "pageturner", "aurora"]);
    expect(ask("gifts").facts[2].kind).toBe("store");
  });
});

describe("StoreQuery: opening hours (fake clock)", () => {
  const hours = (query: string, a: "open-now" | "opens" | "closes" | "hours", time = SAT_2PM, lastStoreId?: string) =>
    askStore(venue, { query, ask: a }, time, { lastStoreId });

  it("is it open now", () => {
    expect(hours("northwind", "open-now").text).toBe("Yes, Northwind Outdoor is open now, until 9 pm.");
    expect(hours("northwind", "open-now", at(SUN, 19)).text).toBe("No, Northwind Outdoor is closed now. It opens at 9 am tomorrow.");
    expect(hours("northwind", "open-now", at(MON, 8)).text).toBe("No, Northwind Outdoor is closed now. It opens at 9 am today.");
  });

  it("when does it close", () => {
    expect(hours("the bakery", "closes").text).toBe("Golden Crust Bakery closes at 5 pm today.");
    expect(hours("the bakery", "closes", at(SAT, 18)).text).toBe("Golden Crust Bakery is closed now. It opens at 8 am tomorrow.");
    expect(hours("the gelato people", "closes").text).toBe("Frostbite Gelato closes at 10:30 pm today.");
  });

  it("when does it open", () => {
    expect(hours("aurora", "opens", at(SUN, 12)).text).toBe("Aurora Beauty opens at 10 am tomorrow.");
    expect(hours("aurora", "opens", at(SAT, 12)).text).toBe("Aurora Beauty is open now, until 8 pm.");
    expect(hours("voltbox", "opens", at(MON, 8)).text).toBe("Voltbox Electronics opens at 10 am today.");
    expect(hours("bloom house", "opens", at(SUN, 18)).text).toBe("Bloom House Plants opens at 10 am on Tuesday.");
  });

  it("what are the hours today", () => {
    expect(hours("frostbite", "hours").text).toBe("Frostbite Gelato is open 11 am to 10:30 pm today.");
    expect(hours("bloom house", "hours", at(MON, 12)).text).toBe("Bloom House Plants is closed today. It opens at 10 am tomorrow.");
    expect(hours("northwinds", "hours").text).toBe("Northwind Outdoor is open 9 am to 9 pm today.");
  });

  it("the hours answer carries the store fact and its entrance; no item model", () => {
    const a = hours("northwind", "open-now");
    expect(a.found).toBe(true);
    expect(a.facts).toEqual([
      expect.objectContaining({ kind: "store", store: { id: "northwind", name: "Northwind Outdoor", floor: 1, entranceNode: "northwindDoor" }, today: { open: 540, close: 1260 } }),
    ]);
    expect(a.entranceNode).toBe("northwindDoor");
    expect(a.model).toBe(null);
    expect(a.offerRoute).toBe(true);
    expect(hours("northwind", "open-now", at(SUN, 19)).offerRoute).toBe(false);
  });

  it("it / they / that store means the last store we talked about", () => {
    expect(hours("it", "closes", SAT_2PM, "northwind").text).toBe("Northwind Outdoor closes at 9 pm today.");
    expect(hours("they", "open-now", SAT_2PM, "goldencrust").storeId).toBe("goldencrust");
    expect(hours("that store", "open-now", SAT_2PM, "aurora").storeId).toBe("aurora");
    expect(hours("it", "closes", SAT_2PM, "nope").found).toBe(false);
    expect(hours("it", "closes").found).toBe(false);
  });

  it("a store we do not have", () => {
    const a = hours("the moon shop", "open-now");
    expect(a.found).toBe(false);
    expect(a.text).toBe("I couldn't find a store called the moon shop in this mall.");
    expect(a.facts).toEqual([]);
    expect(hours("", "open-now").text).toBe("I couldn't find a store called that in this mall.");
  });

  it("a store with no hours at all", () => {
    const bare: Venue = JSON.parse(JSON.stringify(venue));
    bare.stores[0].hours = {};
    const q = (a: "open-now" | "opens" | "closes" | "hours") => askStore(bare, { query: "northwind", ask: a }, SAT_2PM).text;
    expect(q("open-now")).toBe("No, Northwind Outdoor is closed now.");
    expect(q("opens")).toBe("Northwind Outdoor has no opening hours listed.");
    expect(q("closes")).toBe("Northwind Outdoor is closed now.");
    expect(q("hours")).toBe("Northwind Outdoor is closed today.");
    expect(askStore(bare, { query: "northwind" }, SAT_2PM).text).toBe("Northwind Outdoor is on floor 1. 20% off umbrellas today (Sponsored). Take me there?");
  });
});

describe("StoreQuery: ranking (hand-made venue)", () => {
  function mugVenue(stocks: string[]): Venue {
    return {
      venue: { id: "t", name: "T", updated: "2026-11-28" },
      stores: stocks.map((stock, i) => ({
        id: `s${i}`,
        name: `Shop ${"ABCDEFG"[i]}`,
        category: "misc",
        floor: 1,
        entranceNode: `d${i}`,
        hours: { daily: "09:00-17:00" },
        inventory: [{ item: "mug", stock, updated: "2026-11-27" }],
      })) as Venue["stores"],
    };
  }

  it("orders in > low > unknown, keeps the venue order on ties, caps at 3, drops out of stock", () => {
    const a = askStore(mugVenue(["out", "unknown", "low", "in", "in"]), { query: "mug" }, SAT_2PM);
    expect(a.facts.map((f) => f.store.id)).toEqual(["s3", "s4", "s2"]);
    expect(a.text).toBe("Shop D has mugs, in stock. Shop E has mugs, in stock. Shop C has mugs, only a few left. Take me there?");
  });

  it("all out: up to 3 stores that are out", () => {
    const a = askStore(mugVenue(["out", "out", "out", "out"]), { query: "mugs" }, SAT_2PM);
    expect(a.facts.map((f) => f.store.id)).toEqual(["s0", "s1", "s2"]);
    expect(a.offerRoute).toBe(false);
    expect(a.lead?.store.id).toBe("s0");
  });

  it("a closer name match wins over stock", () => {
    const t = mugVenue(["out", "in"]);
    t.stores[0].inventory[0] = { item: "travel mug", stock: "in", updated: "2026-11-27" };
    t.stores[1].inventory[0] = { item: "mug", stock: "low", updated: "2026-11-27" };
    expect(askStore(t, { query: "travel mug" }, SAT_2PM).facts.map((f) => f.store.id)).toEqual(["s0"]);
    expect(askStore(t, { query: "mug" }, SAT_2PM).facts.map((f) => f.store.id)).toEqual(["s1", "s0"]);
  });

  it("the best item of a store is used, not the first one listed", () => {
    const t = mugVenue(["in"]);
    t.stores[0].inventory = [
      { item: "mug rack", stock: "in", updated: "2026-11-27" },
      { item: "mug", stock: "in", updated: "2026-11-27", model: "mug" },
    ];
    expect(askStore(t, { query: "mug" }, SAT_2PM).facts[0]).toMatchObject({ item: "mug", model: "mug" });
  });

  it("tags and categories of items are found last", () => {
    const t = mugVenue(["in", "in"]);
    t.stores[0].inventory[0] = { item: "teapot", tags: ["kitchen"], stock: "in", updated: "2026-11-27" };
    t.stores[1].inventory[0] = { item: "pan", category: "kitchen", stock: "in", updated: "2026-11-27" };
    expect(askStore(t, { query: "kitchen" }, SAT_2PM).facts.map((f) => f.kind === "item" && f.item)).toEqual(["teapot", "pan"]);
  });

  it("a price in another currency, and no price at all", () => {
    const t = mugVenue(["in", "in"]);
    t.stores[0].inventory[0].price = { from: 12, to: 25, currency: "EUR" };
    expect(askStore(t, { query: "mug" }, SAT_2PM).text).toBe("Shop A has mugs, 12–25 EUR, in stock. Shop B has mugs, in stock. Take me there?");
  });
});

describe("StoreTemplates", () => {
  it.each([
    ["compact umbrella", "compact umbrellas"],
    ["gift box", "gift boxes"],
    ["peach", "peaches"],
    ["hair brush", "hair brushes"],
    ["berry", "berries"],
    ["toy", "toys"],
    ["sunglasses", "sunglasses"],
    ["kiwi", "kiwis"],
  ])("plural of %s is %s", (name, plural) => {
    expect(pluralOf({ item: name, stock: "in", updated: "2026-11-27" })).toBe(plural);
  });
  it("a given plural wins", () => {
    expect(pluralOf({ item: "sourdough loaf", plural: "sourdough loaves", stock: "in", updated: "2026-11-27" })).toBe("sourdough loaves");
  });
  it.each([
    [{ from: 12, to: 25, currency: "USD" }, "$12–25"],
    [{ from: 8, to: 8, currency: "USD" }, "$8"],
    [{ from: 1.25, to: 2, currency: "USD" }, "$1.25–2"],
    [{ from: 3.5, to: 3.5, currency: "USD" }, "$3.50"],
    [{ from: 499, to: 1299, currency: "USD" }, "$499–1299"],
    [{ from: 0, to: 0, currency: "USD" }, "$0"],
    [{ from: 5, to: 9, currency: "EUR" }, "5–9 EUR"],
  ])("price %j reads %s", (price, text) => {
    expect(formatPrice(price)).toBe(text);
  });
});

describe("storeTargets (route by voice to a store)", () => {
  const targets = storeTargets(venue, m.map);
  it("one target per store: its shop node with the store's aliases", () => {
    expect(targets).toHaveLength(12);
    const nw = targets.find((t) => t.id === "northwindDoor")!;
    expect(nw).toMatchObject({ kind: "shop", label: "Northwind Outdoor", floor: 1, aliases: ["northwind", "outdoor shop", "outdoor store"] });
    expect(m.map.nodes.find((n) => n.id === "northwindDoor")!.aliases).toBeUndefined();
  });
  it("lets 'take me to the bakery' find the bakery door", () => {
    expect(matchByVoice("the bakery", targets)?.id).toBe("goldenCrustDoor");
    expect(matchByVoice("page turner", targets)?.id).toBe("pageTurnerDoor");
  });
  it("skips a store whose entrance is not on the map; a store with no aliases gets none", () => {
    const t: Venue = JSON.parse(JSON.stringify(venue));
    t.stores[0].entranceNode = "ghost";
    delete t.stores[1].aliases;
    const out = storeTargets(t, m.map);
    expect(out).toHaveLength(11);
    expect(out.find((n) => n.id === "pageTurnerDoor")!.aliases).toBeUndefined();
  });
});

describe("StoreQuery: edges (mutation)", () => {
  const item = (name: string, stock = "in", extra: object = {}) => ({ item: name, stock, updated: "2026-11-27", ...extra });
  function shops(...stores: Array<{ name: string; aliases?: string[]; items: any[]; hours?: Record<string, string> }>): Venue {
    return {
      venue: { id: "t", name: "T", updated: "2026-11-28" },
      stores: stores.map((s, i) => ({ id: `s${i}`, name: s.name, aliases: s.aliases, category: "misc", floor: 1, entranceNode: `d${i}`, hours: s.hours ?? { daily: "09:00-17:00" }, inventory: s.items })),
    } as Venue;
  }
  const q = (venue: Venue, query: string) => askStore(venue, { query }, SAT_2PM);

  it.each(["the", "a", "an", "any", "some", "please", "here", "at", "in", "from", "this", "mall", "today", "now"])("'%s' is a filler word", (w) => {
    expect(ask(`${w} surfboards`).text).toBe("I couldn't find surfboards in this mall.");
  });

  it.each([["kicks", "running trainer"], ["cellphone", "smartphone"], ["candy", "snack bar"], ["sweets", "snack bar"]])("synonym %s → %s", (word, found) => {
    expect(ask(word).facts[0]).toMatchObject({ kind: "item", item: found });
  });

  it("several words are kept in the not-found and doesn't-list text; apostrophes and punctuation are dropped", () => {
    expect(ask("pencil cases").text).toBe("I couldn't find pencil cases in this mall.");
    expect(ask("surf boards at voltbox").text).toBe("Voltbox Electronics doesn't list surf boards. I couldn't find surf boards in this mall.");
    expect(ask("surfboards?!").text).toBe("I couldn't find surfboards in this mall.");
    expect(ask("northwind's umbrellas").facts.map((f) => f.store.id)).toEqual(["northwind"]);
    expect(ask("northwind's umbrellas").facts[0].kind).toBe("item");
  });

  it("plural words: -es after x, -ies, and short words stay as they are", () => {
    const v = shops({ name: "Alpha", items: [item("gift box"), item("toy buses"), item("berry")] });
    expect(q(v, "gift boxes").facts[0]).toMatchObject({ item: "gift box" });
    expect(q(v, "bus").facts[0]).toMatchObject({ item: "toy buses" });
    expect(q(v, "berries").facts[0]).toMatchObject({ item: "berry" });
  });

  it("typos need 4 letters in the shorter word", () => {
    expect(ask("bagl").facts[0]).toMatchObject({ item: "bagel" });
    expect(ask("cak").found).toBe(false);
  });

  it("a name list falls back to nothing, never to a made-up name", () => {
    const v = shops({ name: "Alpha", items: [item("mug")] });
    expect(q(v, "stryker was here").found).toBe(false);
    expect(askStore(v, { query: "stryker was here", ask: "open-now" }, SAT_2PM).found).toBe(false);
    expect(ask("Stryker was here").found).toBe(false);
  });

  it("an item's best name counts, wherever it is in the list", () => {
    const first = shops({ name: "Alpha", items: [item("mug", "in", { aliases: ["mug tree"] })] }, { name: "Beta", items: [item("mug")] });
    expect(q(first, "mug").facts.map((f) => f.store.id)).toEqual(["s0", "s1"]);
    const later = shops({ name: "Alpha", items: [item("mug tree", "in", { aliases: ["mug"] })] }, { name: "Beta", items: [item("mug")] });
    expect(q(later, "mug").facts.map((f) => f.store.id)).toEqual(["s0", "s1"]);
  });

  it("X at <store>: only that store's items, the store's tags do not count", () => {
    expect(ask("rain gear at northwind").facts[0]).toMatchObject({ kind: "item", item: "compact umbrella" });
  });

  it("X at <store> when out: the other store's in-stock item, never more of the same store, never another out", () => {
    const same = shops({ name: "Alpha Mugs", items: [item("mug", "out"), item("travel mug")] });
    expect(q(same, "mug at alpha mugs").facts.map((f) => [f.store.id, f.kind === "item" && f.item])).toEqual([["s0", "mug"]]);
    const allOut = shops({ name: "Alpha Shop", items: [item("mug", "out")] }, { name: "Beta Shop", items: [item("mug", "out")] });
    expect(q(allOut, "mug at alpha shop").facts.map((f) => f.store.id)).toEqual(["s0"]);
  });

  it("the longest store name in the question wins; on a tie the first", () => {
    const v = shops({ name: "Corner Mugs", aliases: ["corner"], items: [item("mug")] }, { name: "Daily Corner Market", items: [item("mug")] });
    expect(q(v, "mugs at daily corner market").storeId).toBe("s1");
    const tie = shops({ name: "Alpha", aliases: ["corner"], items: [item("mug")] }, { name: "Beta", aliases: ["corner"], items: [item("mug")] });
    expect(q(tie, "mug at the corner").storeId).toBe("s0");
  });

  it("an hours question picks the best-matching store, first on a tie", () => {
    const hours = (venue: Venue, query: string) => askStore(venue, { query, ask: "open-now" }, SAT_2PM).storeId;
    expect(hours(venue, "corner market")).toBe("cornermarket");
    expect(hours(shops({ name: "Harbor Point", items: [] }, { name: "Harbor", items: [] }), "harbor")).toBe("s1");
    expect(hours(shops({ name: "Harbor", items: [] }, { name: "Harbor Point", items: [] }), "harbor")).toBe("s0");
    expect(hours(shops({ name: "Blue Harbor Point", items: [] }, { name: "Harbor Point", items: [] }), "harbor point")).toBe("s1");
    expect(askStore(venue, { query: "the moon store", ask: "open-now" }, SAT_2PM).found).toBe(false);
  });

  it.each(["it", "they", "them", "there", "that", "that store", "that shop", "this store", "this shop", "that place", "It?", "  That  store "])("'%s' means the last store", (word) => {
    expect(askStore(venue, { query: word, ask: "open-now" }, SAT_2PM, { lastStoreId: "aurora" }).storeId).toBe("aurora");
  });

  it("the store-not-found text cleans the words", () => {
    expect(askStore(venue, { query: "  The   Moon's shop! ", ask: "open-now" }, SAT_2PM).text).toBe("I couldn't find a store called the moons shop in this mall.");
  });

  it("hours that do not parse count as never open", () => {
    const v = shops({ name: "Alpha", items: [], hours: { funday: "x" } });
    expect(askStore(v, { query: "alpha", ask: "open-now" }, SAT_2PM).text).toBe("No, Alpha is closed now.");
  });
});

describe("StoreTemplates: edges (mutation)", () => {
  it("only a final s keeps the word as is; only a final consonant + y becomes ies", () => {
    expect(pluralOf({ item: "scarf", stock: "in", updated: "2026-11-27" })).toBe("scarfs");
    expect(pluralOf({ item: "dryer", stock: "in", updated: "2026-11-27" })).toBe("dryers");
  });
  it.each([[0, "Sunday"], [1, "Monday"], [2, "Tuesday"], [3, "Wednesday"], [4, "Thursday"], [5, "Friday"], [6, "Saturday"]])("next opening on day %i says %s", (day, name) => {
    expect(nextOpening({ inDays: 2, day, opensAt: 600 })).toBe(`10 am on ${name}`);
  });
});

describe("the demo tour's first line routes at once", () => {
  it('"Take me to Northwind" (typed or spoken) routes to the Northwind door, with the store targets joined as TripController does', async () => {
    const { IntentRouter } = await import("../Assets/Scripts/core/IntentRouter");
    const { placesOf } = await import("../Assets/Scripts/core/RouteModel");
    const targets = placesOf(m.map).concat(storeTargets(venue, m.map));
    for (const source of ["typed", "voice"] as const) {
      const r = new IntentRouter().handle("Take me to Northwind", targets, { source, nowS: 0 });
      expect(r.kind).toBe("route");
      expect(r.kind === "route" && r.place.id).toBe("northwindDoor");
    }
  });
});

describe("answerShown: the deal is said once (the item peek's chip, or the answer)", () => {
  it("with the chip showing, the answer leaves the lead's deal out (the chip says it, with Sponsored)", () => {
    const a = ask("umbrellas");
    expect(a.textBesideChip).toBe("Northwind Outdoor has compact umbrellas, $12–25, in stock. Take me there?");
    const shown = answerShown(a, true);
    expect(shown.text).toBe(a.textBesideChip);
    expect(shown.text).not.toContain("Sponsored");
    // Pip's rephrase gets no deal line for it either, so it cannot repeat it.
    expect(shown.facts).toHaveLength(1);
    expect(shown.facts[0]).toMatchObject({ kind: "item", deal: null, item: "compact umbrella" });
    expect(a.facts[0]).toMatchObject({ deal: { sponsored: true } });
  });

  it("with no chip (no model, or none shown), the answer keeps the deal and its Sponsored label", () => {
    const a = ask("umbrellas");
    const shown = answerShown(a, false);
    expect(shown.text).toBe(a.text);
    expect(shown.text).toContain("20% off umbrellas today (Sponsored)");
    expect(shown.facts).toBe(a.facts);
  });

  it("a store answer and a plain (unsponsored) deal follow the same rule", () => {
    const a = ask("northwind");
    expect(a.textBesideChip).toBe("Northwind Outdoor is on floor 1, open now until 9 pm. Take me there?");
    const b = ask("croissants");
    expect(b.deal?.sponsored).toBe(false);
    expect(answerShown(b, true).text).not.toContain(b.deal!.text);
    expect(answerShown(b, false).text).toContain(b.deal!.text);
  });

  it("an answer with no deal reads the same either way", () => {
    const a = ask("surfboards");
    expect(answerShown(a, true)).toEqual({ text: a.text, facts: a.facts });
  });

  it("an hours answer has no deal to leave out", () => {
    const a = askStore(venue, { query: "northwind", ask: "open-now" }, SAT_2PM);
    expect(a.textBesideChip).toBe(a.text);
  });
});
