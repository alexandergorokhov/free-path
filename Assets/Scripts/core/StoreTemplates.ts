// Owns: saying store facts as plain English (template answers that work offline): plurals, prices, stock words, deals, opening times.  Talks to: StoreFacts, StoreHours, VenueTypes.  Must not: search, use AI, or touch Lens.
import { StoreAsk } from "./IntentRouter";
import { StoreFact, StoreInfoFact } from "./StoreFacts";
import { DAY_NAMES, OpenState, formatTime } from "./StoreHours";
import { Deal, Price, Stock, StoreItem } from "./VenueTypes";

const STOCK_WORDS: Record<Stock, string> = {
  in: "in stock",
  low: "only a few left",
  out: "out of stock right now",
  unknown: "stock unknown",
};

export function stockPhrase(stock: Stock): string {
  return STOCK_WORDS[stock];
}

/** The item's given plural, else: ends in s → same, s/x/ch/sh → +es, consonant + y → ies, else +s. */
export function pluralOf(item: StoreItem): string {
  if (item.plural !== undefined) return item.plural;
  const w = item.item;
  if (w.endsWith("s")) return w;
  if (/(x|ch|sh)$/.test(w)) return `${w}es`;
  if (/[^aeiou]y$/.test(w)) return `${w.slice(0, -1)}ies`;
  return `${w}s`;
}

function amount(n: number): string {
  return Number.isInteger(n) ? String(n) : n.toFixed(2);
}

/** "$12–25", "$8", "$3.50", or "5–9 EUR" for other currencies. */
export function formatPrice(p: Price): string {
  const span = p.from === p.to ? amount(p.from) : `${amount(p.from)}–${amount(p.to)}`;
  return p.currency === "USD" ? `$${span}` : `${span} ${p.currency}`;
}

export function dealPhrase(d: Deal): string {
  return d.sponsored ? `${d.text} (Sponsored)` : d.text;
}

/** "9 am today", "10 am tomorrow", "10 am on Tuesday". */
export function nextOpening(next: NonNullable<OpenState["next"]>): string {
  const when = next.inDays === 0 ? "today" : next.inDays === 1 ? "tomorrow" : `on ${DAY_NAMES[next.day]}`;
  return `${formatTime(next.opensAt)} ${when}`;
}

function withDeal(sentence: string, deal: Deal | null): string {
  return deal ? `${sentence} ${dealPhrase(deal)}.` : sentence;
}

function sentence(f: StoreFact, skipDeal = false): string {
  const name = f.store.name;
  if (f.kind === "absent") return `${name} doesn't list ${f.item}.`;
  if (f.kind === "item") {
    const price = f.price ? `, ${formatPrice(f.price)}` : "";
    const closed = !f.open.open && f.open.next ? ` It's closed now (opens ${nextOpening(f.open.next)}).` : "";
    return withDeal(`${name} has ${f.plural}${price}, ${stockPhrase(f.stock)}.${closed}`, skipDeal ? null : f.deal);
  }
  const o = f.open;
  const state = o.open ? `, open now until ${formatTime(o.closesAt!)}` : o.next ? `, closed now (opens ${nextOpening(o.next)})` : "";
  return withDeal(`${name} is on floor ${f.store.floor}${state}.`, skipDeal ? null : f.deal);
}

/** Answer to an opening-hours question about one store. */
export function hoursText(f: StoreInfoFact, ask: StoreAsk): string {
  const name = f.store.name;
  const o = f.open;
  const opens = o.next ? ` It opens at ${nextOpening(o.next)}.` : "";
  if (ask === "open-now") return o.open ? `Yes, ${name} is open now, until ${formatTime(o.closesAt!)}.` : `No, ${name} is closed now.${opens}`;
  if (ask === "closes") return o.open ? `${name} closes at ${formatTime(o.closesAt!)} today.` : `${name} is closed now.${opens}`;
  if (ask === "opens") {
    if (o.open) return `${name} is open now, until ${formatTime(o.closesAt!)}.`;
    return o.next ? `${name} opens at ${nextOpening(o.next)}.` : `${name} has no opening hours listed.`;
  }
  return f.today ? `${name} is open ${formatTime(f.today.open)} to ${formatTime(f.today.close)} today.` : `${name} is closed today.${opens}`;
}

export function notFoundText(what: string): string {
  return `I couldn't find ${what} in this mall.`;
}

export function storeNotFoundText(what: string): string {
  return `I couldn't find a store called ${what} in this mall.`;
}

/** The template answer for item / store facts: one sentence per fact, then "Take me there?" when offered. `skipDealOf`: say that fact's deal nowhere (a chip shows it). */
export function answerText(facts: StoreFact[], offerRoute: boolean, notFound: string, skipDealOf: StoreFact | null = null): string {
  const parts = facts.map((f) => sentence(f, f === skipDealOf));
  if (!facts.some((f) => f.kind !== "absent")) parts.push(notFoundText(notFound));
  if (offerRoute) parts.push("Take me there?");
  return parts.join(" ");
}
