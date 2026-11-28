// Owns: matching a spoken or typed phrase to a place by its name or aliases (whole words, one-letter typos in longer words).  Talks to: MapTypes.  Must not: route, use AI, or touch Lens.
//
// Original header (allergylens/Assets/Scripts/AllergyLensVoice.ts):
// AllergyLensVoice — "say the dish name" as a secondary way to pick a line (pinch stays
// primary). Owns: the fuzzy dish-name matcher (pure, unit-tested) and a thin wrapper
// around the Specs ASR module that listens only while Main says a menu is in view.
// Any ASR error is swallowed with one log line and never affects the rest of the Lens.
//
// Adapted from mukesh-Guntumadugu/AllergyLens (MIT): normalizeSpeech and the "≥ 60 % of the
// name's words, ties to more matched words then the longer name" rule. Changed: names AND
// aliases, apostrophes dropped, whole-word matching, one-edit typos.
import { MapNode } from "./MapTypes";

/** Share of a name's words that must be heard. */
const MIN_SHARE = 0.6;
/** Typos are only forgiven when both words have at least this many letters. */
const TYPO_MIN_LETTERS = 4;

/** Lowercase, drop apostrophes and punctuation, collapse repeated letters ("coffee" → "cofe") and whitespace. */
export function normalizeSpeech(s: string): string {
  return s
    .toLowerCase()
    .replace(/'/g, "")
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/([a-z])\1+/g, "$1")
    .replace(/\s+/g, " ")
    .trim();
}

function words(s: string): string[] {
  return normalizeSpeech(s).split(" ").filter((w) => w.length > 0);
}

/** True when a and b are equal or one inserted, deleted or changed letter apart. */
export function withinOneEdit(a: string, b: string): boolean {
  if (a === b) return true;
  if (a.length === b.length) {
    let diff = 0;
    for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) diff++;
    return diff === 1;
  }
  const [short, long] = a.length < b.length ? [a, b] : [b, a];
  let i = 0;
  while (short[i] === long[i]) i++; // stops at the first difference: long has one letter more
  return short.slice(i) === long.slice(i + 1);
}

function typo(heard: string, word: string): boolean {
  return Math.min(heard.length, word.length) >= TYPO_MIN_LETTERS && withinOneEdit(heard, word);
}

/** [share of words heard, exact words, matched words, name length]: bigger is better, in that order. */
type Score = [number, number, number, number];

function better(a: Score, b: Score): boolean {
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return a[i] > b[i];
  return false;
}

export interface MatchOptions {
  /** Forgive one-letter typos in longer words (default true). */
  typos?: boolean;
}

/** The place whose name or alias best matches the phrase, or null. */
export function matchByVoice(phrase: string, places: MapNode[], opts: MatchOptions = {}): MapNode | null {
  const typos = opts.typos ?? true;
  const heard = words(phrase);
  let best: MapNode | null = null;
  let bestScore: Score = [0, 0, 0, 0];
  for (const place of places) {
    for (const name of [place.label ?? place.id, ...(place.aliases ?? [])]) {
      const nameWords = words(name);
      if (nameWords.length === 0) continue;
      let exact = 0;
      let hits = 0;
      for (const w of nameWords) {
        if (heard.indexOf(w) >= 0) {
          exact++;
          hits++;
        } else if (typos && heard.some((h) => typo(h, w))) hits++;
      }
      const score: Score = [hits / nameWords.length, exact, hits, nameWords.length];
      if (score[0] < MIN_SHARE) continue;
      if (better(score, bestScore)) {
        best = place;
        bestScore = score;
      }
    }
  }
  return best;
}
