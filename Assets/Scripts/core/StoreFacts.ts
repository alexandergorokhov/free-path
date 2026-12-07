// Owns: the shapes of store facts and store answers (what StoreQuery found, what the templates and FactGuard read).  Talks to: VenueTypes, StoreHours.  Must not: hold logic or Lens types.
import { DayHours, OpenState } from "./StoreHours";
import { Deal, Price, Stock } from "./VenueTypes";

export interface StoreRef {
  id: string;
  name: string;
  floor: number;
  /** The shop node to route to ("Take me there"). */
  entranceNode: string;
}

/** A store sells this item. */
export interface ItemFact {
  kind: "item";
  store: StoreRef;
  item: string;
  plural: string;
  price: Price | null;
  stock: Stock;
  /** Item peek GLB key, or null. */
  model: string | null;
  /** The store's deal when it covers this item and has not ended. */
  deal: Deal | null;
  /** Whether the store is open now (an item at a closed store says when it opens). */
  open: OpenState;
}

/** Where a store is and whether it is open (for "is X open", "when does X close", or just "X"). */
export interface StoreInfoFact {
  kind: "store";
  store: StoreRef;
  open: OpenState;
  today: DayHours | null;
  deal: Deal | null;
}

/** The person asked one store for an item it does not list. */
export interface AbsentFact {
  kind: "absent";
  store: StoreRef;
  item: string;
}

export type StoreFact = ItemFact | StoreInfoFact | AbsentFact;

export interface StoreAnswer {
  /** True when at least one store sells it / the store asked about exists. */
  found: boolean;
  /** Template answer (works offline). */
  text: string;
  /** The same answer without the lead's deal: shown when the item peek's chip shows that deal (with "Sponsored"). */
  textBesideChip: string;
  /** Best first: at most 3 item or store facts, plus an absent fact first when one store was asked. */
  facts: StoreFact[];
  /** The fact "Take me there" is about: the first item not out of stock, else the first item or store fact. */
  lead: ItemFact | StoreInfoFact | null;
  entranceNode: string | null;
  storeId: string | null;
  /** Item peek model of the lead item, or null. */
  model: string | null;
  /** Deal chip for the lead (show "Sponsored" when sponsored), or null. */
  deal: Deal | null;
  /** True when "Take me there?" makes sense (lead in stock or open). */
  offerRoute: boolean;
}
