// Owns: tests for the spoken / typed place matcher (names, aliases, small typos).  Talks to: VoiceMatch, demo map.  Must not: touch Lens.
import { describe, expect, it } from "vitest";
import { matchByVoice, normalizeSpeech, withinOneEdit } from "../Assets/Scripts/core/VoiceMatch";
import { MapNode } from "../Assets/Scripts/core/MapTypes";
import { placesOf } from "../Assets/Scripts/core/RouteModel";
import { DEMO_MALL } from "../Assets/Scripts/core/maps/demoMall";
import { validateMap } from "../Assets/Scripts/core/MapValidator";

const checked = validateMap(DEMO_MALL);
if (!checked.ok) throw new Error("bad map");

function place(id: string, label: string, aliases?: string[]): MapNode {
  return { id, floor: 1, x: 0, y: 0, kind: "place", label, aliases };
}
const mall = placesOf(checked.map);
const id = (n: MapNode | null) => (n === null ? null : n.id);

describe("normalizeSpeech", () => {
  it("lowercases, drops punctuation and apostrophes, collapses doubled letters and spaces", () => {
    expect(normalizeSpeech("  Where's   the COFFEE?! ")).toBe("wheres the cofe");
    expect(normalizeSpeech("Rest-room")).toBe("rest rom");
    expect(normalizeSpeech("")).toBe("");
  });
});

describe("withinOneEdit", () => {
  it("accepts equal words and one insert, delete or swap of a letter", () => {
    expect(withinOneEdit("store", "store")).toBe(true);
    expect(withinOneEdit("restrom", "restrum")).toBe(true);
    expect(withinOneEdit("cofe", "cofey")).toBe(true);
    expect(withinOneEdit("cofey", "cofe")).toBe(true);
    expect(withinOneEdit("store", "stor")).toBe(true);
  });
  it("refuses two edits and big length gaps", () => {
    expect(withinOneEdit("store", "stair")).toBe(false);
    expect(withinOneEdit("restore", "store")).toBe(false);
    expect(withinOneEdit("ab", "abcd")).toBe(false);
    expect(withinOneEdit("abcd", "ab")).toBe(false);
    expect(withinOneEdit("abcx", "abyz")).toBe(false);
    expect(withinOneEdit("xbcd", "abcde")).toBe(false);
  });
});

describe("matchByVoice", () => {
  it("finds a place named inside a sentence", () => {
    expect(id(matchByVoice("the coffee please", mall))).toBe("coffee");
    expect(id(matchByVoice("Store", mall))).toBe("store");
  });

  it("matches aliases and returns the place, not the alias", () => {
    expect(id(matchByVoice("the cafe", mall))).toBe("coffee");
    expect(id(matchByVoice("a toilet", mall))).toBe("restroom");
    expect(id(matchByVoice("bathroom", mall))).toBe("restroom");
    expect(id(matchByVoice("the shop", mall))).toBe("store");
  });

  it("forgives one-letter typos in longer words", () => {
    expect(id(matchByVoice("restrum", mall))).toBe("restroom");
    expect(id(matchByVoice("cofey", mall))).toBe("coffee");
    expect(id(matchByVoice("stor", mall))).toBe("store");
  });

  it("does not fuzz short words", () => {
    expect(matchByVoice("caf", [place("c", "Cafe")])).toBe(null);
    expect(matchByVoice("bar", [place("b", "Bars")])).toBe(null);
  });

  it("matches whole words only", () => {
    expect(matchByVoice("restore my phone", [place("s", "Store")])).toBe(null);
  });

  it("needs at least 60% of a multi-word name", () => {
    const court = [place("fc", "Main Food Court")];
    expect(id(matchByVoice("the food court", court))).toBe("fc");
    expect(matchByVoice("food", court)).toBe(null);
  });

  it("prefers the name with more matched words, then the longer name", () => {
    const two = [place("c", "Coffee"), place("cb", "Coffee Bar")];
    expect(id(matchByVoice("coffee bar", two))).toBe("cb");
    expect(id(matchByVoice("coffee bar", [...two].reverse()))).toBe("cb");
    expect(id(matchByVoice("coffee", two))).toBe("c");
    const long = [place("a", "Book Shop"), place("b", "Big Book Shop")];
    expect(id(matchByVoice("big book shop", long))).toBe("b");
  });

  it("an exact name beats a typo match", () => {
    const pair = [place("s", "Stare"), place("t", "Store")];
    expect(id(matchByVoice("store", pair))).toBe("t");
    expect(id(matchByVoice("store", [...pair].reverse()))).toBe("t");
  });

  it("returns null for nothing, noise, or no place", () => {
    expect(matchByVoice("", mall)).toBe(null);
    expect(matchByVoice("?!", mall)).toBe(null);
    expect(matchByVoice("the moon", mall)).toBe(null);
    expect(matchByVoice("coffee", [])).toBe(null);
    expect(matchByVoice("coffee", [{ ...place("x", ""), label: undefined }])).toBe(null);
  });

  it("falls back to the id when a place has no label", () => {
    expect(id(matchByVoice("kiosk", [{ ...place("kiosk", ""), label: undefined }]))).toBe("kiosk");
  });
});
