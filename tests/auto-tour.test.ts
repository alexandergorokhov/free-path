// Owns: tests for AutoTour (the preview "Auto tour": the demo story as steps, run from what the lens reports).  Talks to: AutoTour.  Must not: touch Lens.
import { describe, expect, it } from "vitest";
import { AutoTour, TourObs, tourSteps, TOUR_TIMEOUT_S, waitOver } from "../Assets/Scripts/core/AutoTour";

const idle = (nowS: number, o: Partial<TourObs> = {}): TourObs => ({
  nowS,
  floorFound: false,
  arrived: false,
  atRide: false,
  walking: false,
  guideOn: false,
  answers: 0,
  cue: "",
  headsUps: 0,
  ...o,
});

/** Runs the tour against a tiny fake lens that reacts to each act at once, and returns the acts in order. */
function play(): { acts: string[]; endS: number } {
  const tour = new AutoTour();
  let o = idle(0);
  tour.start(0);
  const acts: string[] = [];
  for (let t = 0; t < 400 && tour.running; t += 0.1) {
    // The fake walk arrives one tick after it starts (and stops, like the demo walker), at a lift or the door.
    o = o.walking ? { ...o, nowS: t, walking: false, arrived: true, atRide: true } : { ...o, nowS: t };
    const a = tour.tick(o);
    if (!a) continue;
    acts.push(a.kind === "type" ? `type:${a.text}` : a.kind === "press" ? a.button : a.kind);
    if (a.kind === "type") {
      o = { ...o, floorFound: /take me|toilet/i.test(a.text), arrived: false, atRide: false };
      if (a.text.startsWith("Pip")) o = { ...o, answers: o.answers + 1 };
    }
    if (a.kind === "press") {
      if (a.button === "TakeMeThere") o = { ...o, floorFound: true, arrived: false };
      if (a.button === "DemoWalk") o = { ...o, walking: !o.walking, cue: `${o.cue}+` };
      if (a.button === "VoiceGuide") o = { ...o, guideOn: !o.guideOn };
      if (a.button === "FakeObstacle") o = { ...o, headsUps: o.headsUps + 1 };
      if (a.button === "Ride") o = { ...o, arrived: true };
    }
  }
  return { acts, endS: o.nowS };
}

describe("AutoTour: the demo story", () => {
  it("plays the same story as the LEAF demo-tour, in order", () => {
    const { acts } = play();
    // The first trip is one dictated line: no store questions before it (Alex: choosing took 15 s).
    expect(acts.slice(0, 5)).toEqual([
      "scan",
      "mode",
      "type:Take me to Northwind",
      "DemoWalk",
      "type:Take me to the cafe",
    ]);
    // The item search is a short side beat after the café, then the restroom trip.
    expect(acts.indexOf("type:Does anyone sell umbrellas?")).toBeGreaterThan(acts.indexOf("Ride"));
    expect(acts.indexOf("type:Where's the toilet")).toBeGreaterThan(acts.indexOf("type:Does anyone sell umbrellas?"));
    expect(acts).not.toContain("type:Is Northwind open?");
    expect(acts).not.toContain("TakeMeThere");
    expect(acts).toContain("LiftOut");
    expect(acts).toContain("type:Pip, what's your favourite shop?");
    expect(acts.indexOf("type:Where's the toilet")).toBeGreaterThan(acts.indexOf("LiftOut"));
    // Clean-up: the guide it switched on goes off again.
    expect(acts.slice(-2)).toEqual(["FakeObstacle", "VoiceGuide"]);
  });

  it("finishes, then stops on its own", () => {
    const tour = new AutoTour();
    tour.start(0);
    expect(tour.running).toBe(true);
    const { endS } = play();
    expect(endS).toBeGreaterThan(40);
    expect(endS).toBeLessThan(200);
  });

  it("holds each beat: nothing happens during a hold", () => {
    const tour = new AutoTour();
    tour.start(0);
    expect(tour.tick(idle(0))?.kind).toBe("scan");
    expect(tour.tick(idle(0.5))).toBe(null);
    expect(tour.tick(idle(1.6))?.kind).toBe("mode");
    expect(tour.tick(idle(3))).toBe(null);
  });

  it("waits for what the lens reports (the route found) before going on", () => {
    const tour = new AutoTour();
    tour.start(0);
    let t = 0;
    let a = null;
    while (t < 60 && ((a = tour.tick(idle(t))) === null || a.kind !== "type")) t += 0.1;
    expect(a).toEqual({ kind: "type", text: "Take me to Northwind" });
    // The route is not found yet: no walk however long we wait (until the timeout).
    expect(tour.tick(idle(t + 10))).toBe(null);
    const b = tour.tick(idle(t + 10.1, { floorFound: true }));
    expect(b).toBe(null); // the hold first
    expect(tour.tick(idle(t + 14, { floorFound: true }))).toEqual({ kind: "press", button: "DemoWalk" });
  });

  it("skips a press that is not needed (the voice guide already off, the walk already on)", () => {
    const steps = tourSteps().filter((s) => s.only);
    expect(steps.length).toBeGreaterThan(0);
    const tour = new AutoTour();
    tour.start(0);
    const seen: string[] = [];
    for (let t = 0; t < 30; t += 0.1) {
      const a = tour.tick(idle(t, { floorFound: true }));
      if (a) seen.push(a.kind === "press" ? a.button : a.kind);
    }
    expect(seen.filter((x) => x === "VoiceGuide")).toEqual([]);
  });

  it("gives up after the timeout when the lens never reports the wait is over, and says where", () => {
    const tour = new AutoTour();
    tour.start(0);
    let t = 0;
    while (tour.running && t < 200) {
      tour.tick(idle(t));
      t += 0.1;
    }
    expect(tour.running).toBe(false);
    expect(tour.failed).toMatch(/route found/);
    expect(t).toBeGreaterThan(TOUR_TIMEOUT_S);
  });

  it("stop() ends it at once; start() plays it from the top again", () => {
    const tour = new AutoTour();
    tour.start(0);
    tour.tick(idle(0));
    tour.stop();
    expect(tour.running).toBe(false);
    expect(tour.tick(idle(5))).toBe(null);
    tour.start(10);
    expect(tour.failed).toBe(null);
    expect(tour.tick(idle(10))?.kind).toBe("scan");
  });

  it("not started: does nothing", () => {
    const tour = new AutoTour();
    expect(tour.running).toBe(false);
    expect(tour.tick(idle(1))).toBe(null);
  });

  it("counts on reports that change, not on values: Pip's answer, a new cue, a heads-up", () => {
    const waits = tourSteps().map((s) => s.until).filter((u) => u !== undefined);
    expect(waits).toEqual(expect.arrayContaining(["answered", "cue", "headsUp", "arrived", "floorFound", "atRideOrArrived"]));
  });

  it("holds each beat as long as the LEAF demo-tour does", () => {
    // The café route: a short look at the new line (1.2 s), then walk at once (the beat plays behind Pip, not facing the shop).
    expect(tourSteps().map((s) => s.hold)).toEqual([1.5, 3.5, 3.5, 0, 0.5, 3.5, 1.2, 4, 3.5, 3.5, 0, 0, 5.5, 7, 0, 0, 3.5, 3.5, 0, 0]);
    expect(tourSteps().filter((s) => s.before !== undefined).map((s) => [s.what, s.before])).toEqual([["arrived at the café", 1.5]]);
  });

  it("every step has a name (a timeout says which wait it gave up on)", () => {
    const names = tourSteps().map((s) => s.what);
    expect(names.every((n) => n.length > 3)).toBe(true);
    expect(names).toContain("arrived at Northwind");
    expect(names.slice(-2)).toEqual(["stop the walk", "voice guide off"]);
  });

  it("presses only what is needed: walk when stopped, ride when not there yet, guide off/on as it stands", () => {
    const step = (what: string, i = 0) => tourSteps().filter((s) => s.what === what)[i];
    const o = idle(0);
    expect(step("walk").only!(o)).toBe(true);
    expect(step("walk").only!({ ...o, walking: true })).toBe(false);
    expect(step("at the lift").only!(o)).toBe(true);
    expect(step("at the lift").only!({ ...o, walking: true })).toBe(false);
    expect(step("a spoken cue").only!({ ...o, walking: true })).toBe(false);
    expect(step("arrived at the café").only!(o)).toBe(true);
    expect(step("arrived at the café").only!({ ...o, arrived: true })).toBe(false);
    expect(step("voice guide off").only!(o)).toBe(false);
    expect(step("voice guide off").only!({ ...o, guideOn: true })).toBe(true);
    expect(step("voice guide on").only!({ ...o, guideOn: true })).toBe(false);
    expect(step("stop the walk").only!(o)).toBe(false);
    expect(step("stop the walk").only!({ ...o, walking: true })).toBe(true);
    expect(tourSteps().filter((s) => s.only).length).toBe(9);
  });

  it("waits are over only when the lens says so (counters must grow, the cue must change)", () => {
    const b = idle(0, { answers: 2, headsUps: 1, cue: "lift ahead" });
    expect(waitOver("floorFound", b, b)).toBe(false);
    expect(waitOver("floorFound", { ...b, floorFound: true }, b)).toBe(true);
    expect(waitOver("arrived", b, b)).toBe(false);
    expect(waitOver("arrived", { ...b, arrived: true }, b)).toBe(true);
    expect(waitOver("atRideOrArrived", b, b)).toBe(false);
    expect(waitOver("atRideOrArrived", { ...b, atRide: true }, b)).toBe(true);
    expect(waitOver("atRideOrArrived", { ...b, arrived: true }, b)).toBe(true);
    expect(waitOver("answered", b, b)).toBe(false);
    expect(waitOver("answered", { ...b, answers: 3 }, b)).toBe(true);
    expect(waitOver("cue", b, b)).toBe(false);
    expect(waitOver("cue", { ...b, cue: "turn left" }, b)).toBe(true);
    expect(waitOver("headsUp", b, b)).toBe(false);
    expect(waitOver("headsUp", { ...b, headsUps: 2 }, b)).toBe(true);
  });

  it("a step with only a wait does nothing itself (null, not an empty act)", () => {
    const tour = new AutoTour();
    tour.start(0);
    let t = 0;
    let walked = false;
    while (!walked && t < 60) {
      const a = tour.tick(idle(t, { floorFound: true }));
      walked = a !== null && a.kind === "press" && a.button === "DemoWalk";
      t += 0.1;
    }
    expect(walked).toBe(true);
    // Now waiting to arrive at Northwind (after the 0.5 s hold): nothing to do.
    for (let k = 0; k < 20; k++) expect(tour.tick(idle(t + k, { floorFound: true }))).toBe(null);
    expect(tour.running).toBe(true);
  });

  it("waits the step's 'before' time, then presses Ride", () => {
    const tour = new AutoTour();
    tour.start(0);
    let o = idle(0, { floorFound: true });
    let t = 0;
    let last = "";
    // Walk through until the chat is answered, arriving everywhere at once except at the lift.
    while (t < 200 && last !== "at-lift") {
      const a = tour.tick({ ...o, nowS: t });
      if (a && a.kind === "type" && a.text.startsWith("Pip")) o = { ...o, answers: o.answers + 1 };
      if (a && a.kind === "type" && a.text.startsWith("Take me")) o = { ...o, arrived: false };
      if (a && a.kind === "press" && a.button === "DemoWalk") o = { ...o, arrived: o.answers > 0 ? false : true, atRide: o.answers > 0 };
      if (a && a.kind === "press" && a.button === "DemoWalk" && o.answers > 0) last = "at-lift";
      t += 0.1;
    }
    expect(last).toBe("at-lift");
    // At the lift now: the wait is over, then 1.5 s before the Ride press.
    const t0 = t;
    expect(tour.tick({ ...o, nowS: t0 })).toBe(null);
    expect(tour.tick({ ...o, nowS: t0 + 1.4 })).toBe(null);
    expect(tour.tick({ ...o, nowS: t0 + 1.6 })).toEqual({ kind: "press", button: "Ride" });
  });

  it("a hold ends at its time, not before", () => {
    const tour = new AutoTour();
    tour.start(0);
    tour.tick(idle(0));
    expect(tour.tick(idle(1.49))).toBe(null);
    expect(tour.tick(idle(1.5))?.kind).toBe("mode");
  });

  it("gives up only once the wait is past the timeout", () => {
    const tour = new AutoTour();
    tour.start(0);
    let t = 0;
    let a = null;
    while (t < 60 && ((a = tour.tick(idle(t))) === null || a.kind !== "type")) t += 0.1;
    tour.tick(idle(t + TOUR_TIMEOUT_S));
    expect(tour.running).toBe(true);
    tour.tick(idle(t + TOUR_TIMEOUT_S + 0.1));
    expect(tour.running).toBe(false);
  });
});
