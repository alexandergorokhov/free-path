// Owns: tests for IntentRouter (route / store / command / chat, echo guard) with a fake clock.  Talks to: IntentRouter, demo map.  Must not: touch Lens.
import { describe, expect, it } from "vitest";
import { ECHO_TAIL_S, IntentRouter } from "../Assets/Scripts/core/IntentRouter";
import { placesOf } from "../Assets/Scripts/core/RouteModel";
import { DEMO_MALL } from "../Assets/Scripts/core/maps/demoMall";
import { validateMap } from "../Assets/Scripts/core/MapValidator";

const checked = validateMap(DEMO_MALL);
if (!checked.ok) throw new Error("bad map");

const places = placesOf(checked.map);
const voice = (r: IntentRouter, text: string, nowS = 0) => r.handle(text, places, { source: "voice", nowS });
const typed = (r: IntentRouter, text: string, nowS = 0) => r.handle(text, places, { source: "typed", nowS });

describe("IntentRouter: route", () => {
  it.each([
    ["Take me to the cafe", "coffee"],
    ["take me to coffee please", "coffee"],
    ["Where is the restroom?", "restroom"],
    ["Where's the toilet", "restroom"],
    ["where are the toilets", "restroom"],
    ["How do I get to the store", "store"],
    ["Can you take me to the shop", "store"],
    ["please guide me to the coffee", "coffee"],
    ["Bring me to the restroom", "restroom"],
    ["navigate to store", "store"],
    ["go to the cafe", "coffee"],
    ["find the restroom", "restroom"],
  ])("%s → %s", (text, place) => {
    const r = typed(new IntentRouter(), text);
    expect(r.kind).toBe("route");
    expect(r.kind === "route" && r.place.id).toBe(place);
  });

  it("a short bare place name routes there", () => {
    const r = typed(new IntentRouter(), "Coffee");
    expect(r.kind === "route" && r.place.id).toBe("coffee");
    const r3 = typed(new IntentRouter(), "the cafe please");
    expect(r3.kind === "route" && r3.place.id).toBe("coffee");
  });

  it("a longer sentence that only mentions a place is chat, not a route", () => {
    expect(typed(new IntentRouter(), "I really like the coffee here").kind).toBe("chat");
  });

  it("asking for a place we do not have says what was heard", () => {
    expect(typed(new IntentRouter(), "Take me to the moon!")).toEqual({ kind: "route-unknown", heard: "the moon" });
  });
});

describe("IntentRouter: store questions", () => {
  it.each([
    ["Do you have umbrellas?", "umbrellas"],
    ["do they have any phone chargers", "phone chargers"],
    ["Who sells socks", "socks"],
    ["where can I buy batteries", "batteries"],
    ["where can i get some water", "water"],
    ["does anyone sell sunscreen", "sunscreen"],
  ])("%s → %s", (text, query) => {
    expect(typed(new IntentRouter(), text)).toEqual({ kind: "store", query });
  });
});

describe("IntentRouter: store opening hours", () => {
  it.each([
    ["Is Northwind open?", "northwind", "open-now"],
    ["is northwind open now", "northwind", "open-now"],
    ["Is the bakery still open?", "the bakery", "open-now"],
    ["is golden crust open today", "golden crust", "open-now"],
    ["is Voltbox open right now", "voltbox", "open-now"],
    ["When does the bakery close?", "the bakery", "closes"],
    ["when does northwind close today", "northwind", "closes"],
    ["What time does Aurora Beauty close tonight", "aurora beauty", "closes"],
    ["when is the pizza place closing", "the pizza place", "closes"],
    ["What time does Northwind open?", "northwind", "opens"],
    ["when does the bakery open tomorrow", "the bakery", "opens"],
    ["when do the gelato people open", "the gelato people", "opens"],
    ["What are Northwind's hours?", "northwinds", "hours"],
    ["what are the opening hours of the bakery", "the bakery", "hours"],
    ["opening hours for voltbox", "voltbox", "hours"],
    ["hours of page turner books", "page turner books", "hours"],
  ])("%s → %s (%s)", (text, query, ask) => {
    expect(typed(new IntentRouter(), text)).toEqual({ kind: "store", query, ask });
  });

  it("item questions carry no ask field", () => {
    expect(typed(new IntentRouter(), "Does anyone sell umbrellas?")).toStrictEqual({ kind: "store", query: "umbrellas" });
  });

  it("an opening phrase inside a longer sentence is chat", () => {
    expect(typed(new IntentRouter(), "I wonder when does the bakery close").kind).toBe("chat");
    expect(typed(new IntentRouter(), "is it open").kind).toBe("store");
  });
});

describe("IntentRouter: commands", () => {
  it.each([
    ["stop", "stop"],
    ["Stop please", "stop"],
    ["cancel", "stop"],
    ["cancel that", "stop"],
    ["repeat", "repeat"],
    ["Say that again", "repeat"],
    ["say it again please", "repeat"],
    ["again", "repeat"],
    ["mute", "mute"],
    ["be quiet", "mute"],
    ["quiet please", "mute"],
    ["please mute", "mute"],
    ["menu", "menu"],
    ["Menu please", "menu"],
    ["show menu", "menu"],
    ["show the menu", "menu"],
    ["open the menu", "menu"],
    ["Pip, menu", "menu"],
    ["hide menu", "hideMenu"],
    ["close the menu", "hideMenu"],
    ["hide the menu please", "hideMenu"],
  ])("%s → %s", (text, command) => {
    expect(typed(new IntentRouter(), text)).toEqual({ kind: "command", command });
  });

  it("a command word inside a longer sentence is not a command", () => {
    expect(typed(new IntentRouter(), "stop by the shop on the way home later").kind).toBe("chat");
    for (const text of ["I said stop", "do it again", "repeat after me", "mute the video", "I will not be quiet", "what is on the menu at the cafe", "show me the menu of the bakery", "menu for the cafe", "close the menu bag", "I will close the menu"]) {
      expect(typed(new IntentRouter(), text).kind).toBe("chat");
    }
  });
});

describe("IntentRouter: phrases must start the sentence", () => {
  it("a store or route phrase in the middle of a sentence is chat", () => {
    expect(typed(new IntentRouter(), "my brother who sells cars is here").kind).toBe("chat");
    expect(typed(new IntentRouter(), "I cannot find my friend").kind).toBe("chat");
  });
});

describe("IntentRouter: messy input", () => {
  it("punctuation splits words and extra spaces are ignored", () => {
    const r = typed(new IntentRouter(), "coffee-shop");
    expect(r.kind === "route" && r.place.id).toBe("coffee");
    const s = typed(new IntentRouter(), "take  me   to the cafe");
    expect(s.kind === "route" && s.place.id).toBe("coffee");
  });
  it("chat keeps the words without outer spaces", () => {
    expect(typed(new IntentRouter(), "  Tell me a joke  ")).toEqual({ kind: "chat", text: "Tell me a joke" });
  });
});

describe("IntentRouter: everything else", () => {
  it("is companion chat with the original words", () => {
    expect(typed(new IntentRouter(), "Tell me a joke")).toEqual({ kind: "chat", text: "Tell me a joke" });
  });
  it("empty or noise is ignored", () => {
    expect(typed(new IntentRouter(), "   ")).toEqual({ kind: "ignored", reason: "empty" });
    expect(typed(new IntentRouter(), "?!")).toEqual({ kind: "ignored", reason: "empty" });
  });
});

describe("IntentRouter: echo guard", () => {
  it("ignores voice while a clip plays and for a short tail after", () => {
    const r = new IntentRouter();
    r.clipStarted(10, 2);
    expect(voice(r, "take me to coffee", 10)).toEqual({ kind: "ignored", reason: "echo" });
    expect(voice(r, "take me to coffee", 11.9)).toEqual({ kind: "ignored", reason: "echo" });
    expect(voice(r, "take me to coffee", 12 + ECHO_TAIL_S)).toEqual({ kind: "ignored", reason: "echo" });
    expect(voice(r, "take me to coffee", 12 + ECHO_TAIL_S + 0.01).kind).toBe("route");
  });

  it("typed input is never treated as echo", () => {
    const r = new IntentRouter();
    r.clipStarted(10, 2);
    expect(typed(r, "take me to coffee", 11).kind).toBe("route");
  });

  it("a clip stopped early ends the guard early", () => {
    const r = new IntentRouter();
    r.clipStarted(10, 5);
    r.clipStopped(11);
    expect(voice(r, "stop", 11 + ECHO_TAIL_S)).toEqual({ kind: "ignored", reason: "echo" });
    expect(voice(r, "stop", 11 + ECHO_TAIL_S + 0.01)).toEqual({ kind: "command", command: "stop" });
  });

  it("a clip stopped late does not extend the guard", () => {
    const r = new IntentRouter();
    r.clipStarted(10, 1);
    r.clipStopped(20);
    expect(voice(r, "stop", 11 + ECHO_TAIL_S + 0.01)).toEqual({ kind: "command", command: "stop" });
  });

  it("before any clip, voice is handled", () => {
    expect(voice(new IntentRouter(), "stop", 0)).toEqual({ kind: "command", command: "stop" });
  });

  it("knows whether it is guarding", () => {
    const r = new IntentRouter();
    expect(r.guarding(0)).toBe(false);
    r.clipStarted(1, 1);
    expect(r.guarding(1.5)).toBe(true);
    expect(r.guarding(2 + ECHO_TAIL_S + 0.01)).toBe(false);
  });
});

describe("IntentRouter: opening-hours phrases are whole sentences (mutation)", () => {
  it.each(["so is northwind open", "is northwind open or not", "when does the bakery close on sunday", "tell me the hours of voltbox", "so what are northwinds hours", "what are northwinds hours like"])("%s is chat", (text) => {
    expect(typed(new IntentRouter(), text).kind).toBe("chat");
  });
});

describe("IntentRouter: echo guard covers ASR and overlapping clips", () => {
  it("covers the ASR silence window: our own line finalising 1 s after the clip is still echo", () => {
    const r = new IntentRouter();
    r.clipStarted(10, 2);
    expect(voice(r, "stop", 13)).toEqual({ kind: "ignored", reason: "echo" });
  });

  it("a shorter clip started during a longer one does not shorten the guard", () => {
    const r = new IntentRouter();
    r.clipStarted(10, 5);
    r.clipStarted(11, 1);
    expect(r.guarding(14.5)).toBe(true);
  });
});

describe("IntentRouter: more ways people ask (review finding: these must never reach chat)", () => {
  it.each([
    ["I want to go to the cafe", "coffee"],
    ["show me the way to the cafe", "coffee"],
    ["which way to the toilets", "restroom"],
    ["lead me to the cafe", "coffee"],
    ["get me to the cafe", "coffee"],
    ["how far is the cafe", "coffee"],
    ["how do I find the restroom", "restroom"],
  ])("%s → route %s", (text, place) => {
    const r = typed(new IntentRouter(), text);
    expect(r.kind === "route" && r.place.id).toBe(place);
  });

  it.each([
    ["do you sell umbrellas", "umbrellas"],
    ["where can I find umbrellas", "umbrellas"],
    ["who has umbrellas", "umbrellas"],
    ["is there a pharmacy here", "pharmacy"],
    ["anyone selling sunscreen", "sunscreen"],
  ])("%s → store %s", (text, query) => {
    const r = typed(new IntentRouter(), text);
    expect(r.kind).toBe("store");
    expect(r.kind === "store" && r.query).toBe(query);
  });
});

describe("IntentRouter: store phrasing that names a place (mutation gap)", () => {
  it("only an exact place name turns a store question into a route (no typo guessing)", () => {
    const exact = typed(new IntentRouter(), "is there a restroom here");
    expect(exact.kind === "route" && exact.place.id).toBe("restroom");
    expect(typed(new IntentRouter(), "is there a restrum")).toEqual({ kind: "store", query: "restrum" });
  });
});
