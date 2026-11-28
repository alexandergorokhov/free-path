// Owns: the store data shapes (venue.json schema: stores, items, stock, prices, hours, deals) and the item model keys we ship.  Talks to: nothing.  Must not: hold logic or Lens types.

/** in = in stock, low = only a few left, out = out of stock, unknown = we do not know (said as "stock unknown"). */
export type Stock = "in" | "low" | "out" | "unknown";

export interface Price {
  from: number;
  to: number;
  currency: string;
}

export interface StoreItem {
  item: string;
  /** How to say more than one ("sourdough loaves"); else a simple English plural is made. */
  plural?: string;
  aliases?: string[];
  category?: string;
  tags?: string[];
  price?: Price;
  stock: Stock;
  /** YYYY-MM-DD the stock and price were last checked. */
  updated: string;
  /** Item peek: a key from ITEM_MODEL_KEYS (an item GLB). */
  model?: string;
}

export interface Deal {
  text: string;
  /** Last day (YYYY-MM-DD) the deal runs. */
  until: string;
  /** Paid placement: always shown with a "Sponsored" label. */
  sponsored: boolean;
  /** Item names the deal is for; none = the whole store. */
  items?: string[];
}

export interface Accessibility {
  stepFree: boolean;
  doorWidthCm?: number;
  quietHours?: string;
  seating?: boolean;
  hearingLoop?: boolean;
}

export interface Store {
  id: string;
  name: string;
  aliases?: string[];
  category: string;
  tags?: string[];
  floor: number;
  /** A "shop" node on the route graph: where "Take me there" goes. */
  entranceNode: string;
  /** Keys: a day (mon..sun), a Monday-first range (mon-sat) or daily. Values: "HH:MM-HH:MM" or "closed". */
  hours: Record<string, string>;
  accessibility?: Accessibility;
  services?: string[];
  payment?: string[];
  inventory: StoreItem[];
  faq?: { q: string; a: string }[];
  deal?: Deal;
}

export interface Venue {
  venue: { id: string; name: string; updated: string };
  stores: Store[];
}

/** Item GLBs in Assets/models/items (file name without .glb). A test keeps this list equal to the folder. */
export const ITEM_MODEL_KEYS: readonly string[] = [
  "bag", "bear", "books", "croissant", "donutSprinkles", "frappe", "iceCreamCone", "lampRoundTable",
  "laptop", "mug", "pizza", "pottedPlant", "present", "sodaCan", "speakerSmall", "backpack",
  "battery", "headphones", "perfume", "phone", "sunglasses", "trainer", "tshirtFolded", "umbrella",
];
