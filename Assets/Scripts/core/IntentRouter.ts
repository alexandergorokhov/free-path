// Owns: sorting one spoken or typed phrase into route / store question (items, or opening hours) / command / companion chat, and the echo guard (voice heard while our own clip plays is dropped).  Talks to: VoiceMatch, MapTypes.  Must not: route, answer, use AI, or touch Lens.
import { MapNode } from "./MapTypes";
import { matchByVoice } from "./VoiceMatch";

/** Voice heard this long after a clip ends is still our own echo: ASR finalises ~0.9 s after speech stops (VoiceListener), plus margin. */
export const ECHO_TAIL_S = 1.2;
/** A bare place name ("coffee", "the cafe please") routes when the phrase has at most this many words and matches exactly (no typos: "stop" is not "shop"). */
const BARE_MAX_WORDS = 3;

export type Command = "stop" | "repeat" | "mute" | "menu" | "hideMenu";
/** An opening-hours question about a store; item questions ("who sells X") have no ask. */
export type StoreAsk = "open-now" | "opens" | "closes" | "hours";
export type Intent =
  | { kind: "route"; place: MapNode }
  | { kind: "route-unknown"; heard: string }
  | { kind: "store"; query: string; ask?: StoreAsk }
  | { kind: "command"; command: Command }
  | { kind: "chat"; text: string }
  | { kind: "ignored"; reason: "echo" | "empty" };
export interface Heard {
  source: "voice" | "typed";
  nowS: number;
}

const COMMANDS: [RegExp, Command][] = [
  [/^(?:please )?(?:stop|cancel)(?: (?:it|that|now|please))*$/, "stop"],
  [/^(?:please )?(?:repeat|again|say (?:that|it) again)(?: (?:that|it|please))*$/, "repeat"],
  [/^(?:please )?(?:mute|be quiet|quiet)(?: (?:please|now))*$/, "mute"],
  [/^(?:pip )?(?:please )?(?:(?:show|open) (?:the )?)?menu(?: please)*$/, "menu"],
  [/^(?:pip )?(?:please )?(?:hide|close) (?:the )?menu(?: please)*$/, "hideMenu"],
];
const OPEN_NOW = /^is (.+?) (?:still )?open(?: (?:now|today|right now))?$/;
const OPEN_CLOSE = /^(?:when|what time) (?:does|do|is) (.+?) (open|clos)(?:e|ing)?(?: (?:today|tonight|tomorrow))?$/;
const HOURS = [/^(?:what are )?(?:the )?(?:opening )?hours (?:for|of) (.+)$/, /^what are (.+?) (?:opening )?hours$/];
const STORE = /^(?:do (?:you|they) (?:have|sell)|does anyone sell|anyone selling|who (?:sells|has)|where can i (?:buy|get|find)|is there) (?:(?:any|some|a|an) )?(.+?)(?: (?:here|nearby|around here))?$/;
const ROUTE = /^(?:(?:please|can you|could you) )*(?:take me to|bring me to|guide me to|lead me to|get me to|navigate to|go to|i want to go to|show me the way to|the way to|which way to|how do i get to|how do i find|how far is|where is|wheres|where are|find) (.+?)(?: please)?$/;

/** Lowercase, drop apostrophes, punctuation to spaces. Letters are kept as heard (no doubled-letter collapsing). */
function clean(s: string): string {
  return s.toLowerCase().replace(/'/g, "").replace(/[^a-z0-9\s]/g, " ").replace(/\s+/g, " ").trim();
}

export class IntentRouter {
  private clipEndS = -Infinity;

  /** One of our clips started playing for `durationS`. */
  clipStarted(nowS: number, durationS: number): void {
    this.clipEndS = Math.max(this.clipEndS, nowS + durationS);
  }

  /** The clip was stopped before its end. */
  clipStopped(nowS: number): void {
    this.clipEndS = Math.min(this.clipEndS, nowS);
  }

  /** True while voice input would be dropped as echo. */
  guarding(nowS: number): boolean {
    return nowS <= this.clipEndS + ECHO_TAIL_S;
  }

  handle(phrase: string, places: MapNode[], heard: Heard): Intent {
    if (heard.source === "voice" && this.guarding(heard.nowS)) return { kind: "ignored", reason: "echo" };
    const text = clean(phrase);
    if (text === "") return { kind: "ignored", reason: "empty" };
    for (const [re, command] of COMMANDS) if (re.test(text)) return { kind: "command", command };
    const now = text.match(OPEN_NOW);
    if (now) return { kind: "store", query: now[1], ask: "open-now" };
    const when = text.match(OPEN_CLOSE);
    if (when) return { kind: "store", query: when[1], ask: when[2] === "open" ? "opens" : "closes" };
    for (const re of HOURS) {
      const hours = text.match(re);
      if (hours) return { kind: "store", query: hours[1], ask: "hours" };
    }
    const store = text.match(STORE);
    if (store) {
      // "is there a restroom", "where can I find the cafe": a place we route to, not a store question.
      const place = matchByVoice(store[1], places, { typos: false });
      return place ? { kind: "route", place } : { kind: "store", query: store[1] };
    }
    const route = text.match(ROUTE);
    if (route) {
      const place = matchByVoice(route[1], places);
      return place ? { kind: "route", place } : { kind: "route-unknown", heard: route[1] };
    }
    if (text.split(" ").length <= BARE_MAX_WORDS) {
      const place = matchByVoice(text, places, { typos: false });
      if (place) return { kind: "route", place };
    }
    return { kind: "chat", text: phrase.trim() };
  }
}
