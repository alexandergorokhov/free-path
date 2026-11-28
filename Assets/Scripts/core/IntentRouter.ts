// Owns: sorting one spoken or typed phrase into route / store question / command / companion chat, and the echo guard (voice heard while our own clip plays is dropped).  Talks to: VoiceMatch, MapTypes.  Must not: route, answer, use AI, or touch Lens.
import { MapNode } from "./MapTypes";
import { matchByVoice } from "./VoiceMatch";

/** Voice heard this long after a clip ends is still treated as our own echo. */
export const ECHO_TAIL_S = 0.5;
/** A bare place name ("coffee", "the cafe please") routes when the phrase has at most this many words and matches exactly (no typos: "stop" is not "shop"). */
const BARE_MAX_WORDS = 3;

export type Command = "stop" | "repeat" | "mute";
export type Intent =
  | { kind: "route"; place: MapNode }
  | { kind: "route-unknown"; heard: string }
  | { kind: "store"; query: string }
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
];
const STORE = /^(?:do (?:you|they) have|does anyone sell|who sells|where can i (?:buy|get)) (?:(?:any|some|a|an) )?(.+)$/;
const ROUTE = /^(?:(?:please|can you|could you) )*(?:take me to|bring me to|guide me to|navigate to|go to|how do i get to|where is|wheres|where are|find) (.+?)(?: please)?$/;

/** Lowercase, drop apostrophes, punctuation to spaces. Letters are kept as heard (no doubled-letter collapsing). */
function clean(s: string): string {
  return s.toLowerCase().replace(/'/g, "").replace(/[^a-z0-9\s]/g, " ").replace(/\s+/g, " ").trim();
}

export class IntentRouter {
  private clipEndS = -Infinity;

  /** One of our clips started playing for `durationS`. */
  clipStarted(nowS: number, durationS: number): void {
    this.clipEndS = nowS + durationS;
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
    const store = text.match(STORE);
    if (store) return { kind: "store", query: store[1] };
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
