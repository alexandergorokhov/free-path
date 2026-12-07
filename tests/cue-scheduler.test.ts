// Owns: tests for CueScheduler (voice-only guide: which one line to say this frame).  Talks to: CueScheduler, CuePhrases.  Must not: touch Lens or read a clock (nowS is explicit).
import { describe, expect, it } from "vitest";
import {
  APPROACH_M,
  CueScheduler,
  DRIFT_DEG,
  DRIFT_S,
  EVENT_STALE_S,
  GuideFrame,
  OBSTACLE_STALE_S,
  REPEAT_GUARD_S,
} from "../Assets/Scripts/core/CueScheduler";
import { Ahead } from "../Assets/Scripts/core/RouteCursor";
import { MapNode } from "../Assets/Scripts/core/MapTypes";

const node = (id: string): MapNode => ({ id, floor: 1, x: 0, y: 0, kind: "junction" });
const turn = (d: number, id = "t1", side: "left" | "right" = "left"): Ahead => ({ kind: "turn", side, at: node(id), distanceM: d });
const lift = (d: number): Ahead => ({ kind: "ride", ride: "lift", at: node("l1"), toFloor: 2, distanceM: d });
const arrive = (d: number): Ahead => ({ kind: "arrive", at: node("p1"), distanceM: d });

function f(nowS: number, ahead: Ahead | null, more: Partial<GuideFrame> = {}): GuideFrame {
  return { nowS, ahead, status: "onRoute", pathAngleDeg: 0, playing: false, ...more };
}
const say = (s: CueScheduler, fr: GuideFrame) => s.tick(fr)?.caption ?? null;

describe("constants", () => {
  it("match the plan", () => {
    expect(APPROACH_M).toBe(10);
    expect(DRIFT_DEG).toBe(30);
    expect(DRIFT_S).toBe(2);
    expect(REPEAT_GUARD_S).toBe(5);
    expect(OBSTACLE_STALE_S).toBe(1.5);
    expect(EVENT_STALE_S).toBe(5);
  });
});

describe("turn stages", () => {
  it("far once, then at 10 m once, then now once", () => {
    const s = new CueScheduler();
    expect(say(s, f(0, turn(40)))).toBe("In 40 metres, turn left.");
    expect(say(s, f(1, turn(39)))).toBeNull();
    expect(say(s, f(10, turn(10.01)))).toBeNull();
    expect(say(s, f(11, turn(10)))).toBe("In 10 metres, turn left.");
    expect(say(s, f(12, turn(9.5)))).toBeNull();
    expect(say(s, f(13, turn(3.01)))).toBeNull();
    expect(say(s, f(14, turn(3)))).toBe("Turn left now.");
    expect(say(s, f(15, turn(1)))).toBeNull();
    expect(say(s, f(16, turn(0)))).toBeNull();
  });

  it("a turn first seen within 10 m gets no far line", () => {
    const s = new CueScheduler();
    expect(say(s, f(0, turn(8)))).toBe("In 8 metres, turn left.");
    expect(say(s, f(1, turn(7)))).toBeNull();
    expect(say(s, f(2, turn(2)))).toBe("Turn left now.");
  });

  it("jumping straight to 3 m says only now (no stale 10 m line after)", () => {
    const s = new CueScheduler();
    expect(say(s, f(0, turn(12)))).toBe("In 10 metres, turn left.");
    expect(say(s, f(1, turn(2)))).toBe("Turn left now.");
    expect(say(s, f(2, turn(1.5)))).toBeNull();
  });

  it("first seen at 3 m: only now", () => {
    const s = new CueScheduler();
    expect(say(s, f(0, turn(2.5, "t1", "right")))).toBe("Turn right now.");
    expect(say(s, f(1, turn(2, "t1", "right")))).toBeNull();
  });

  it("the next turn (another node) starts over", () => {
    const s = new CueScheduler();
    say(s, f(0, turn(2)));
    expect(say(s, f(1, turn(25, "t2", "right")))).toBe("In 25 metres, turn right.");
    expect(say(s, f(10, turn(9, "t2", "right")))).toBe("In 9 metres, turn right.");
  });

  it("the same node as a ride is a different target", () => {
    const s = new CueScheduler();
    say(s, f(0, { kind: "turn", side: "left", at: node("x"), distanceM: 5 }));
    expect(say(s, f(1, { kind: "ride", ride: "lift", at: node("x"), toFloor: 2, distanceM: 5 }))).toBe("Lift ahead in 5 metres, to floor 2.");
  });

  it("the same lift node to another floor is a different target", () => {
    const s = new CueScheduler();
    say(s, f(0, lift(5)));
    expect(say(s, f(10, { kind: "ride", ride: "lift", at: node("l1"), toFloor: 3, distanceM: 5 }))).toBe("Lift ahead in 5 metres, to floor 3.");
  });

  it("while a clip plays nothing is said; then the latest stage only", () => {
    const s = new CueScheduler();
    expect(say(s, f(0, turn(40), { playing: true }))).toBeNull();
    expect(say(s, f(1, turn(9), { playing: true }))).toBeNull();
    expect(say(s, f(2, turn(2.5), { playing: true }))).toBeNull();
    expect(say(s, f(3, turn(2.4)))).toBe("Turn left now.");
    expect(say(s, f(4, turn(2)))).toBeNull();
  });

  it("nothing without a route", () => {
    const s = new CueScheduler();
    expect(s.tick(f(0, null))).toBeNull();
    expect(s.tick(f(1, null, { status: null, pathAngleDeg: null }))).toBeNull();
    expect(s.last).toBeNull();
  });

  it("guidance works without a status (treated as on route)", () => {
    const s = new CueScheduler();
    expect(say(s, { nowS: 0, ahead: turn(5), playing: false })).toBe("In 5 metres, turn left.");
  });
});

describe("rides and arrival", () => {
  it("lift: at 10 m with the floor, near with the side", () => {
    const s = new CueScheduler();
    expect(say(s, f(0, lift(10), { rideSide: "right" }))).toBe("Lift ahead in 10 metres, to floor 2.");
    expect(say(s, f(5, lift(3), { rideSide: "right" }))).toBe("Lift ahead, on your right, to floor 2.");
  });

  it("destination: far and 10 m lines, nothing at 3 m until arrived, then arrival once", () => {
    const s = new CueScheduler();
    expect(say(s, f(0, arrive(30)))).toBe("Destination in 30 metres.");
    expect(say(s, f(10, arrive(9)))).toBe("Destination in 9 metres.");
    expect(say(s, f(15, arrive(2.5)))).toBeNull();
    expect(say(s, f(16, arrive(0), { status: "arrived", doorSide: "left" }))).toBe("Arrived, door on your left.");
    expect(say(s, f(20, arrive(0), { status: "arrived", doorSide: "left" }))).toBeNull();
    expect(say(s, f(30, null, { status: "arrived" }))).toBeNull();
  });

  it("arrival works with no ahead and no door side", () => {
    const s = new CueScheduler();
    expect(say(s, f(0, null, { status: "arrived" }))).toBe("Arrived.");
  });

  it("arrival waits for the clip to end", () => {
    const s = new CueScheduler();
    expect(say(s, f(0, arrive(0), { status: "arrived", playing: true }))).toBeNull();
    expect(say(s, f(1, arrive(0), { status: "arrived" }))).toBe("Arrived.");
  });

  it("no guidance and no clock while off route or after arrival", () => {
    const s = new CueScheduler();
    expect(say(s, f(0, turn(5), { status: "offRoute", pathAngleDeg: 90 }))).toBeNull();
    expect(say(s, f(3, turn(5), { status: "offRoute", pathAngleDeg: 90 }))).toBeNull();
    const a = new CueScheduler();
    expect(say(a, f(0, arrive(0), { status: "arrived", pathAngleDeg: 90 }))).toBe("Arrived.");
    expect(say(a, f(3, arrive(0), { status: "arrived", pathAngleDeg: 90 }))).toBeNull();
    expect(say(a, f(6, arrive(0), { status: "arrived", pathAngleDeg: 90 }))).toBeNull();
  });
});

describe("clock-face correction", () => {
  it("after more than 30 degrees off for 2 s, once", () => {
    const s = new CueScheduler();
    expect(say(s, f(0, null, { pathAngleDeg: 60 }))).toBeNull();
    expect(say(s, f(1.99, null, { pathAngleDeg: 60 }))).toBeNull();
    expect(say(s, f(2, null, { pathAngleDeg: 60 }))).toBe("Your path is at 10 o'clock.");
    expect(say(s, f(5, null, { pathAngleDeg: 60 }))).toBeNull();
    expect(say(s, f(9, null, { pathAngleDeg: 60 }))).toBeNull();
  });

  it("uses the angle at the moment it speaks", () => {
    const s = new CueScheduler();
    say(s, f(0, null, { pathAngleDeg: -40 }));
    expect(say(s, f(2.5, null, { pathAngleDeg: -120 }))).toBe("Your path is at 4 o'clock.");
  });

  it("30 degrees exactly is on the path", () => {
    const s = new CueScheduler();
    say(s, f(0, null, { pathAngleDeg: 30 }));
    expect(say(s, f(3, null, { pathAngleDeg: -30 }))).toBeNull();
    expect(say(s, f(6, null, { pathAngleDeg: 30 }))).toBeNull();
  });

  it("coming back on path before 2 s restarts the timer", () => {
    const s = new CueScheduler();
    say(s, f(0, null, { pathAngleDeg: 50 }));
    say(s, f(1.5, null, { pathAngleDeg: 10 }));
    expect(say(s, f(1.6, null, { pathAngleDeg: 50 }))).toBeNull();
    expect(say(s, f(3.5, null, { pathAngleDeg: 50 }))).toBeNull();
    expect(say(s, f(3.65, null, { pathAngleDeg: 50 }))).toBe("Your path is at 10 o'clock.");
  });

  it("unknown heading (null) restarts the timer but does not re-arm", () => {
    const s = new CueScheduler();
    say(s, f(0, null, { pathAngleDeg: 90 }));
    say(s, f(1.5, null, { pathAngleDeg: null }));
    expect(say(s, f(2.5, null, { pathAngleDeg: 90 }))).toBeNull();
    expect(say(s, f(4.5, null, { pathAngleDeg: 90 }))).toBe("Your path is at 9 o'clock.");
    say(s, f(5, null, { pathAngleDeg: null }));
    say(s, f(5.5, null, { pathAngleDeg: 90 }));
    expect(say(s, f(20, null, { pathAngleDeg: 90 }))).toBeNull();
  });

  it("not again until you have been back on the path", () => {
    const s = new CueScheduler();
    say(s, f(0, null, { pathAngleDeg: 90 }));
    expect(say(s, f(2, null, { pathAngleDeg: 90 }))).toBe("Your path is at 9 o'clock.");
    expect(say(s, f(10, null, { pathAngleDeg: 0 }))).toBeNull();
    expect(say(s, f(11, null, { pathAngleDeg: -90 }))).toBeNull();
    expect(say(s, f(13, null, { pathAngleDeg: -90 }))).toBe("Your path is at 3 o'clock.");
  });

  it("the drift timer runs while a clip plays", () => {
    const s = new CueScheduler();
    say(s, f(0, null, { pathAngleDeg: 90, playing: true }));
    expect(say(s, f(2.5, null, { pathAngleDeg: 90, playing: true }))).toBeNull();
    expect(say(s, f(2.6, null, { pathAngleDeg: 90 }))).toBe("Your path is at 9 o'clock.");
  });

  it("a turn line wins over the clock line in the same frame", () => {
    const s = new CueScheduler();
    say(s, f(0, turn(40), { pathAngleDeg: 90 }));
    expect(say(s, f(2, turn(9), { pathAngleDeg: 90 }))).toBe("In 9 metres, turn left.");
    expect(say(s, f(2.1, turn(9), { pathAngleDeg: 90 }))).toBe("Your path is at 9 o'clock.");
  });

  it("ignores non-finite angles", () => {
    const s = new CueScheduler();
    say(s, f(0, null, { pathAngleDeg: 90 }));
    say(s, f(1, null, { pathAngleDeg: Number.NaN }));
    expect(say(s, f(2.5, null, { pathAngleDeg: 90 }))).toBeNull();
    expect(say(s, f(3, null, { pathAngleDeg: Number.POSITIVE_INFINITY }))).toBeNull();
  });
});

describe("events", () => {
  it("re-routing starts the route's lines over", () => {
    const s = new CueScheduler();
    expect(say(s, f(0, turn(40)))).toBe("In 40 metres, turn left.");
    expect(say(s, f(1, turn(39), { events: ["rerouted"] }))).toBe("Re-routing.");
    expect(say(s, f(6, turn(20)))).toBe("In 20 metres, turn left.");
  });

  it("re-routing resets arrival too", () => {
    const s = new CueScheduler();
    expect(say(s, f(0, null, { status: "arrived" }))).toBe("Arrived.");
    say(s, f(1, turn(5), { events: ["rerouted"] }));
    expect(say(s, f(2, null, { status: "arrived", doorSide: "right" }))).toBe("Arrived, door on your right.");
  });

  it("other events do not start the lines over", () => {
    const s = new CueScheduler();
    expect(say(s, f(0, turn(40)))).toBe("In 40 metres, turn left.");
    expect(say(s, f(1, turn(39), { events: ["liftOutOfService", "noRoute", "obstacle"] }))).toBe("Something ahead.");
    say(s, f(2, turn(38)));
    say(s, f(3, turn(37)));
    expect(say(s, f(10, turn(36)))).toBeNull();
    expect(say(s, f(11, turn(36), { status: "arrived" }))).toBe("Arrived.");
    say(s, f(12, turn(36), { events: ["obstacle", "liftOutOfService", "noRoute"] }));
    say(s, f(13, null));
    say(s, f(14, null));
    expect(say(s, f(20, null, { status: "arrived" }))).toBeNull();
  });

  it("events queue one at a time, in order", () => {
    const s = new CueScheduler();
    expect(say(s, f(0, null, { events: ["liftOutOfService", "rerouted"] }))).toBe("Lift out of service.");
    expect(say(s, f(0.1, null, { playing: true }))).toBeNull();
    expect(say(s, f(1, null))).toBe("Re-routing.");
    expect(say(s, f(2, null))).toBeNull();
  });

  it("an event beats a turn line; the turn line follows", () => {
    const s = new CueScheduler();
    expect(say(s, f(0, turn(8), { events: ["noRoute"] }))).toBe("No route there. Please ask staff.");
    expect(say(s, f(1, turn(8)))).toBe("In 8 metres, turn left.");
  });

  it("events heard while playing wait, unless stale", () => {
    const s = new CueScheduler();
    expect(say(s, f(0, null, { playing: true, events: ["liftOutOfService"] }))).toBeNull();
    expect(say(s, f(5, null))).toBe("Lift out of service.");
    const t = new CueScheduler();
    say(t, f(0, null, { playing: true, events: ["liftOutOfService"] }));
    expect(say(t, f(5.01, null))).toBeNull();
    expect(say(t, f(6, null))).toBeNull();
  });

  it("the same event twice in the queue is said once", () => {
    const s = new CueScheduler();
    say(s, f(0, null, { playing: true, events: ["noRoute"] }));
    say(s, f(0.5, null, { playing: true, events: ["noRoute"] }));
    expect(say(s, f(1, null))).toBe("No route there. Please ask staff.");
    expect(say(s, f(10, null))).toBeNull();
  });

  it("a re-queued event keeps its first time for staleness", () => {
    const s = new CueScheduler();
    say(s, f(0, null, { playing: true, events: ["noRoute"] }));
    say(s, f(4, null, { playing: true, events: ["noRoute"] }));
    expect(say(s, f(5.5, null))).toBeNull();
  });

  it("obstacle jumps the queue", () => {
    const s = new CueScheduler();
    say(s, f(0, turn(8), { playing: true, events: ["rerouted", "obstacle"] }));
    expect(say(s, f(1, turn(8)))).toBe("Something ahead.");
    expect(say(s, f(2, turn(8)))).toBe("Re-routing.");
  });

  it("obstacle goes stale after 1.5 s", () => {
    const s = new CueScheduler();
    say(s, f(0, null, { playing: true, events: ["obstacle"] }));
    expect(say(s, f(1.5, null))).toBe("Something ahead.");
    const t = new CueScheduler();
    say(t, f(0, null, { playing: true, events: ["obstacle"] }));
    expect(say(t, f(1.51, null))).toBeNull();
  });

  it("a stale or guarded obstacle lets the next event through", () => {
    const s = new CueScheduler();
    say(s, f(0, null, { playing: true, events: ["obstacle", "noRoute"] }));
    expect(say(s, f(2, null))).toBe("No route there. Please ask staff.");
    const t = new CueScheduler();
    expect(say(t, f(0, null, { events: ["obstacle"] }))).toBe("Something ahead.");
    expect(say(t, f(1, null, { events: ["obstacle", "rerouted"] }))).toBe("Re-routing.");
  });

  it("a stale event at the head does not block a fresh one behind it", () => {
    const s = new CueScheduler();
    say(s, f(0, null, { playing: true, events: ["liftOutOfService"] }));
    say(s, f(4, null, { playing: true, events: ["rerouted"] }));
    expect(say(s, f(6, null))).toBe("Re-routing.");
  });
});

describe("repeat", () => {
  it("says the last line again, even inside the guard", () => {
    const s = new CueScheduler();
    say(s, f(0, turn(9)));
    expect(say(s, f(1, turn(8.5), { repeat: true }))).toBe("In 9 metres, turn left.");
    // Repeat gives the distance as it is now, not the old one (review finding).
    expect(say(s, f(1.5, turn(8.4), { repeat: true }))).toBe("In 8 metres, turn left.");
    expect(say(s, f(2, turn(8.3)))).toBeNull();
  });

  it("asked while a clip plays: said when it ends", () => {
    const s = new CueScheduler();
    say(s, f(0, turn(9)));
    expect(say(s, f(1, turn(8.5), { playing: true, repeat: true }))).toBeNull();
    expect(say(s, f(3, turn(8)))).toBe("In 8 metres, turn left.");
    expect(say(s, f(4, turn(8)))).toBeNull();
  });

  it("before anything was said: the current next step", () => {
    const s = new CueScheduler();
    s.tick(f(0, turn(9), { playing: true }));
    expect(say(s, f(1, turn(60), { repeat: true }))).toBe("In 60 metres, turn left.");
  });

  it("before anything was said: the current ride with its side, the arrival with its door", () => {
    const s = new CueScheduler();
    s.tick(f(0, lift(2), { playing: true }));
    expect(say(s, f(1, lift(2), { repeat: true, rideSide: "left" }))).toBe("Lift ahead, on your left, to floor 2.");
    const t = new CueScheduler();
    expect(say(t, f(1, arrive(1), { repeat: true, doorSide: "right" }))).toBe("Arrived, door on your right.");
  });

  it("before anything was said and no route: nothing", () => {
    const s = new CueScheduler();
    expect(s.tick(f(0, null, { repeat: true }))).toBeNull();
    expect(s.tick(f(1, null))).toBeNull();
  });

  it("repeat with a stage due: the repeat says it with the current distance and uses the stage up", () => {
    const s = new CueScheduler();
    say(s, f(0, turn(40)));
    expect(say(s, f(5, turn(9), { repeat: true }))).toBe("In 9 metres, turn left.");
    expect(say(s, f(6, turn(8.8)))).toBeNull();
  });

  it("an event goes before a repeat", () => {
    const s = new CueScheduler();
    say(s, f(0, turn(9)));
    expect(say(s, f(1, turn(9), { repeat: true, events: ["obstacle"] }))).toBe("Something ahead.");
    expect(say(s, f(2, turn(9)))).toBe("In 9 metres, turn left.");
  });

  it("last is the line most recently said", () => {
    const s = new CueScheduler();
    const c = s.tick(f(0, turn(9)));
    expect(s.last).toEqual(c);
    expect(c).toEqual({ kind: "turn", keys: ["in", "n9", "metres", "turn_left"], caption: "In 9 metres, turn left." });
  });
});

describe("repeat guard", () => {
  it("the same line is not said again within 5 s", () => {
    const s = new CueScheduler();
    expect(say(s, f(0, null, { events: ["rerouted"] }))).toBe("Re-routing.");
    expect(say(s, f(4.99, null, { events: ["rerouted"] }))).toBeNull();
    expect(say(s, f(5.5, null))).toBeNull();
    expect(say(s, f(10, null, { events: ["rerouted"] }))).toBe("Re-routing.");
  });

  it("5 s exactly is allowed", () => {
    const s = new CueScheduler();
    say(s, f(0, null, { events: ["noRoute"] }));
    expect(say(s, f(5, null, { events: ["noRoute"] }))).toBe("No route there. Please ask staff.");
  });

  it("a guarded line is dropped and the next one gets the slot", () => {
    const s = new CueScheduler();
    say(s, f(0, null, { events: ["rerouted"] }));
    expect(say(s, f(1, null, { events: ["rerouted", "noRoute"] }))).toBe("No route there. Please ask staff.");
  });

  it("guards the clock line (same hour) but not a different hour", () => {
    const s = new CueScheduler();
    say(s, f(0, null, { pathAngleDeg: 90 }));
    expect(say(s, f(2, null, { pathAngleDeg: 90 }))).toBe("Your path is at 9 o'clock.");
    say(s, f(2.1, null, { pathAngleDeg: 0 }));
    say(s, f(2.2, null, { pathAngleDeg: 90 }));
    expect(say(s, f(4.25, null, { pathAngleDeg: 90 }))).toBeNull();
    say(s, f(4.3, null, { pathAngleDeg: 0 }));
    say(s, f(4.4, null, { pathAngleDeg: -90 }));
    expect(say(s, f(6.5, null, { pathAngleDeg: -90 }))).toBe("Your path is at 3 o'clock.");
  });

  it("a guarded stage line lets the clock line through", () => {
    const s = new CueScheduler();
    expect(say(s, f(0, turn(5)))).toBe("In 5 metres, turn left.");
    s.reset();
    say(s, f(0.5, null, { pathAngleDeg: 90 }));
    expect(say(s, f(2.5, turn(5), { pathAngleDeg: 90 }))).toBe("Your path is at 9 o'clock.");
  });

  it("a guarded stage line is used up (not said late)", () => {
    const s = new CueScheduler();
    expect(say(s, f(0, turn(5)))).toBe("In 5 metres, turn left.");
    s.reset();
    expect(say(s, f(1, turn(5)))).toBeNull();
    expect(say(s, f(7, turn(4.6)))).toBeNull();
  });
});

describe("reset (new route)", () => {
  it("starts stages, arrival and drift over; keeps last for repeat", () => {
    const s = new CueScheduler();
    say(s, f(0, turn(40)));
    say(s, f(0.5, null, { pathAngleDeg: 90 }));
    s.reset();
    expect(say(s, f(6, turn(40)))).toBe("In 40 metres, turn left.");
    expect(say(s, f(7, null, { pathAngleDeg: 90 }))).toBeNull();
    expect(say(s, f(8, null, { repeat: true }))).toBe("In 40 metres, turn left.");
  });

  it("re-arms the clock line", () => {
    const s = new CueScheduler();
    say(s, f(0, null, { pathAngleDeg: 90 }));
    expect(say(s, f(2, null, { pathAngleDeg: 90 }))).toBe("Your path is at 9 o'clock.");
    s.reset();
    say(s, f(10, null, { pathAngleDeg: 90 }));
    expect(say(s, f(12, null, { pathAngleDeg: 90 }))).toBe("Your path is at 9 o'clock.");
  });
});

describe("review findings", () => {
  it("a second same-side turn a few metres later still gets its 'now' line", () => {
    const s = new CueScheduler();
    expect(say(s, f(0, turn(3, "a")))).toBe("Turn left now.");
    expect(say(s, f(2, turn(3, "b")))).toBe("Turn left now.");
  });

  it("obstacle warnings 3-5 s apart are both said", () => {
    const s = new CueScheduler();
    expect(say(s, f(0, null, { events: ["obstacle"] }))).toBe("Something ahead.");
    expect(say(s, f(4, null, { events: ["obstacle"] }))).toBe("Something ahead.");
  });

  it("repeat after a stage line names the current next step of the same kind", () => {
    const s = new CueScheduler();
    say(s, f(0, turn(10)));
    expect(say(s, f(5, turn(4.5), { repeat: true }))).toBe("In 5 metres, turn left.");
  });
});

describe("repeat details (mutation gaps)", () => {
  it("repeat after an event line says that event, not the next turn", () => {
    const s = new CueScheduler();
    expect(say(s, f(0, null, { events: ["noRoute"] }))).toBe("No route there. Please ask staff.");
    expect(say(s, f(1, turn(20), { repeat: true }))).toBe("No route there. Please ask staff.");
  });

  it("repeat of the very same words inside the guard is still said", () => {
    const s = new CueScheduler();
    expect(say(s, f(0, turn(9)))).toBe("In 9 metres, turn left.");
    expect(say(s, f(1, turn(9), { repeat: true }))).toBe("In 9 metres, turn left.");
  });
});

describe("rides: the lift cue at most twice per ride", () => {
  it("once when first in range, once when near; the 10 m stage is skipped for rides", () => {
    const s = new CueScheduler();
    expect(say(s, f(0, lift(40)))).toBe("Lift ahead in 40 metres, to floor 2.");
    expect(say(s, f(10, lift(10)))).toBeNull();
    expect(say(s, f(11, lift(9)))).toBeNull();
    expect(say(s, f(12, lift(3.01)))).toBeNull();
    expect(say(s, f(13, lift(3)))).toBe("Lift ahead, to floor 2.");
    expect(say(s, f(20, lift(0)))).toBeNull();
  });

  it("walking all the way up to it says it exactly twice", () => {
    const s = new CueScheduler();
    const said: string[] = [];
    for (let i = 0; i <= 120; i++) {
      const c = say(s, f(i, lift(60 - i * 0.5)));
      if (c) said.push(c);
    }
    expect(said).toEqual(["Lift ahead in 60 metres, to floor 2.", "Lift ahead, to floor 2."]);
  });

  it("a re-route to the same lift does not say it again (the reason is said instead)", () => {
    const s = new CueScheduler();
    expect(say(s, f(0, lift(40)))).toBe("Lift ahead in 40 metres, to floor 2.");
    expect(say(s, f(10, lift(30), { events: ["rerouted"] }))).toBe("Re-routing.");
    expect(say(s, f(20, lift(29)))).toBeNull();
    expect(say(s, f(30, lift(2)))).toBe("Lift ahead, to floor 2.");
    s.reset(true);
    expect(say(s, f(40, lift(1)))).toBeNull();
  });

  it("a soft reset (re-route) keeps the ride but starts turns over; a full reset starts all over", () => {
    const s = new CueScheduler();
    say(s, f(0, turn(5)));
    say(s, f(10, lift(20)));
    s.reset(true);
    expect(say(s, f(20, turn(5)))).toBe("In 5 metres, turn left.");
    expect(say(s, f(30, lift(20)))).toBeNull();
    s.reset();
    expect(say(s, f(40, lift(20)))).toBe("Lift ahead in 20 metres, to floor 2.");
  });

  it("coming back to the lift after a turn in between does not say it again", () => {
    const s = new CueScheduler();
    say(s, f(0, lift(20)));
    expect(say(s, f(10, turn(5)))).toBe("In 5 metres, turn left.");
    expect(say(s, f(20, lift(15)))).toBeNull();
  });

  it("another lift is a new ride", () => {
    const s = new CueScheduler();
    say(s, f(0, lift(20)));
    expect(say(s, f(10, { kind: "ride", ride: "lift", at: node("l2"), toFloor: 2, distanceM: 20 }))).toBe("Lift ahead in 20 metres, to floor 2.");
  });

  it("repeat still says it on request (with the distance now)", () => {
    const s = new CueScheduler();
    say(s, f(0, lift(20)));
    expect(say(s, f(10, lift(12), { repeat: true }))).toBe("Lift ahead in 10 metres, to floor 2.");
    expect(say(s, f(20, lift(8)))).toBeNull();
  });
});
