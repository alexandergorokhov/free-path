// Owns: tests for AutoTour (the preview "Auto tour": the demo story as steps, run from what the lens reports).  Talks to: AutoTour.  Must not: touch Lens.
import { describe, expect, it } from "vitest";
import { AutoTour, TourObs, TOUR_STEPS, TOUR_TIMEOUT_S } from "../Assets/Scripts/core/AutoTour";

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
    expect(acts.slice(0, 7)).toEqual([
      "scan",
      "mode",
      "type:Is Northwind open?",
      "type:Does anyone sell umbrellas?",
      "TakeMeThere",
      "DemoWalk",
      "type:Take me to the cafe",
    ]);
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
    expect(endS).toBeGreaterThan(60);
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
    while ((a = tour.tick(idle(t))) === null || a.kind !== "press") t += 0.1;
    expect(a).toEqual({ kind: "press", button: "TakeMeThere" });
    // The route is not found yet: no walk however long we wait (until the timeout).
    expect(tour.tick(idle(t + 10))).toBe(null);
    const b = tour.tick(idle(t + 10.1, { floorFound: true }));
    expect(b).toBe(null); // the hold first
    expect(tour.tick(idle(t + 14, { floorFound: true }))).toEqual({ kind: "press", button: "DemoWalk" });
  });

  it("skips a press that is not needed (the voice guide already off, the walk already on)", () => {
    const steps = TOUR_STEPS.filter((s) => s.only);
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
    const waits = TOUR_STEPS.map((s) => s.until).filter((u) => u !== undefined);
    expect(waits).toEqual(expect.arrayContaining(["answered", "cue", "headsUp", "arrived", "floorFound", "atRideOrArrived"]));
  });
});
