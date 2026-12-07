// Owns: tests for MallProps (which furniture models go in each storefront of the preview mall mock-up, and where).  Talks to: MallProps, MallLayout, MapValidator, VenueValidator, the demo map and venue.  Must not: touch Lens.
import { describe, expect, it } from "vitest";
import { MallProp, corridorProps, mallProps, themeFor } from "../Assets/Scripts/core/MallProps";
import { MallBox, MallFloor, mallLayout } from "../Assets/Scripts/core/MallLayout";
import { validateMap } from "../Assets/Scripts/core/MapValidator";
import { validateVenue } from "../Assets/Scripts/core/VenueValidator";
import { DEMO_MALL } from "../Assets/Scripts/core/maps/demoMall";
import { DEMO_VENUE } from "../Assets/Scripts/core/maps/demoVenue";
import { PlanXY } from "../Assets/Scripts/core/PlanFrame";
import { ITEM_MODEL_KEYS, Venue } from "../Assets/Scripts/core/VenueTypes";

const map = (() => {
  const r = validateMap(DEMO_MALL);
  if (!r.ok) throw new Error(r.errors.join("; "));
  return r.map;
})();
const venue = (() => {
  const r = validateVenue(DEMO_VENUE, map, ITEM_MODEL_KEYS);
  if (!r.ok) throw new Error(r.errors.join("; "));
  return r.venue;
})();
const sub = (a: PlanXY, b: PlanXY) => ({ x: a.x - b.x, y: a.y - b.y });
const dot = (a: PlanXY, b: PlanXY) => a.x * b.x + a.y * b.y;

/** A box with its door at (0,0), facing -y (corridor below), going back to y = d. */
const box = (over: Partial<MallBox> = {}): MallBox => {
  const w = over.widthM ?? 6;
  const d = over.depthM ?? 5;
  return {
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
  };
};
const floorOf = (boxes: MallBox[]): MallFloor => ({
  floor: 1,
  plate: [
    { x: -20, y: -20 },
    { x: 20, y: -20 },
    { x: 20, y: 20 },
    { x: -20, y: 20 },
  ],
  strips: [],
  pads: [],
  boxes,
  flights: [],
});
/** Where a prop sits in its box: u across (right of the door looking in is negative), v in from the door. */
const local = (p: MallProp, b: MallBox) => {
  const inward = { x: -b.facing.x, y: -b.facing.y };
  const across = { x: -inward.y, y: inward.x };
  const r = sub(p.at, b.door);
  return { u: dot(r, across), v: dot(r, inward) };
};
const checkInside = (props: MallProp[], boxes: MallBox[]) => {
  for (const p of props) {
    const b = boxes.find((x) => x.id === p.boxId)!;
    const { u, v } = local(p, b);
    expect(Math.abs(u) + p.sizeM / 2).toBeLessThanOrEqual(b.widthM / 2 + 1e-9);
    expect(v - p.sizeM / 2).toBeGreaterThanOrEqual(-1e-9);
    expect(v + p.sizeM / 2).toBeLessThanOrEqual(b.depthM + 1e-9);
  }
};
const checkApart = (props: MallProp[]) => {
  for (let i = 0; i < props.length; i++)
    for (let j = i + 1; j < props.length; j++) {
      const a = props[i];
      const b = props[j];
      const d = Math.hypot(a.at.x - b.at.x, a.at.y - b.at.y);
      expect(d + 1e-9).toBeGreaterThanOrEqual((a.sizeM + b.sizeM) / 2 - 0.25);
    }
};

describe("themeFor", () => {
  it("a shop takes its venue store's category; places by name; lifts and the desk get nothing", () => {
    const ven = venue as Venue;
    expect(themeFor(box({ id: "pageTurnerDoor" }), ven)).toBe("books");
    expect(themeFor(box({ id: "cornerMarketDoor" }), ven)).toBe("convenience");
    expect(themeFor(box({ id: "goldenCrustDoor" }), ven)).toBe("food");
    expect(themeFor(box({ id: "coffee", kind: "place", label: "Coffee" }), ven)).toBe("cafe");
    expect(themeFor(box({ id: "restroom", kind: "place", label: "Restroom" }), ven)).toBe("none");
    expect(themeFor(box({ id: "store", kind: "place", label: "Store" }), ven)).toBe("general");
    expect(themeFor(box({ id: "liftF1", kind: "lift", label: "Lift" }), ven)).toBe("none");
    expect(themeFor(box({ id: "info", kind: "desk", label: "Information desk" }), ven)).toBe("none");
    expect(themeFor(box({ id: "nowhere" }), ven)).toBe("general");
    expect(themeFor(box({ id: "pageTurnerDoor" }), null)).toBe("general");
  });
});

describe("mallProps: one storefront", () => {
  it("a bookshop lines its back wall with bookcases facing the door", () => {
    const b = box();
    const props = mallProps(floorOf([b]), () => "books");
    const back = props.filter((p) => p.model === "bookcaseOpen");
    expect(back.length).toBeGreaterThanOrEqual(3);
    for (const p of back) {
      expect(local(p, b).v).toBeGreaterThan(b.depthM - 1);
      expect(p.facing).toEqual(b.facing);
    }
    checkInside(props, [b]);
    checkApart(props);
  });

  it("keeps the doorway clear: nothing within 0.8 m of the door in front of it (small shops are only 2 m deep)", () => {
    for (const theme of ["books", "convenience", "electronics", "food", "cafe", "clothing", "outdoor", "shoes", "toys", "beauty", "home and garden", "general"]) {
      const b = box();
      for (const p of mallProps(floorOf([b]), () => theme)) {
        const { u, v } = local(p, b);
        expect(Math.abs(u) > 0.8 || v - p.sizeM / 2 > 0.8).toBe(true);
      }
    }
  });

  it("every theme fills a full-size store with at least three props, inside and apart", () => {
    for (const theme of ["books", "convenience", "electronics", "food", "cafe", "clothing", "outdoor", "shoes", "toys", "beauty", "home and garden", "general"]) {
      const b = box();
      const props = mallProps(floorOf([b]), () => theme);
      expect(props.length).toBeGreaterThanOrEqual(3);
      checkInside(props, [b]);
      checkApart(props);
    }
  });

  it("themes look different (market has fridges, café has tables, plant shop has plants)", () => {
    const models = (t: string) => new Set(mallProps(floorOf([box()]), () => t).map((p) => p.model));
    expect(models("convenience").has("kitchenFridgeLarge")).toBe(true);
    expect(models("cafe").has("tableRound")).toBe(true);
    expect(models("cafe").has("kitchenBar")).toBe(true);
    expect(models("home and garden").has("pottedPlant")).toBe(true);
    expect(models("clothing").has("coatRackStanding")).toBe(true);
    expect(models("electronics").has("televisionModern")).toBe(true);
  });

  it("nothing for 'none', and nothing in a shallow wall-front (no room inside)", () => {
    expect(mallProps(floorOf([box()]), () => "none")).toEqual([]);
    expect(mallProps(floorOf([box({ depthM: 0.4, widthM: 2.4 })]), () => "books")).toEqual([]);
  });

  it("works for any facing: positions turn with the box", () => {
    const b = box({
      corners: [
        { x: 0, y: 3 },
        { x: 0, y: -3 },
        { x: 5, y: -3 },
        { x: 5, y: 3 },
      ],
      door: { x: 0, y: 0 },
      facing: { x: -1, y: 0 },
    });
    const props = mallProps(floorOf([b]), () => "books");
    expect(props.length).toBeGreaterThan(0);
    checkInside(props, [b]);
    for (const p of props.filter((x) => x.model === "bookcaseOpen")) {
      expect(p.at.x).toBeGreaterThan(4);
      expect(p.facing).toEqual({ x: -1, y: 0 });
    }
  });

  it("props have unique ids and a positive size", () => {
    const props = mallProps(floorOf([box({ id: "a" }), box({ id: "b2", door: { x: 10, y: 0 }, corners: [{ x: 7, y: 0 }, { x: 13, y: 0 }, { x: 13, y: 5 }, { x: 7, y: 5 }] })]), () => "toys");
    expect(new Set(props.map((p) => p.id)).size).toBe(props.length);
    for (const p of props) expect(p.sizeM).toBeGreaterThan(0);
  });
});

describe("mallProps: the demo mall", () => {
  const ven = venue as Venue;
  for (const floor of [1, 2]) {
    it(`floor ${floor}: every themed store gets props, all inside their boxes and apart`, () => {
      const lay = mallLayout(map, floor);
      const props = mallProps(lay, (b) => themeFor(b, ven));
      for (const b of lay.boxes) {
        const theme = themeFor(b, ven);
        const mine = props.filter((p) => p.boxId === b.id);
        if (theme === "none" || b.depthM < 1.5) expect(mine).toEqual([]);
        else expect(mine.length).toBeGreaterThan(0);
      }
      checkInside(props, lay.boxes);
      checkApart(props);
    });
  }

  // Alex (Dec 6): "a giant chair in the middle of the mall". The Kenney chair is 0.2 m wide and 0.47 m tall: fitting its
  // width to 0.45 m made it 1.06 m tall, three times the table beside it. Fitted heights come from the models' own sizes.
  it("chairs stand about chair height (under 0.8 m), no lower than the tables", () => {
    const MODEL: Record<string, [number, number]> = { chair: [0.2, 0.47], tableRound: [0.8, 0.367] };
    const height = (pr: MallProp) => (pr.sizeM / MODEL[pr.model][0]) * MODEL[pr.model][1];
    const all = [1, 2].flatMap((fl) => mallProps(mallLayout(map, fl), (b) => themeFor(b, ven)));
    const chairs = all.filter((pr) => pr.model === "chair");
    const tables = all.filter((pr) => pr.model === "tableRound");
    expect(chairs.length).toBeGreaterThan(0);
    for (const c of chairs) {
      expect(height(c)).toBeLessThanOrEqual(0.8);
      expect(height(c)).toBeGreaterThanOrEqual(0.6);
      for (const t of tables) expect(height(c)).toBeGreaterThanOrEqual(height(t));
    }
  });

  // The real giant (Dec 7 take): Kenney's "bench" is a chair-shaped seat, 0.4 m wide and 0.47 m tall. Fitted 1.2 m wide it
  // stood 1.41 m tall beside the route. Seats in corridors and shops stay seat height.
  it("benches stand seat height (under 0.9 m), in corridors and in shops", () => {
    const height = (pr: MallProp) => (pr.sizeM / 0.4) * 0.47;
    const all = [1, 2].flatMap((fl) => {
      const lay = mallLayout(map, fl);
      return [...mallProps(lay, (b) => themeFor(b, ven)), ...corridorProps(lay)];
    });
    const benches = all.filter((pr) => pr.model === "bench");
    expect(benches.length).toBeGreaterThan(0);
    for (const b of benches) expect(height(b)).toBeLessThanOrEqual(0.9);
  });

  it("is the same every time", () => {
    const lay = mallLayout(map, 1);
    expect(mallProps(lay, (b) => themeFor(b, ven))).toEqual(mallProps(lay, (b) => themeFor(b, ven)));
  });
});
