// Owns: the preview "Auto tour": the demo story (the same as the LEAF demo-tour) as a list of steps, and which press comes next from what the lens reports (holds between beats, waits for the route / arrival / Pip's answer / a cue / a heads-up, presses skipped when not needed, a timeout).  Talks to: nothing (plain data in, one act out).  Must not: touch Lens, press anything itself, or decide routes or answers (it only presses what a person would press).

/** What the lens reports each frame. Counters (answers, headsUps) and the cue text are compared with their value when the step's act was done. */
export interface TourObs {
  nowS: number;
  floorFound: boolean;
  arrived: boolean;
  /** The next step of the route is a ride (lift) right here. */
  atRide: boolean;
  walking: boolean;
  guideOn: boolean;
  answers: number;
  cue: string;
  headsUps: number;
}

export type TourButton = "TakeMeThere" | "DemoWalk" | "LiftOut" | "Ride" | "VoiceGuide" | "FakeObstacle";

export type TourAct = { kind: "scan" } | { kind: "mode"; mode: "stepFree" } | { kind: "type"; text: string } | { kind: "press"; button: TourButton };

export type TourWait = "floorFound" | "arrived" | "atRideOrArrived" | "answered" | "cue" | "headsUp";

export interface TourStep {
  /** Seconds to wait before the act (after the previous step's hold). */
  before?: number;
  act?: TourAct;
  /** The act is done only when this holds (else the step is skipped). */
  only?: (o: TourObs) => boolean;
  until?: TourWait;
  /** Seconds the beat is held once the wait is over. */
  hold: number;
  what: string;
}

/** Seconds a wait may take before the tour gives up. */
export const TOUR_TIMEOUT_S = 90;

const BEAT = 3.5;
const press = (button: TourButton): TourAct => ({ kind: "press", button });
const type = (text: string): TourAct => ({ kind: "type", text });

/** The story, beat by beat, with the same holds as the LEAF demo-tour. */
export function tourSteps(): TourStep[] {
  return [
  { act: { kind: "scan" }, hold: 1.5, what: "scan the sign" },
  { act: { kind: "mode", mode: "stepFree" }, hold: BEAT, what: "step-free" },
  // One dictated line and the trip starts (no store questions first: choosing took 15 s).
  { act: type("Take me to Northwind"), until: "floorFound", hold: BEAT, what: "route found" },
  { act: press("VoiceGuide"), only: (o) => o.guideOn, hold: 0, what: "voice guide off" },
  { act: press("DemoWalk"), only: (o) => !o.walking, hold: 0.5, what: "walk" },
  { until: "arrived", hold: BEAT, what: "arrived at Northwind" },
  // A short look at the new line, then walk at once: the beat plays behind Pip, not facing the shop.
  { act: type("Take me to the cafe"), until: "floorFound", hold: 1.2, what: "café route found" },
  { act: press("DemoWalk"), only: (o) => !o.walking, hold: 4, what: "walk" },
  { act: press("LiftOut"), hold: BEAT, what: "lift out" },
  { act: type("Pip, what's your favourite shop?"), until: "answered", hold: BEAT, what: "Pip answered" },
  { act: press("DemoWalk"), only: (o) => !o.walking, until: "atRideOrArrived", hold: 0, what: "at the lift" },
  { before: 1.5, act: press("Ride"), only: (o) => !o.arrived, until: "arrived", hold: 0, what: "arrived at the café" },
  { hold: BEAT + 2, what: "hold the arrival" },
  // A short side beat: the item search (an answer, no trip).
  { act: type("Does anyone sell umbrellas?"), hold: BEAT * 2, what: "umbrellas" },
  { act: type("Where's the toilet"), until: "floorFound", hold: 0, what: "toilet route found" },
  { act: press("VoiceGuide"), only: (o) => !o.guideOn, hold: 0, what: "voice guide on" },
  { act: press("DemoWalk"), only: (o) => !o.walking, until: "cue", hold: BEAT, what: "a spoken cue" },
  { act: press("FakeObstacle"), until: "headsUp", hold: BEAT, what: "heads-up" },
  { act: press("DemoWalk"), only: (o) => o.walking, hold: 0, what: "stop the walk" },
  { act: press("VoiceGuide"), only: (o) => o.guideOn, hold: 0, what: "voice guide off" },
  ];
}

type Phase = "before" | "wait" | "hold";

export class AutoTour {
  private readonly steps = tourSteps();
  private step = -1;
  private phase: Phase = "before";
  private since = 0;
  private base: TourObs | null = null;
  private _failed: string | null = null;

  get running(): boolean {
    return this.step >= 0;
  }

  /** Why the last run gave up (the step's name), or null. */
  get failed(): string | null {
    return this._failed;
  }

  start(nowS: number): void {
    this.step = 0;
    this.phase = "before";
    this.since = nowS;
    this.base = null;
    this._failed = null;
  }

  stop(): void {
    this.step = -1;
  }

  /** One frame: the act to do now, or null. */
  tick(o: TourObs): TourAct | null {
    while (this.running) {
      const s = this.steps[this.step];
      if (this.phase === "before") {
        if (o.nowS - this.since < (s.before ?? 0)) return null;
        const doIt = s.act !== undefined && (s.only === undefined || s.only(o));
        this.base = o;
        this.enter("wait", o.nowS);
        if (doIt) return s.act!;
        if (s.act !== undefined) {
          this.next(o.nowS);
          continue;
        }
      }
      if (this.phase === "wait") {
        if (s.until !== undefined && !waitOver(s.until, o, this.base!)) {
          if (o.nowS - this.since > TOUR_TIMEOUT_S) {
            this._failed = `timed out waiting for: ${s.what}`;
            this.stop();
          }
          return null;
        }
        // The hold starts when the wait ends (with nothing to wait for, that is the act itself).
        if (s.until !== undefined) this.enter("hold", o.nowS);
        else this.phase = "hold";
      }
      if (o.nowS - this.since < s.hold) return null;
      this.next(o.nowS);
    }
    return null;
  }

  private enter(phase: Phase, nowS: number): void {
    this.phase = phase;
    this.since = nowS;
  }

  private next(nowS: number): void {
    this.step += 1;
    this.enter("before", nowS);
    if (this.step >= this.steps.length) this.stop();
  }
}

/** Whether a wait is over: `base` is what the lens reported when the step's act was done. */
export function waitOver(w: TourWait, o: TourObs, base: TourObs): boolean {
  switch (w) {
    case "floorFound":
      return o.floorFound;
    case "arrived":
      return o.arrived;
    case "atRideOrArrived":
      return o.atRide || o.arrived;
    case "answered":
      return o.answers > base.answers;
    case "cue":
      return o.cue !== base.cue;
    case "headsUp":
      return o.headsUps > base.headsUps;
  }
}
