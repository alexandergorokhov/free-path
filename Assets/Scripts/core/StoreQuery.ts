// Owns: answering a store question from venue data: fuzzy item / alias / tag / synonym search, "who sells X", "X at <store>", opening hours for an injected time, top 3 facts + template text (and the text beside the item peek's deal chip) + where to route.  Talks to: VenueTypes, StoreFacts, StoreHours, StoreTemplates, VoiceMatch, MapTypes, IntentRouter (types).  Must not: use AI, read the real clock, throw, or touch Lens.
import { StoreAsk } from "./IntentRouter";
import { MapNode, VenueMap } from "./MapTypes";
import { AbsentFact, ItemFact, StoreAnswer, StoreFact, StoreInfoFact, StoreRef } from "./StoreFacts";
import { VenueTime, WeekHours, openState, parseHours } from "./StoreHours";
import { answerText, hoursText, pluralOf, storeNotFoundText } from "./StoreTemplates";
import { Deal, Store, StoreItem, Venue } from "./VenueTypes";
import { normalizeSpeech, withinOneEdit } from "./VoiceMatch";

export interface StoreQuestion {
  query: string;
  ask?: StoreAsk;
}
export interface StoreContext {
  /** The store the last answer was about: "is it open" means this one. */
  lastStoreId?: string;
}

const MAX_FACTS = 3;
/** Share of the question's words an item / store name must match (one shared word of two is not enough for an item). */
const ITEM_MIN_SHARE = 0.6;
/** For naming a store in an hours question, half the words is enough ("the gelato people"). */
const STORE_MIN_SHARE = 0.5;
/** Share of the name's words that must be matched ("umbrella" matches "compact umbrella"). */
const NAME_MIN_SHARE = 0.5;
const TYPO_MIN_LETTERS = 4;

const STOP_WORDS = ["the", "a", "an", "any", "some", "please", "here", "at", "in", "from", "this", "mall", "today", "now"];
/** Ignored when naming a store in an hours question, so "the moon shop" does not match "toy shop". */
const GENERIC = new Set(["shop", "store"]);
const SYNONYMS: Array<[string, string]> = [
  ["brolly", "umbrella"],
  ["parasol", "umbrella"],
  ["sneaker", "trainer"],
  ["kicks", "trainer"],
  ["shades", "sunglasses"], // else "shades" is one letter off "shake"
  ["cologne", "perfume"],
  ["earphones", "headphones"],
  ["cellphone", "phone"],
  ["candy", "snack"],
  ["sweets", "snack"],
];
const PRONOUNS = ["it", "they", "them", "there", "that", "that store", "that shop", "this store", "this shop", "that place"];

/** Lowercase, drop apostrophes, punctuation to spaces (words as heard). */
function clean(s: string): string {
  return s.toLowerCase().replace(/'/g, "").replace(/[^a-z0-9\s]/g, " ").replace(/\s+/g, " ").trim();
}

/** Simple English singular of a normalized word ("bateries" → "batery", "boxes" → "box", "umbrelas" → "umbrela"). */
function singular(w: string): string {
  if (w.length <= 3) return w;
  if (w.endsWith("ies")) return `${w.slice(0, -3)}y`;
  if (/(s|x|ch|sh)es$/.test(w)) return w.slice(0, -2);
  return w.endsWith("s") ? w.slice(0, -1) : w;
}

const STOP = new Set(STOP_WORDS.map(normalizeSpeech));
function baseKey(word: string): string {
  return singular(normalizeSpeech(word));
}
const SYNONYM = new Map(SYNONYMS.map(([from, to]) => [baseKey(from), baseKey(to)] as const));

interface Term {
  word: string;
  key: string;
}
/** Words that matter, each with its match key (normalized, singular, synonym applied). */
function terms(s: string): Term[] {
  const out: Term[] = [];
  for (const word of s.toLowerCase().replace(/'/g, "").match(/[a-z0-9]+/g) ?? []) {
    if (STOP.has(normalizeSpeech(word))) continue;
    const key = baseKey(word);
    out.push({ word, key: SYNONYM.get(key) ?? key });
  }
  return out;
}
const keys = (s: string) => terms(s).map((t) => t.key);

function same(a: string, b: string): boolean {
  return a === b || (Math.min(a.length, b.length) >= TYPO_MIN_LETTERS && withinOneEdit(a, b));
}

/** [share of the question matched, share of the name matched]; a name with no words scores NaN and never passes. */
function share(query: string[], name: string[]): [number, number] {
  const q = query.filter((w) => name.some((n) => same(w, n))).length;
  const n = name.filter((w) => query.some((h) => same(h, w))).length;
  return [q / query.length, n / name.length];
}

/** Best [q, n] over the names, or null if none passes. */
function bestMatch(query: string[], names: string[], minShare: number): [number, number] | null {
  let best: [number, number] | null = null;
  for (const name of names) {
    const s = share(query, keys(name));
    if (s[0] < minShare || !(s[1] >= NAME_MIN_SHARE)) continue;
    if (best === null || s[0] > best[0] || (s[0] === best[0] && s[1] > best[1])) best = s;
  }
  return best;
}

function ref(s: Store): StoreRef {
  return { id: s.id, name: s.name, floor: s.floor, entranceNode: s.entranceNode };
}

function weekOf(s: Store): WeekHours {
  const r = parseHours(s.hours);
  return r.ok ? r.week : [null, null, null, null, null, null, null];
}

/** The store's deal if it has not ended and (for an item) covers that item. */
function dealFor(s: Store, item: string | null, t: VenueTime): Deal | null {
  const d = s.deal;
  if (!d || (t.date !== undefined && d.until < t.date)) return null;
  if (item !== null && d.items !== undefined && !d.items.includes(item)) return null;
  return d;
}

function itemFact(s: Store, it: StoreItem, t: VenueTime): ItemFact {
  return {
    kind: "item",
    store: ref(s),
    item: it.item,
    plural: pluralOf(it),
    price: it.price ?? null,
    stock: it.stock,
    model: it.model ?? null,
    deal: dealFor(s, it.item, t),
    open: openState(weekOf(s), t),
  };
}

function storeFact(s: Store, t: VenueTime): StoreInfoFact {
  const week = weekOf(s);
  return { kind: "store", store: ref(s), open: openState(week, t), today: week[t.day], deal: dealFor(s, null, t) };
}

/** Tier: item name 4, store name 3, store tag 2, item tag 1. */
interface Candidate {
  tier: number;
  q: number;
  n: number;
  stock: number;
  fact: ItemFact | StoreInfoFact;
}
const STOCK_RANK = { in: 3, low: 2, unknown: 1, out: 0 };

function candidates(venue: Venue, query: string[], t: VenueTime, only: Store | null): Candidate[] {
  const out: Candidate[] = [];
  const add = (tier: number, m: [number, number] | null, fact: ItemFact | StoreInfoFact) => {
    if (m) out.push({ tier, q: m[0], n: m[1], stock: fact.kind === "item" ? STOCK_RANK[fact.stock] : STOCK_RANK.in, fact });
  };
  for (const s of venue.stores) {
    if (only !== null && s !== only) continue;
    for (const it of s.inventory) {
      const byName = bestMatch(query, [it.item, ...(it.aliases ?? [])], ITEM_MIN_SHARE);
      const byTag = bestMatch(query, [...(it.tags ?? []), ...(it.category ? [it.category] : [])], ITEM_MIN_SHARE);
      add(byName ? 4 : 1, byName ?? byTag, itemFact(s, it, t));
    }
    if (only !== null) continue;
    const byName = bestMatch(query, [s.name, ...(s.aliases ?? [])], ITEM_MIN_SHARE);
    const byTag = bestMatch(query, [...(s.tags ?? []), s.category], ITEM_MIN_SHARE);
    add(byName ? 3 : 2, byName ?? byTag, storeFact(s, t));
  }
  // Stable sort: ties keep venue order (and item order inside a store).
  return out.sort((a, b) => b.tier - a.tier || b.q - a.q || b.n - a.n || b.stock - a.stock);
}

/** Best fact per store, best first, at most 3; out-of-stock items are dropped when anything else is found. */
function topFacts(list: Candidate[], skip: Store | null): Array<ItemFact | StoreInfoFact> {
  const others = list.filter((c) => c.fact.store.id !== skip?.id);
  const available = others.filter((c) => c.stock > 0);
  const pool = available.length > 0 ? available : others;
  const facts: Array<ItemFact | StoreInfoFact> = [];
  for (const c of pool) {
    if (facts.length === MAX_FACTS) break;
    if (!facts.some((f) => f.store.id === c.fact.store.id)) facts.push(c.fact);
  }
  return facts;
}

/** The store named in the question by an exact name or alias (longest wins), and the other words. */
function mentioned(venue: Venue, q: Term[]): { store: Store; rest: Term[] } | null {
  let best: { store: Store; rest: Term[]; size: number } | null = null;
  for (const s of venue.stores) {
    for (const name of [s.name, ...(s.aliases ?? [])]) {
      const k = keys(name);
      for (let i = 0; i + k.length <= q.length; i++) {
        if (!k.every((w, j) => q[i + j].key === w)) continue;
        if (best === null || k.length > best.size) best = { store: s, rest: [...q.slice(0, i), ...q.slice(i + k.length)], size: k.length };
      }
    }
  }
  return best;
}

function finish(facts: StoreFact[], ask: StoreAsk | undefined, text: (lead: ItemFact | StoreInfoFact | null, offer: boolean, skipLeadDeal: boolean) => string): StoreAnswer {
  const shown = facts.filter((f): f is ItemFact | StoreInfoFact => f.kind !== "absent");
  const lead = shown.find((f) => f.kind === "item" && f.stock !== "out") ?? shown[0] ?? null;
  const offerRoute = lead !== null && (lead.kind === "item" ? lead.stock !== "out" : ask === undefined || lead.open.open);
  return {
    found: shown.length > 0,
    text: text(lead, offerRoute, false),
    textBesideChip: text(lead, offerRoute, true),
    facts,
    lead,
    entranceNode: lead?.store.entranceNode ?? null,
    storeId: lead?.store.id ?? null,
    model: lead?.kind === "item" ? lead.model : null,
    deal: lead?.deal ?? null,
    offerRoute,
  };
}

/**
 * What to show and give Pip for an answer: with the item peek's deal chip showing (`chipShown`), the answer and the
 * facts leave the lead's deal out, so the deal is on screen once (the chip keeps "Sponsored"); otherwise as is.
 */
export function answerShown(a: StoreAnswer, chipShown: boolean): { text: string; facts: StoreFact[] } {
  if (!chipShown) return { text: a.text, facts: a.facts };
  return { text: a.textBesideChip, facts: a.facts.map((f) => (f === a.lead ? { ...f, deal: null } : f)) };
}

function findStore(venue: Venue, query: string, ctx: StoreContext): Store | null {
  if (PRONOUNS.includes(clean(query))) return venue.stores.find((s) => s.id === ctx.lastStoreId) ?? null;
  const q = keys(query).filter((k) => !GENERIC.has(k));
  let best: { s: Store; m: [number, number] } | null = null;
  for (const s of venue.stores) {
    const m = bestMatch(q, [s.name, ...(s.aliases ?? [])], STORE_MIN_SHARE);
    if (m && (best === null || m[0] > best.m[0] || (m[0] === best.m[0] && m[1] > best.m[1]))) best = { s, m };
  }
  return best?.s ?? null;
}

/**
 * Answer a store question. `query` is the item or store words ("umbrellas", "umbrellas at the corner market",
 * "northwind"); with `ask` it is an opening-hours question about one store. `time` is "now" at the venue.
 */
export function askStore(venue: Venue, question: StoreQuestion, time: VenueTime, ctx: StoreContext = {}): StoreAnswer {
  const ask = question.ask;
  if (ask !== undefined) {
    const s = findStore(venue, question.query, ctx);
    if (!s) return finish([], ask, () => storeNotFoundText(clean(question.query) || "that"));
    const fact = storeFact(s, time);
    return finish([fact], ask, () => hoursText(fact, ask));
  }

  const q = terms(question.query);
  const say = (facts: StoreFact[], rest: Term[]) =>
    finish(facts, undefined, (lead, offer, skip) => answerText(facts, offer, rest.map((t) => t.word).join(" ") || "that", skip ? lead : null));
  const named = mentioned(venue, q);
  if (named === null) return say(topFacts(candidates(venue, q.map((t) => t.key), time, null), null), q);

  const { store, rest } = named;
  if (rest.length === 0) return say([storeFact(store, time)], rest);
  const restKeys = rest.map((t) => t.key);
  const here = candidates(venue, restKeys, time, store)[0];
  const elsewhere = () => topFacts(candidates(venue, restKeys, time, null), store);
  if (!here) {
    const absent: AbsentFact = { kind: "absent", store: ref(store), item: rest.map((t) => t.word).join(" ") };
    return say([absent, ...elsewhere()], rest);
  }
  if (here.stock > 0) return say([here.fact], rest);
  return say([here.fact, ...elsewhere().filter((f) => f.kind === "store" || f.stock !== "out").slice(0, 1)], rest);
}

/**
 * Shop nodes with their store's name aliases, for routing by voice ("take me to the bakery"):
 * pass `[...placesOf(map), ...storeTargets(venue, map)]` to IntentRouter.handle. The map is not changed.
 */
export function storeTargets(venue: Venue, map: VenueMap): MapNode[] {
  const out: MapNode[] = [];
  for (const s of venue.stores) {
    const node = map.nodes.find((n) => n.id === s.entranceNode);
    if (!node) continue;
    const target: MapNode = { ...node };
    if (s.aliases !== undefined) target.aliases = [...s.aliases];
    out.push(target);
  }
  return out;
}
