// Owns: tests for CuePhrases (Ahead / arrival / clock / events -> clip keys + caption).  Talks to: CuePhrases, VoiceClips.  Must not: touch Lens.
import { describe, expect, it } from "vitest";
import {
  aheadCue,
  arrivedCue,
  clockCue,
  lineCue,
  nextStepText,
  distanceKeys,
  distanceText,
  eventCue,
  NOW_M,
  NEW_DESTINATION,
  routeStart,
  rideCue,
  roundDistanceM,
  turnCue,
} from "../Assets/Scripts/core/CuePhrases";
import { Ahead } from "../Assets/Scripts/core/RouteCursor";
import { MapNode } from "../Assets/Scripts/core/MapTypes";
import { hasClip } from "../Assets/Scripts/core/VoiceClips";

const node = (id: string, floor = 1): MapNode => ({ id, floor, x: 0, y: 0, kind: "junction" });

describe("roundDistanceM", () => {
  it("whole metres up to 10 (never below 1)", () => {
    expect(roundDistanceM(0)).toBe(1);
    expect(roundDistanceM(0.4)).toBe(1);
    expect(roundDistanceM(1.49)).toBe(1);
    expect(roundDistanceM(1.5)).toBe(2);
    expect(roundDistanceM(3.2)).toBe(3);
    expect(roundDistanceM(9.6)).toBe(10);
    expect(roundDistanceM(10)).toBe(10);
  });
  it("nearest 5 up to 30", () => {
    expect(roundDistanceM(10.1)).toBe(10);
    expect(roundDistanceM(12.4)).toBe(10);
    expect(roundDistanceM(12.5)).toBe(15);
    expect(roundDistanceM(17.4)).toBe(15);
    expect(roundDistanceM(17.5)).toBe(20);
    expect(roundDistanceM(23)).toBe(25);
    expect(roundDistanceM(30)).toBe(30);
  });
  it("nearest 10 up to 100", () => {
    expect(roundDistanceM(30.1)).toBe(30);
    expect(roundDistanceM(34.9)).toBe(30);
    expect(roundDistanceM(35)).toBe(40);
    expect(roundDistanceM(64)).toBe(60);
    expect(roundDistanceM(96)).toBe(100);
    expect(roundDistanceM(100)).toBe(100);
  });
  it("null (more than 100) past 100", () => {
    expect(roundDistanceM(100.1)).toBeNull();
    expect(roundDistanceM(250)).toBeNull();
  });
  it("negative counts as 0", () => {
    expect(roundDistanceM(-5)).toBe(1);
  });
});

describe("distanceKeys / distanceText", () => {
  it("number + metres", () => {
    expect(distanceKeys(10)).toEqual(["n10", "metres"]);
    expect(distanceText(10)).toBe("10 metres");
    expect(distanceKeys(22)).toEqual(["n20", "metres"]);
    expect(distanceText(22)).toBe("20 metres");
  });
  it("singular metre for 1", () => {
    expect(distanceKeys(0.8)).toEqual(["n1", "metre"]);
    expect(distanceText(0.8)).toBe("1 metre");
  });
  it("more than 100 metres", () => {
    expect(distanceKeys(140)).toEqual(["more_than", "n100", "metres"]);
    expect(distanceText(140)).toBe("more than 100 metres");
  });
});

describe("turnCue", () => {
  it("In 10 metres, turn left.", () => {
    expect(turnCue("left", 10)).toEqual({ kind: "turn", keys: ["in", "n10", "metres", "turn_left"], caption: "In 10 metres, turn left." });
  });
  it("In 40 metres, turn right.", () => {
    expect(turnCue("right", 38)).toEqual({ kind: "turn", keys: ["in", "n40", "metres", "turn_right"], caption: "In 40 metres, turn right." });
  });
  it("Turn left now. at 3 m or closer", () => {
    expect(NOW_M).toBe(3);
    expect(turnCue("left", 3)).toEqual({ kind: "turnNow", keys: ["turn_left", "now"], caption: "Turn left now." });
    expect(turnCue("right", 0)).toEqual({ kind: "turnNow", keys: ["turn_right", "now"], caption: "Turn right now." });
  });
  it("just over 3 m is still a distance", () => {
    expect(turnCue("left", 3.1).keys).toEqual(["in", "n3", "metres", "turn_left"]);
  });
  it("far away", () => {
    expect(turnCue("left", 300).caption).toBe("In more than 100 metres, turn left.");
  });
});

describe("rideCue", () => {
  it("Lift ahead in 10 metres, to floor 2.", () => {
    expect(rideCue("lift", 2, 10)).toEqual({
      kind: "ride",
      keys: ["lift_ahead", "in", "n10", "metres", "to_floor_2"],
      caption: "Lift ahead in 10 metres, to floor 2.",
    });
  });
  it("each ride kind has its own words", () => {
    expect(rideCue("escalator", 1, 6).keys[0]).toBe("escalator_ahead");
    expect(rideCue("escalator", 1, 6).caption).toBe("Escalator ahead in 6 metres, to floor 1.");
    expect(rideCue("stairs", 1, 6).keys[0]).toBe("stairs_ahead");
    expect(rideCue("stairs", 1, 6).caption).toBe("Stairs ahead in 6 metres, to floor 1.");
    expect(rideCue("ramp", 1, 6).keys[0]).toBe("ramp_ahead");
    expect(rideCue("ramp", 1, 6).caption).toBe("Ramp ahead in 6 metres, to floor 1.");
  });
  it("near: Lift ahead, on your right, to floor 2.", () => {
    expect(rideCue("lift", 2, 2, "right")).toEqual({
      kind: "rideNow",
      keys: ["lift_ahead", "on_your_right", "to_floor_2"],
      caption: "Lift ahead, on your right, to floor 2.",
    });
    expect(rideCue("lift", 2, 3, "left").keys).toEqual(["lift_ahead", "on_your_left", "to_floor_2"]);
  });
  it("near without a side", () => {
    expect(rideCue("lift", 2, 1).keys).toEqual(["lift_ahead", "to_floor_2"]);
    expect(rideCue("lift", 2, 1).caption).toBe("Lift ahead, to floor 2.");
  });
  it("side is ignored while still far", () => {
    expect(rideCue("lift", 2, 8, "left").keys).toEqual(["lift_ahead", "in", "n8", "metres", "to_floor_2"]);
  });
  it("floors without a clip are left out", () => {
    expect(rideCue("lift", 42, 1, "left")).toEqual({ kind: "rideNow", keys: ["lift_ahead", "on_your_left"], caption: "Lift ahead, on your left." });
    expect(rideCue("lift", -1, 10).keys).toEqual(["lift_ahead", "in", "n10", "metres"]);
    expect(rideCue("lift", -1, 10).caption).toBe("Lift ahead in 10 metres.");
    expect(rideCue("lift", 1.5, 1).keys).toEqual(["lift_ahead"]);
    expect(rideCue("lift", 1.5, 1).caption).toBe("Lift ahead.");
  });
  it("floor 0 and 5 have clips", () => {
    expect(rideCue("lift", 0, 1).keys).toContain("to_floor_0");
    expect(rideCue("lift", 5, 1).keys).toContain("to_floor_5");
    expect(rideCue("lift", 6, 1).keys).not.toContain("to_floor_6");
  });
});

describe("arrivedCue", () => {
  it("Arrived.", () => {
    expect(arrivedCue()).toEqual({ kind: "arrived", keys: ["arrived"], caption: "Arrived." });
  });
  it("Arrived, door on your left / right.", () => {
    expect(arrivedCue("left")).toEqual({ kind: "arrived", keys: ["arrived", "door_on_your_left"], caption: "Arrived, door on your left." });
    expect(arrivedCue("right")).toEqual({ kind: "arrived", keys: ["arrived", "door_on_your_right"], caption: "Arrived, door on your right." });
  });
});

describe("aheadCue (from RouteCursor.next())", () => {
  it("turn", () => {
    const a: Ahead = { kind: "turn", side: "right", at: node("j1"), distanceM: 9.7 };
    expect(aheadCue(a)).toEqual(turnCue("right", 9.7));
  });
  it("ride (side passed through)", () => {
    const a: Ahead = { kind: "ride", ride: "lift", at: node("l1"), toFloor: 2, distanceM: 2 };
    expect(aheadCue(a, { side: "left" })).toEqual(rideCue("lift", 2, 2, "left"));
    expect(aheadCue(a)).toEqual(rideCue("lift", 2, 2));
  });
  it("arrive far: Destination in 20 metres.", () => {
    const a: Ahead = { kind: "arrive", at: node("p1"), distanceM: 21 };
    expect(aheadCue(a)).toEqual({ kind: "destination", keys: ["destination", "in", "n20", "metres"], caption: "Destination in 20 metres." });
  });
  it("arrive near is the arrival line (door side passed through)", () => {
    const a: Ahead = { kind: "arrive", at: node("p1"), distanceM: 3 };
    expect(aheadCue(a, { doorSide: "left" })).toEqual(arrivedCue("left"));
    expect(aheadCue({ ...a, distanceM: 0 })).toEqual(arrivedCue());
  });
});

describe("clockCue", () => {
  it("Your path is at 4 o'clock.", () => {
    expect(clockCue(-120)).toEqual({ kind: "clock", keys: ["your_path_is_at", "oclock_4"], caption: "Your path is at 4 o'clock." });
    expect(clockCue(90).keys).toEqual(["your_path_is_at", "oclock_9"]);
    expect(clockCue(0).caption).toBe("Your path is at 12 o'clock.");
  });
});

describe("eventCue", () => {
  it("re-routing", () => {
    expect(eventCue("rerouted")).toEqual({ kind: "rerouted", keys: ["rerouting"], caption: "Re-routing." });
  });
  it("lift out of service", () => {
    expect(eventCue("liftOutOfService")).toEqual({ kind: "liftOutOfService", keys: ["lift_out_of_service"], caption: "Lift out of service." });
  });
  it("no route: ask staff", () => {
    expect(eventCue("noRoute")).toEqual({ kind: "noRoute", keys: ["no_route", "ask_staff"], caption: "No route there. Please ask staff." });
  });
  it("obstacle", () => {
    expect(eventCue("obstacle")).toEqual({ kind: "obstacle", keys: ["something_ahead"], caption: "Something ahead." });
  });
});

describe("lineCue", () => {
  it("one fixed line, caption is its text (companion and system lines)", () => {
    expect(lineCue("pip_this_way")).toEqual({ kind: "line", keys: ["pip_this_way"], caption: "This way!" });
    expect(lineCue("pip_hi").caption).toBe("Hi, I'm Pip! Where shall we go?");
  });
});

describe("routeStart (D3: which line starts a new route)", () => {
  it("a first route or a new destination is a fresh start: Let's go, no re-route event", () => {
    expect(routeStart("")).toEqual({ line: "pip_lets_go", rerouted: false, cue: lineCue("pip_lets_go") });
    expect(routeStart(NEW_DESTINATION)).toEqual({ line: "pip_lets_go", rerouted: false, cue: lineCue("pip_lets_go") });
    expect(NEW_DESTINATION).toBe("Now to ");
  });
  it("off route or lifts back: a new way (no cause named), and a re-route event", () => {
    for (const reason of ["Re-routed. ", "Lifts working again. "]) {
      expect(routeStart(reason)).toEqual({ line: "pip_new_way", rerouted: true, cue: lineCue("pip_new_way") });
    }
  });
  it("a closed lift says why before the new way, in voice and caption", () => {
    expect(routeStart("Lift out of service. ", "lift")).toEqual({
      line: "pip_new_way",
      rerouted: true,
      cue: { kind: "line", keys: ["lift_out_of_service", "pip_new_way"], caption: "Lift out of service. Hmm, let's try another way." },
    });
  });
  it("a closed escalator / stairs / ramp is named in the caption (no clip for it: the voice says the new way only)", () => {
    expect(routeStart("x", "escalator").cue).toEqual({ kind: "line", keys: ["pip_new_way"], caption: "The escalator is closed. Hmm, let's try another way." });
    expect(routeStart("x", "stairs").cue.caption).toBe("The stairs are closed. Hmm, let's try another way.");
    expect(routeStart("x", "ramp").cue.caption).toBe("The ramp is closed. Hmm, let's try another way.");
  });
  it("a closure is always a re-route, even with no reason text", () => {
    expect(routeStart("", "lift").rerouted).toBe(true);
    expect(routeStart(NEW_DESTINATION, "stairs").line).toBe("pip_new_way");
  });
  it("every key it can say has a clip", () => {
    for (const closed of [undefined, "lift", "escalator", "stairs", "ramp"] as const)
      for (const reason of ["", NEW_DESTINATION, "Re-routed. "]) for (const k of routeStart(reason, closed).cue.keys) expect(hasClip(k)).toBe(true);
  });
});

describe("nextStepText (the panel's next-step line)", () => {
  const at = (floor = 1, label?: string): MapNode => ({ id: "n", floor, x: 0, y: 0, kind: "junction", label });
  const ride = (d: number, toFloor = 2, kind: "lift" | "escalator" | "stairs" | "ramp" = "lift"): Ahead => ({ kind: "ride", ride: kind, at: at(1), toFloor, distanceM: d });
  it("a ride says no distance: walking toward it does not change the line", () => {
    const far = nextStepText(ride(40));
    expect(far).toBe("Lift ahead · to floor 2");
    for (let d = 40; d > 3; d -= 0.5) expect(nextStepText(ride(d))).toBe(far);
  });
  it("a ride changes once, when you reach it", () => {
    expect(nextStepText(ride(3.0001))).toBe("Lift ahead · to floor 2");
    expect(nextStepText(ride(3))).toBe("Lift ahead, right here · to floor 2");
    expect(nextStepText(ride(0))).toBe("Lift ahead, right here · to floor 2");
  });
  it("other rides by name; no floor part on the same floor", () => {
    expect(nextStepText(ride(9, 2, "escalator"))).toBe("Escalator ahead · to floor 2");
    expect(nextStepText(ride(9, 2, "stairs"))).toBe("Stairs ahead · to floor 2");
    expect(nextStepText(ride(1, 1, "ramp"))).toBe("Ramp ahead, right here");
  });
  it("turns and the place keep their distance in whole metres", () => {
    expect(nextStepText({ kind: "turn", side: "left", at: at(), distanceM: 8.4 })).toBe("In 8 m, turn left");
    expect(nextStepText({ kind: "turn", side: "right", at: at(), distanceM: 0.4 })).toBe("Turn right now");
    expect(nextStepText({ kind: "turn", side: "right", at: at(), distanceM: -2 })).toBe("Turn right now");
    expect(nextStepText({ kind: "arrive", at: at(1, "Coffee"), distanceM: 12.6 })).toBe("Coffee in 13 m");
    expect(nextStepText({ kind: "arrive", at: at(1, "Coffee"), distanceM: 0.2 })).toBe("Coffee is here");
    expect(nextStepText({ kind: "arrive", at: at(1), distanceM: 5 })).toBe("Place in 5 m");
  });
});
