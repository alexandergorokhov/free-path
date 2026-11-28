// Owns: where the companion (Pip) is on the route: ~7 m ahead of you on the line, walk / hurry speed, waiting when you lag or at a ride, riding with you, the arrival trick, its plan point + floor + heading.  Talks to: RouteCursor (types only).  Must not: leave the route line, read a clock (dt is passed in), use AI, or touch Lens.
import { OkRoute, PlanPoint } from "./RouteCursor";

/** It keeps this far ahead of you along the route. */
export const LEAD_M = 7;
/** More than this far ahead of you, it stops and waits (until you are back within LEAD_M). */
export const WAIT_GAP_M = 10;
/** Normal walking speed. */
export const WALK_MPS = 1.4;
/** Speed when it is more than HURRY_GAP_M short of its spot. */
export const HURRY_MPS = 2.5;
export const HURRY_GAP_M = 2;
/** A new route starts it this far ahead of you. */
export const START_LEAD_M = 1.5;

/**
 * idle: standing at its spot (you stopped) · walk / hurry: moving this frame · waitForYou: you are over 10 m behind ·
 * waitAtRide: at the start of a lift / escalator / stairs until you ride · atDestination: at the end ·
 * trick: the one frame it reached the end with you arrived (play the trick once).
 */
export type PacerState = "idle" | "walk" | "hurry" | "waitForYou" | "waitAtRide" | "atDestination" | "trick";

/** You, as the route sees you (RouteCursor progress, floor, arrival). */
export interface PersonInput {
  progressM: number;
  floor: number;
  arrived: boolean;
}

export interface CompanionPose {
  /** Plan metres, always on the route line. */
  point: PlanPoint;
  floor: number;
  /** Unit plan direction of travel along the line. */
  heading: PlanPoint;
  /** Same measure as RouteCursor.progressM (rides count 0 m). */
  progressM: number;
  state: PacerState;
  /** Standing still: turn to look at you instead of along the line. */
  facePerson: boolean;
  /** It was placed or rode a lift this frame: snap, don't tween. */
  jumped: boolean;
}

export function personOf(c: { progressM: number; floor: number; status: string }): PersonInput {
  return { progressM: c.progressM, floor: c.floor, arrived: c.status === "arrived" };
}

interface Track {
  nodes: OkRoute["nodes"];
  /** Leg i changes floor (a ride: the companion never takes it alone). */
  cross: boolean[];
  geo: number[];
  cum: number[];
  /** First node of each stretch between rides. */
  starts: number[];
  last: number;
}

export class CompanionPacer {
  private t: Track | null = null;
  /** Leg it is on; t.last means at the last node. A ride leg means standing at its start. */
  private leg = 0;
  private s = 0;
  private _state: PacerState = "idle";
  private trickDone = false;
  private jumped = false;

  get state(): PacerState {
    return this._state;
  }

  get pose(): CompanionPose | null {
    const t = this.t;
    if (t === null) return null;
    const a = t.nodes[this.leg];
    let point: PlanPoint = { x: a.x, y: a.y };
    if (this.leg < t.last && !t.cross[this.leg]) {
      const d = this.dir(this.leg);
      const along = this.s - t.cum[this.leg];
      point = { x: a.x + d.x * along, y: a.y + d.y * along };
    }
    const moving = this._state === "walk" || this._state === "hurry";
    return { point, floor: a.floor, heading: this.heading(), progressM: this.s, state: this._state, facePerson: !moving, jumped: this.jumped };
  }

  /** A new route (start or re-route): restart on the new line just ahead of you, on your stretch. */
  setRoute(route: OkRoute, person?: PersonInput): void {
    const nodes = route.nodes;
    const last = nodes.length - 1;
    const cross = route.legs.map((_, i) => nodes[i].floor !== nodes[i + 1].floor);
    const geo = route.legs.map((_, i) => (cross[i] ? 0 : Math.hypot(nodes[i + 1].x - nodes[i].x, nodes[i + 1].y - nodes[i].y)));
    const cum = [0];
    for (const g of geo) cum.push(cum[cum.length - 1] + g);
    const starts = [0];
    cross.forEach((c, i) => c && starts.push(i + 1));
    this.t = { nodes, cross, geo, cum, starts, last };
    const you = { progressM: person?.progressM ?? 0, floor: person?.floor ?? nodes[0].floor };
    this.leg = this.stretchOf(you);
    this.s = Math.max(cum[this.leg], Math.min(this.clamp(you.progressM) + START_LEAD_M, this.cap()));
    this.advance();
    this._state = "idle";
    this.trickDone = false;
    this.jumped = true;
  }

  clear(): void {
    this.t = null;
    this._state = "idle";
  }

  /** Call every frame with the frame time and where you are. Returns the new pose (null without a route). */
  update(dtS: number, person: PersonInput): CompanionPose | null {
    const t = this.t;
    if (t === null) return null;
    // A bad tracking frame (NaN / Infinity) must not move the dog or hang the loop below.
    if (!Number.isFinite(person.progressM)) return this.pose;
    this.jumped = false;
    const you = this.clamp(person.progressM);
    const first = this.stretchOf(person);
    const goal = Math.min(t.cum[t.last], you + LEAD_M);
    const hurry = goal - this.s > HURRY_GAP_M;
    // A zero, negative or NaN budget never moves it (the loop needs budget > 0); Infinity is ignored too.
    let budget = Number.isFinite(dtS) ? dtS * (hurry ? HURRY_MPS : WALK_MPS) : 0;
    const from = this.s;
    for (;;) {
      // Ride with you: you are past the ride it stands at.
      while (this.leg < first && t.cross[this.leg]) {
        this.leg++;
        this.jumped = true;
        this.advance();
      }
      const stop = Math.min(goal, this.cap());
      if (this.s >= stop || budget <= 0) break;
      const step = Math.min(budget, stop - this.s);
      this.s += step;
      budget -= step;
      this.advance();
    }

    const gap = this.s - you;
    if (this.leg === t.last) {
      this._state = person.arrived && !this.trickDone ? "trick" : "atDestination";
      if (this._state === "trick") this.trickDone = true;
    } else if (this.s > from) this._state = hurry ? "hurry" : "walk";
    else if (t.cross[this.leg]) this._state = "waitAtRide";
    else if (gap > WAIT_GAP_M || (this._state === "waitForYou" && gap > LEAD_M)) this._state = "waitForYou";
    else this._state = "idle";
    return this.pose;
  }

  private clamp(m: number): number {
    return Math.min(this.t!.cum[this.t!.last], Math.max(0, m));
  }

  /** First node of the stretch you are on: the first one on your floor that reaches your progress. */
  private stretchOf(p: { progressM: number; floor: number }): number {
    const t = this.t!;
    const you = this.clamp(p.progressM);
    for (let k = 0; k < t.starts.length; k++) {
      const end = k + 1 < t.starts.length ? t.starts[k + 1] - 1 : t.last;
      if (t.nodes[t.starts[k]].floor === p.floor && t.cum[end] >= you) return t.starts[k];
    }
    return 0;
  }

  /** How far it may walk on its own: the start of the next ride, else the end. */
  private cap(): number {
    const t = this.t!;
    const ride = t.cross.indexOf(true, this.leg);
    return t.cum[ride < 0 ? t.last : ride];
  }

  /** Step past finished walk legs; stops at a ride's start or the last node. */
  private advance(): void {
    const t = this.t!;
    while (this.leg < t.last && !t.cross[this.leg] && this.s >= t.cum[this.leg + 1]) this.leg++;
  }

  private dir(i: number): PlanPoint {
    const t = this.t!;
    const a = t.nodes[i];
    const b = t.nodes[i + 1];
    return { x: (b.x - a.x) / t.geo[i], y: (b.y - a.y) / t.geo[i] };
  }

  /** Its leg's direction; at a node or ride, the last walked leg's, else the next one's (a route that starts with a ride). */
  private heading(): PlanPoint {
    const t = this.t!;
    // Rides have geo 0, so this also skips them.
    for (let i = this.leg; i >= 0; i--) if (t.geo[i] > 0) return this.dir(i);
    for (let i = this.leg; i < t.last; i++) if (t.geo[i] > 0) return this.dir(i);
    return { x: 0, y: 1 };
  }
}
