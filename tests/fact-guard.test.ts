// Owns: tests for FactGuard (FACT lines for an LLM prompt; a reply naming a store, number, stock state, deal or open state not in the facts is rejected).  Talks to: FactGuard, StoreQuery, VenueValidator, MapValidator, demo map + venue.  Must not: touch Lens or call an LLM.
import { describe, expect, it } from "vitest";
import { checkReply, factLines, replyGuard } from "../Assets/Scripts/core/FactGuard";
import { validateMap } from "../Assets/Scripts/core/MapValidator";
import { askStore } from "../Assets/Scripts/core/StoreQuery";
import { validateVenue } from "../Assets/Scripts/core/VenueValidator";
import { ITEM_MODEL_KEYS } from "../Assets/Scripts/core/VenueTypes";
import { DEMO_MALL } from "../Assets/Scripts/core/maps/demoMall";
import { DEMO_VENUE } from "../Assets/Scripts/core/maps/demoVenue";

const m = validateMap(DEMO_MALL);
if (!m.ok) throw new Error("bad map");
const v = validateVenue(DEMO_VENUE, m.map, ITEM_MODEL_KEYS);
if (!v.ok) throw new Error(v.errors.join("\n"));
const venue = v.venue;
const SAT_2PM = { day: 6, minutes: 840, date: "2026-11-28" };
const SUN_7PM = { day: 0, minutes: 19 * 60, date: "2026-11-29" };

const facts = (query: string, time = SAT_2PM, ask?: "open-now" | "opens" | "closes" | "hours") => askStore(venue, { query, ask }, time).facts;
const umbrella = facts("umbrellas");
const check = (reply: string, f = umbrella) => checkReply(reply, f, venue);

describe("factLines (plain sentences for the LLM prompt)", () => {
  it("an item with a sponsored deal", () => {
    expect(factLines(umbrella)).toEqual([
      "Northwind Outdoor (floor 1) has compact umbrellas: $12–25, in stock.",
      "Northwind Outdoor deal: 20% off umbrellas today (sponsored).",
    ]);
  });
  it("unknown and low stock, no price, a non-sponsored deal", () => {
    expect(factLines(facts("umbrellas", SUN_7PM))[1]).toBe("Northwind Outdoor is closed now, opens at 9 am tomorrow.");
    expect(factLines(umbrella).some((l) => l.includes("closed"))).toBe(false);
    expect(factLines(facts("headlamp"))).toEqual(["Northwind Outdoor (floor 1) has headlamps: $22, stock unknown."]);
    expect(factLines(facts("boots"))).toEqual(["Stride Works Shoes (floor 2) has leather boots: $80–150, only a few left.", "Stride Works Shoes deal: Free sports socks with any pair of shoes."]);
  });
  it("a store: open now / closed now / no hours", () => {
    expect(factLines(facts("northwind"))).toEqual([
      "Northwind Outdoor is on floor 1: open today 9 am to 9 pm; open now, until 9 pm.",
      "Northwind Outdoor deal: 20% off umbrellas today (sponsored).",
    ]);
    expect(factLines(facts("aurora", SUN_7PM))).toEqual(["Aurora Beauty is on floor 2: closed today; closed now, opens at 10 am tomorrow."]);
    const bare = JSON.parse(JSON.stringify(venue));
    bare.stores[2].hours = {};
    expect(factLines(askStore(bare, { query: "voltbox" }, SAT_2PM).facts)).toEqual([
      "Voltbox Electronics is on floor 1: no opening hours listed.",
      "Voltbox Electronics deal: 15% off headphones this week.",
    ]);
  });
  it("a store that does not list the item", () => {
    expect(factLines(facts("socks at voltbox"))[0]).toBe("Voltbox Electronics doesn't list socks.");
  });
  it("nothing found gives no lines", () => {
    expect(factLines(facts("surfboards"))).toEqual([]);
  });
});

describe("checkReply: grounded replies pass", () => {
  it.each([
    "Good news! Northwind Outdoor has compact umbrellas for $12 to $25, and they're in stock.",
    "Northwind Outdoor on floor 1 sells umbrellas from 12 to 25 dollars. There's a 20% off deal today!",
    "Yes: Northwind sells compact umbrellas, in stock.",
    "You can get one at the outdoor shop on floor 1.",
    "Sure thing. Want me to take you there?",
  ])("%s", (reply) => {
    expect(check(reply)).toEqual({ ok: true });
  });

  it("every template answer passes its own guard", () => {
    const questions: Array<[string, any?, any?]> = [
      ["umbrellas"], ["socks"], ["boots"], ["headlamp"], ["phone chargers"], ["tiramisu"], ["croissants"], ["umbrellas at the corner market"],
      ["socks at voltbox"], ["northwind"], ["northwind", SUN_7PM], ["gifts"], ["surfboards"], ["laptop"], ["soda"],
      ["northwind", SAT_2PM, "open-now"], ["northwind", SUN_7PM, "open-now"], ["the bakery", SAT_2PM, "closes"], ["frostbite", SAT_2PM, "hours"],
      ["bloom house", SUN_7PM, "opens"], ["aurora", SUN_7PM, "hours"],
    ];
    for (const [query, time, ask] of questions) {
      const a = askStore(venue, { query, ask }, time ?? SAT_2PM);
      expect(checkReply(a.text, a.facts, venue), `${query} ${ask ?? ""}`).toEqual({ ok: true });
    }
  });
});

describe("checkReply: invented things are rejected", () => {
  it("a store of this mall that is not in the facts", () => {
    expect(check("Voltbox Electronics has umbrellas too.")).toMatchObject({ ok: false, reason: "store" });
    expect(check("The bakery sells umbrellas.")).toMatchObject({ ok: false, reason: "store" });
    expect(check("Try golden crust.")).toMatchObject({ ok: false, reason: "store" });
  });

  it("a store name that is not in this mall at all", () => {
    expect(check("Rainy Days Shop has umbrellas.")).toMatchObject({ ok: false, reason: "store" });
    expect(check("Try the Mega Outlet on floor 1.")).toMatchObject({ ok: false, reason: "store" });
    expect(check("The Store is close by, and Northwind Outdoor has umbrellas.")).toEqual({ ok: true });
  });

  it("a price (or any number) not in the facts", () => {
    expect(check("Northwind Outdoor has compact umbrellas for $10.")).toMatchObject({ ok: false, reason: "number" });
    expect(check("Umbrellas are $12–30 at Northwind Outdoor.")).toMatchObject({ ok: false, reason: "number" });
    expect(check("Northwind Outdoor is on floor 3.")).toMatchObject({ ok: false, reason: "number" });
    expect(check("Umbrellas cost $12.50.")).toMatchObject({ ok: false, reason: "number" });
    expect(check("Umbrellas cost $12.00 to $25.")).toEqual({ ok: true });
    expect(check("Laptops are $1,299 at most.", facts("laptop"))).toEqual({ ok: true });
    expect(check("Laptops are $1,399 at most.", facts("laptop"))).toMatchObject({ ok: false, reason: "number" });
  });

  it("a stock state the facts do not say", () => {
    expect(check("Sorry, umbrellas are sold out.")).toMatchObject({ ok: false, reason: "stock" });
    expect(check("Only a few umbrellas left!")).toMatchObject({ ok: false, reason: "stock" });
    const tiramisu = facts("tiramisu");
    expect(check("Slice Society Pizza has tiramisu in stock.", tiramisu)).toMatchObject({ ok: false, reason: "stock" });
    expect(check("Slice Society Pizza has tiramisu available.", tiramisu)).toMatchObject({ ok: false, reason: "stock" });
    expect(check("Tiramisu is not in stock at Slice Society Pizza.", tiramisu)).toEqual({ ok: true });
    expect(check("Slice Society Pizza is out of tiramisu: it's unavailable today.", tiramisu)).toEqual({ ok: true });
  });

  it("unknown stays unknown: no in stock, no out of stock", () => {
    const headlamp = facts("headlamp");
    expect(check("Northwind Outdoor has headlamps in stock.", headlamp)).toMatchObject({ ok: false, reason: "stock" });
    expect(check("Headlamps are sold out at Northwind Outdoor.", headlamp)).toMatchObject({ ok: false, reason: "stock" });
    expect(check("Northwind Outdoor lists headlamps for $22; I'm not sure they have any right now.", headlamp)).toEqual({ ok: true });
  });

  it("low stock may be called in stock or only a few left", () => {
    const boots = facts("boots");
    expect(check("Stride Works Shoes has leather boots in stock.", boots)).toEqual({ ok: true });
    expect(check("Stride Works Shoes has only a few leather boots left.", boots)).toEqual({ ok: true });
    expect(check("Stride Works Shoes is sold out of boots.", boots)).toMatchObject({ ok: false, reason: "stock" });
  });

  it("a deal that is not in the facts", () => {
    const headlamp = facts("headlamp");
    expect(check("Headlamps are on sale at Northwind Outdoor today!", headlamp)).toMatchObject({ ok: false, reason: "deal" });
    expect(check("There's a discount on headlamps.", headlamp)).toMatchObject({ ok: false, reason: "deal" });
    expect(check("Northwind Outdoor has a special deal on headlamps.", headlamp)).toMatchObject({ ok: false, reason: "deal" });
    expect(check("Use a coupon for headlamps.", headlamp)).toMatchObject({ ok: false, reason: "deal" });
    expect(check("Get 22% off headlamps.", headlamp)).toMatchObject({ ok: false, reason: "deal" });
    expect(check("There's a promo on umbrellas today.")).toEqual({ ok: true });
    expect(check("Umbrellas are 30% off today.")).toMatchObject({ ok: false, reason: "number" });
  });

  it("an open or closed state the facts do not say", () => {
    const open = facts("northwind");
    const closed = facts("northwind", SUN_7PM);
    expect(check("Northwind Outdoor is closed right now.", open)).toMatchObject({ ok: false, reason: "hours" });
    expect(check("Northwind Outdoor is open now, until 9 pm.", closed)).toMatchObject({ ok: false, reason: "hours" });
    expect(check("Northwind Outdoor is still open.", closed)).toMatchObject({ ok: false, reason: "hours" });
    expect(check("Northwind Outdoor is shut now; it opens at 9 am tomorrow.", closed)).toEqual({ ok: true });
    expect(check("Northwind Outdoor is not open now.", closed)).toEqual({ ok: true });
    expect(check("Northwind Outdoor is open until 9 pm.", open)).toEqual({ ok: true });
    expect(check("It's open now.")).toMatchObject({ ok: false, reason: "hours" });
  });

  it("nothing found: any store or stock claim is invented", () => {
    const none = facts("surfboards");
    expect(check("Sorry, I couldn't find surfboards here.", none)).toEqual({ ok: true });
    expect(check("Northwind Outdoor has surfboards.", none)).toMatchObject({ ok: false, reason: "store" });
    expect(check("Surfboards are in stock somewhere.", none)).toMatchObject({ ok: false, reason: "stock" });
  });

  it("says what was wrong", () => {
    expect(check("Northwind Outdoor has compact umbrellas for $10.")).toEqual({ ok: false, reason: "number", detail: "10" });
    expect(check("Voltbox Electronics has umbrellas too.")).toEqual({ ok: false, reason: "store", detail: "Voltbox Electronics" });
  });
});

describe("replyGuard (the callback the chat gets)", () => {
  it("is true for a grounded reply and false for an invented one", () => {
    const guard = replyGuard(umbrella, venue);
    expect(guard("Northwind Outdoor has umbrellas, $12–25.")).toBe(true);
    expect(guard("Northwind Outdoor has umbrellas, $9.")).toBe(false);
  });
});

describe("checkReply: edges (mutation)", () => {
  it("a made-up name with extra spaces is still caught; a known name after a word is fine", () => {
    expect(check("Rainy  Days  Shop has umbrellas.")).toMatchObject({ ok: false, reason: "store" });
    expect(check("Yes Northwind Outdoor has umbrellas.")).toEqual({ ok: true });
  });

  it.each(["The", "A", "An", "This", "That", "Our", "Your", "Try", "Visit"])("'%s Store' is not a store name", (lead) => {
    expect(check(`${lead} Store is near Northwind Outdoor.`)).toEqual({ ok: true });
  });

  it("stores without aliases: named in a reply, or the only fact", () => {
    const bare: any = JSON.parse(JSON.stringify(venue));
    for (const s of bare.stores) delete s.aliases;
    const f = askStore(bare, { query: "umbrellas" }, SAT_2PM).facts;
    expect(checkReply("Voltbox Electronics has some.", f, bare)).toMatchObject({ ok: false, reason: "store" });
    expect(checkReply("Northwind Outdoor has some.", f, bare)).toEqual({ ok: true });
  });

  it("an item with no price", () => {
    const bare: any = JSON.parse(JSON.stringify(venue));
    delete bare.stores[0].inventory[0].price;
    expect(factLines(askStore(bare, { query: "umbrellas" }, SAT_2PM).facts)[0]).toBe("Northwind Outdoor (floor 1) has compact umbrellas: in stock.");
  });

  it("don't have any (with or without the apostrophe) is an out-of-stock claim", () => {
    expect(check("Sorry, they don't have any umbrellas.")).toMatchObject({ ok: false, reason: "stock" });
    expect(check("Sorry, they dont have any umbrellas.")).toMatchObject({ ok: false, reason: "stock" });
  });

  it("'is open' only claims open at the end of a phrase", () => {
    const closed = facts("northwind", SUN_7PM);
    expect(check("Northwind Outdoor is open", closed)).toMatchObject({ ok: false, reason: "hours" });
    expect(check("Northwind Outdoor is open.", closed)).toMatchObject({ ok: false, reason: "hours" });
    expect(check("Northwind Outdoor is open 10 am to 6 pm today.", closed)).toEqual({ ok: true });
  });

  it("says which claim was wrong", () => {
    const open = facts("northwind");
    const closed = facts("northwind", SUN_7PM);
    expect(check("Umbrellas are sold out.")).toEqual({ ok: false, reason: "stock", detail: "out" });
    expect(check("Only a few left.")).toEqual({ ok: false, reason: "stock", detail: "low" });
    expect(check("Headlamps are in stock.", facts("headlamp"))).toEqual({ ok: false, reason: "stock", detail: "in" });
    expect(check("It's open now.", closed)).toEqual({ ok: false, reason: "hours", detail: "open" });
    expect(check("It's closed.", open)).toEqual({ ok: false, reason: "hours", detail: "closed" });
    expect(check("Headlamps are on sale!", facts("headlamp"))).toEqual({ ok: false, reason: "deal", detail: "sale" });
  });
});
