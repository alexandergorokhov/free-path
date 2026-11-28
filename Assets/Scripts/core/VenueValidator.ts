// Owns: checking raw store data (venue.json) against a validated map and the item models we ship, and turning it into a typed Venue.  Talks to: VenueTypes, MapTypes, StoreHours, VoiceMatch.  Must not: answer questions, throw, or touch Lens.
import { VenueMap } from "./MapTypes";
import { parseHours } from "./StoreHours";
import { Stock, Venue } from "./VenueTypes";
import { normalizeSpeech } from "./VoiceMatch";

export type VenueResult = { ok: true; venue: Venue } | { ok: false; errors: string[] };

const STOCKS: Stock[] = ["in", "low", "out", "unknown"];
const DATE = /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;

function isObject(v: unknown): v is Record<string, any> {
  return typeof v === "object" && v !== null;
}
function isText(v: unknown): v is string {
  return typeof v === "string" && v.length > 0;
}
function isDate(v: unknown): boolean {
  return typeof v === "string" && DATE.test(v);
}
/** Undefined, or a list of non-empty strings. */
function isNameList(v: unknown): boolean {
  return v === undefined || (Array.isArray(v) && v.every(isText));
}
function isAmount(v: unknown): v is number {
  return Number.isFinite(v) && (v as number) >= 0;
}

function checkItem(it: any, where: string, models: readonly string[], fail: (msg: string) => void): void {
  if (!STOCKS.includes(it.stock)) fail(`${where}: stock must be in, low, out or unknown`);
  if (!isDate(it.updated)) fail(`${where}: updated must be a date (YYYY-MM-DD)`);
  const p = it.price;
  if (p !== undefined && !(isObject(p) && isAmount(p.from) && isAmount(p.to) && p.from <= p.to && isText(p.currency))) {
    fail(`${where}: price needs from <= to (numbers, 0 or more) and a currency`);
  }
  if (it.model !== undefined && !models.includes(it.model)) fail(`${where}: unknown model ${it.model}`);
  if (!isNameList(it.aliases)) fail(`${where}: aliases must be a list of names`);
  if (!isNameList(it.tags)) fail(`${where}: tags must be a list of names`);
  if (it.plural !== undefined && !isText(it.plural)) fail(`${where}: plural must be text`);
  if (it.category !== undefined && !isText(it.category)) fail(`${where}: category must be text`);
}

export function validateVenue(raw: unknown, map: VenueMap, models: readonly string[]): VenueResult {
  if (!isObject(raw)) return { ok: false, errors: ["venue must be an object"] };
  const errors: string[] = [];
  const head = raw.venue;
  if (!isObject(head) || !isText(head.id) || !isText(head.name) || !isDate(head.updated)) {
    errors.push("venue.id, venue.name and venue.updated (YYYY-MM-DD) are needed");
  } else if (head.id !== map.venue.id) errors.push(`venue.id ${head.id} does not match the map (${map.venue.id})`);
  if (!Array.isArray(raw.stores) || raw.stores.length === 0) errors.push("stores must be a non-empty list");
  if (!Array.isArray(raw.stores)) return { ok: false, errors };

  const nodes = new Map(map.nodes.map((n) => [n.id, n] as const));
  const ids = new Set<string>();
  const doors = new Map<string, string>();
  const names = new Map<string, string>();
  (raw.stores as unknown[]).forEach((s: any, i: number) => {
    if (!isObject(s)) return errors.push(`store #${i} must be an object`);
    if (!isText(s.id)) return errors.push(`store #${i} needs an id`);
    if (ids.has(s.id)) return errors.push(`duplicate store id ${s.id}`);
    ids.add(s.id);
    const fail = (msg: string) => errors.push(`store ${s.id}: ${msg}`);

    if (!isText(s.name)) fail("name must be text");
    if (!isText(s.category)) fail("category must be text");
    if (!Number.isInteger(s.floor)) fail("floor must be a whole number");
    const door = nodes.get(s.entranceNode);
    if (!door) fail(`entrance node ${s.entranceNode} is not on the map`);
    else if (door.kind !== "shop") fail(`entrance node ${door.id} is not a shop node`);
    else if (Number.isInteger(s.floor) && door.floor !== s.floor) fail(`entrance node ${door.id} is on floor ${door.floor}, not ${s.floor}`);
    else if (doors.has(door.id)) fail(`entrance node ${door.id} is also used by ${doors.get(door.id)}`);
    else doors.set(door.id, s.id);

    for (const field of ["aliases", "tags", "services", "payment"]) {
      if (!isNameList(s[field])) fail(`${field} must be a list of names`);
    }
    if (isText(s.name) && isNameList(s.aliases)) {
      for (const name of [s.name, ...(s.aliases ?? [])]) {
        const key = normalizeSpeech(name);
        const owner = names.get(key);
        if (owner !== undefined && owner !== s.id) fail(`name or alias "${name}" is also used by ${owner}`);
        else names.set(key, s.id);
      }
    }

    const hours = parseHours(s.hours);
    if (!hours.ok) (hours as { errors: string[] }).errors.forEach(fail);
    if (s.accessibility !== undefined && !(isObject(s.accessibility) && typeof s.accessibility.stepFree === "boolean")) {
      fail("accessibility needs stepFree (true/false)");
    }
    if (s.faq !== undefined && !(Array.isArray(s.faq) && s.faq.every((f: any) => isObject(f) && isText(f.q) && isText(f.a)))) {
      fail("faq must be a list of {q, a}");
    }

    const itemNames = new Set<string>();
    if (!Array.isArray(s.inventory)) fail("inventory must be a list");
    else {
      s.inventory.forEach((it: unknown, j: number) => {
        if (!isObject(it)) return errors.push(`store ${s.id} item #${j} must be an object`);
        if (!isText(it.item)) return errors.push(`store ${s.id} item #${j} needs an item name`);
        itemNames.add(it.item);
        checkItem(it, `store ${s.id} item ${it.item}`, models, (msg) => errors.push(msg));
      });
    }

    const deal = s.deal;
    if (deal !== undefined) {
      if (!(isObject(deal) && isText(deal.text) && isDate(deal.until) && typeof deal.sponsored === "boolean")) {
        fail("deal needs text, until (YYYY-MM-DD) and sponsored (true/false)");
      } else if (!isNameList(deal.items)) fail("deal items must be a list of names");
      else for (const name of deal.items ?? []) if (!itemNames.has(name)) fail(`deal item ${name} is not in the inventory`);
    }
  });

  if (errors.length > 0) return { ok: false, errors };
  return { ok: true, venue: raw as Venue };
}
