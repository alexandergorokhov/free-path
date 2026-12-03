// Owns: grounding for LLM replies about stores: plain FACT lines for the prompt, and rejecting a reply that names a store, number, stock state, deal or open state not in the facts.  Talks to: StoreFacts, StoreTemplates, StoreHours, VenueTypes, VoiceMatch.  Must not: call an LLM, answer questions, or touch Lens.
import { StoreFact } from "./StoreFacts";
import { formatTime } from "./StoreHours";
import { formatPrice, nextOpening, stockPhrase } from "./StoreTemplates";
import { Deal, Venue } from "./VenueTypes";
import { normalizeSpeech } from "./VoiceMatch";

export type GuardVerdict = { ok: true } | { ok: false; reason: "store" | "deal" | "number" | "stock" | "hours"; detail: string };

/** A capitalised name ending in a store word ("Rainy Days Shop"): a store name, maybe invented. */
const STORE_NAME = /(?:\b[A-Z][\w'&-]*\s+)+(?:Store|Shop|Outlet|Market|Mart|Boutique|Emporium|Outfitters|Bakery|Books|Electronics|Outdoor|Apparel|Toys|Shoes|Beauty|Gelato|Pizza|Plants)\b/g;
/** Words that can start such a name without being part of it ("The Store"). */
const LEAD_WORDS = new Set(["the", "a", "an", "this", "that", "our", "your", "try", "visit"]);
const DEAL = /\d+ ?% off|\bdiscount|\bsale\b|\bdeals?\b|\bpromo|\bcoupon|\bbogo\b|\bbuy one\b|\bhalf (?:price|off)\b/;
const OUT = /out of stock|sold out|none left|not in stock|not available|unavailable|no longer (?:have|stock|sell)|(?:don'?t|do not) have any/g;
const LOW = /only a few|few left|low stock|low on stock|running low|limited stock|almost gone|last few/g;
const IN = /in stock|\bavailable\b|\bplenty\b/;
const NOT_OPEN = /not open/g;
const CLOSED = /\bclosed\b|\bshut\b/;
const OPEN = /\bopen (?:now|right now|until|till)\b|\b(?:still|currently) open\b|\b(?:is|are) open(?=[.!?,;]|$)/;

/** One plain sentence per fact (and per deal) for the LLM prompt: "answer only from FACTS". */
export function factLines(facts: StoreFact[]): string[] {
  const lines: string[] = [];
  for (const f of facts) {
    const name = f.store.name;
    if (f.kind === "absent") {
      lines.push(`${name} doesn't list ${f.item}.`);
      continue;
    }
    if (f.kind === "item") {
      const price = f.price ? `${formatPrice(f.price)}, ` : "";
      lines.push(`${name} (floor ${f.store.floor}) has ${f.plural}: ${price}${stockPhrase(f.stock)}.`);
      if (!f.open.open && f.open.next) lines.push(`${name} is closed now, opens at ${nextOpening(f.open.next)}.`);
    } else {
      const o = f.open;
      const today = f.today ? `open today ${formatTime(f.today.open)} to ${formatTime(f.today.close)}` : "closed today";
      let state = "no opening hours listed"; // closed with no next opening = never open
      if (o.open) state = `${today}; open now, until ${formatTime(o.closesAt!)}`;
      else if (o.next) state = `${today}; closed now, opens at ${nextOpening(o.next)}`;
      lines.push(`${name} is on floor ${f.store.floor}: ${state}.`);
    }
    if (f.deal) lines.push(dealLine(name, f.deal));
  }
  return lines;
}

function dealLine(name: string, d: Deal): string {
  return `${name} deal: ${d.text}${d.sponsored ? " (sponsored)" : ""}.`;
}

function numbersIn(s: string): string[] {
  return s.replace(/(\d),(?=\d{3}\b)/g, "$1").match(/\d+(?:\.\d+)?/g) ?? [];
}

const no = (reason: "store" | "deal" | "number" | "stock" | "hours", detail: string): GuardVerdict => ({ ok: false, reason, detail });

/** Check a reply (e.g. an LLM rephrase) against the facts it was given. Any doubt → not ok (use the template). */
export function checkReply(reply: string, facts: StoreFact[], venue: Venue): GuardVerdict {
  const factStores = new Set(facts.map((f) => f.store.id));
  const said = ` ${normalizeSpeech(reply)} `;
  for (const s of venue.stores) {
    if (factStores.has(s.id)) continue;
    for (const name of [s.name, ...(s.aliases ?? [])]) {
      if (said.includes(` ${normalizeSpeech(name)} `)) return no("store", s.name);
    }
  }
  const known = venue.stores.filter((s) => factStores.has(s.id)).flatMap((s) => [s.name, ...(s.aliases ?? [])].map(normalizeSpeech));
  for (const m of reply.match(STORE_NAME) ?? []) {
    const words = normalizeSpeech(m).split(" ");
    while (LEAD_WORDS.has(words[0])) words.shift(); // stops at the store word, never a lead word
    const phrase = words.join(" ");
    if (words.length > 1 && !known.some((k) => phrase === k || phrase.endsWith(` ${k}`))) return no("store", m);
  }

  const low = reply.toLowerCase();
  if (DEAL.test(low) && !facts.some((f) => f.kind !== "absent" && f.deal)) return no("deal", low.match(DEAL)![0]);

  const allowed = new Set(factLines(facts).flatMap(numbersIn).map(Number));
  for (const n of numbersIn(low)) if (!allowed.has(Number(n))) return no("number", n);

  const stocks = new Set(facts.map((f) => (f.kind === "item" ? f.stock : null)));
  let rest = low;
  const claims = (re: RegExp) => {
    const hit = rest.match(re) !== null;
    rest = rest.replace(re, " ");
    return hit;
  };
  if (claims(OUT) && !stocks.has("out")) return no("stock", "out");
  if (claims(LOW) && !stocks.has("low")) return no("stock", "low");
  if (IN.test(rest) && !stocks.has("in") && !stocks.has("low")) return no("stock", "in");

  const opens = facts.map((f) => (f.kind === "store" ? f.open.open : null));
  rest = low;
  const closedClaim = claims(NOT_OPEN) || CLOSED.test(rest);
  if (OPEN.test(rest) && !opens.includes(true)) return no("hours", "open");
  if (closedClaim && !opens.includes(false)) return no("hours", "closed");
  return { ok: true };
}

/** The callback the chat gets: true = the reply may be shown, false = use the template. */
export function replyGuard(facts: StoreFact[], venue: Venue): (reply: string) => boolean {
  return (reply) => checkReply(reply, facts, venue).ok;
}
