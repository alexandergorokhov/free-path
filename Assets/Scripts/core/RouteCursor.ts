// Owns: where you are along one route (progress, floor, next 3 m, next turn / ride, off route > 4 m for 3 s, arrival within 3 m, ride jump, distance pill).  Talks to: RouteModel, MapTypes.  Must not: re-route, read a clock (time is passed in), use AI, or touch Lens.
import { EdgeKind, MapNode } from "./MapTypes";
import { Route } from "./RouteModel";

/** Off route when more than this far from the line … */
export const OFF_ROUTE_M = 4;
/** … for at least this long (tracking drifts a few metres). */
export const OFF_ROUTE_S = 3;
/** Arrived when this close to the place, on its floor. */
export const ARRIVE_M = 3;
/** Bright chevrons cover this much of the line ahead. */
export const LEAD_M = 3;
/** Bends sharper than this are announced as turns. */
export const TURN_DEG = 30;
/** Walking speed for the minutes in the pill. */
export const WALK_MPS = 1.2;

export type OkRoute = Extract<Route, { ok: true }>;
export interface PlanPoint {
  x: number;
  y: number;
}
export type CursorStatus = "onRoute" | "offRoute" | "arrived";
export type Ahead =
  | { kind: "turn"; side: "left" | "right"; at: MapNode; distanceM: number }
  | { kind: "ride"; ride: EdgeKind; at: MapNode; toFloor: number; distanceM: number }
  | { kind: "arrive"; at: MapNode; distanceM: number };
export interface Pill {
  metres: number;
  floors: number;
  minutes: number;
}

export class RouteCursor {
  private readonly nodes: MapNode[];
  private readonly cross: boolean[];
  private readonly geo: number[];
  private readonly cum: number[];
  /** Index of the leg you are on; nodes.length - 1 means at the last node. */
  private leg = 0;
  private _progress = 0;
  private pos: PlanPoint;
  private _offBy = 0;
  private offSince: number | null = null;
  private _status: CursorStatus = "onRoute";

  constructor(private readonly route: OkRoute) {
    this.nodes = route.nodes;
    this.cross = route.legs.map((_, i) => this.nodes[i].floor !== this.nodes[i + 1].floor);
    this.geo = route.legs.map((_, i) =>
      this.cross[i] ? 0 : Math.hypot(this.nodes[i + 1].x - this.nodes[i].x, this.nodes[i + 1].y - this.nodes[i].y),
    );
    this.cum = [0];
    for (const g of this.geo) this.cum.push(this.cum[this.cum.length - 1] + g);
    this.pos = { x: this.nodes[0].x, y: this.nodes[0].y };
  }

  get floor(): number {
    return this.nodes[this.leg].floor;
  }
  get progressM(): number {
    return this._progress;
  }
  get offByM(): number {
    return this._offBy;
  }
  get status(): CursorStatus {
    return this._status;
  }
  get destination(): MapNode {
    return this.nodes[this.nodes.length - 1];
  }

  /** Feed your plan position (on the cursor's floor) and the time in seconds. */
  update(p: PlanPoint, nowS: number): CursorStatus {
    if (this._status === "arrived") return this._status;
    let best: { leg: number; t: number; d: number } | null = null;
    // Search the current leg and the next one with length (zero-length legs in between too).
    for (let i = this.leg; i < this.geo.length && !this.cross[i]; i++) {
      const hit = this.project(i, p);
      if (best === null || hit.d < best.d) best = { leg: i, ...hit };
      if (i > this.leg && this.geo[i] > 0) break;
    }
    if (best === null) {
      this._offBy = Math.hypot(p.x - this.pos.x, p.y - this.pos.y);
    } else {
      const a = this.nodes[best.leg];
      const b = this.nodes[best.leg + 1];
      this.leg = best.leg;
      this._progress = this.cum[best.leg] + best.t * this.geo[best.leg];
      this.pos = { x: a.x + (b.x - a.x) * best.t, y: a.y + (b.y - a.y) * best.t };
      this._offBy = best.d;
    }

    const goal = this.destination;
    if (this.floor === goal.floor && Math.hypot(p.x - goal.x, p.y - goal.y) <= ARRIVE_M) {
      this._status = "arrived";
    } else if (this._offBy > OFF_ROUTE_M) {
      if (this.offSince === null) this.offSince = nowS;
      this._status = nowS - this.offSince >= OFF_ROUTE_S ? "offRoute" : "onRoute";
    } else {
      this.offSince = null;
      this._status = "onRoute";
    }
    return this._status;
  }

  /** What comes next: a turn, a ride (lift, escalator, stairs, ramp) or the place. */
  next(): Ahead {
    if (this._status === "arrived") return { kind: "arrive", at: this.destination, distanceM: 0 };
    for (let i = this.firstVertexAhead(); ; i++) {
      const distanceM = this.cum[i] - this._progress;
      if (i === this.geo.length) return { kind: "arrive", at: this.nodes[i], distanceM };
      const kind = this.route.legs[i].kind;
      if (kind !== "walk") return { kind: "ride", ride: kind, at: this.nodes[i], toFloor: this.nodes[i + 1].floor, distanceM };
      if (i > 0 && !this.cross[i - 1]) {
        const angle = turnDeg(this.nodes[i - 1], this.nodes[i], this.nodes[i + 1]);
        if (Math.abs(angle) > TURN_DEG) return { kind: "turn", side: angle > 0 ? "left" : "right", at: this.nodes[i], distanceM };
      }
    }
  }

  /** You rode the next lift / escalator / stairs / ramp (preview can't): jump to its far end. */
  ride(): boolean {
    for (let i = this.firstVertexAhead(); i < this.geo.length; i++) {
      if (this.route.legs[i].kind === "walk") continue;
      const end = this.nodes[i + 1];
      this.leg = i + 1;
      this._progress = this.cum[i + 1];
      this.pos = { x: end.x, y: end.y };
      this._offBy = 0;
      this.offSince = null;
      this._status = "onRoute";
      return true;
    }
    return false;
  }

  /** The line from where you are, `m` metres ahead on your floor (chevrons). Starts on the line. */
  sliceAhead(m: number = LEAD_M): PlanPoint[] {
    const out: PlanPoint[] = [this.pos];
    let at = this.pos;
    let left = m;
    for (let i = this.leg; i < this.geo.length && !this.cross[i]; i++) {
      const b = this.nodes[i + 1];
      const len = Math.hypot(b.x - at.x, b.y - at.y);
      if (len >= left) {
        out.push({ x: at.x + ((b.x - at.x) * left) / len, y: at.y + ((b.y - at.y) * left) / len });
        return out;
      }
      if (len > 0) out.push({ x: b.x, y: b.y });
      left -= len;
      at = b;
    }
    return out;
  }

  /** The whole route on your current floor (the thread). */
  floorLine(): PlanPoint[] {
    let s = this.leg;
    while (s > 0 && !this.cross[s - 1]) s--;
    let e = this.leg;
    while (e < this.geo.length && !this.cross[e]) e++;
    return this.nodes.slice(s, e + 1).map((n) => ({ x: n.x, y: n.y }));
  }

  /** Metres left on foot, floor changes left, and minutes (lift cost included). */
  pill(opts: { speedMps?: number } = {}): Pill {
    if (this._status === "arrived") return { metres: 0, floors: 0, minutes: 0 };
    const speed = opts.speedMps ?? WALK_MPS;
    const walk = this.cum[this.geo.length] - this._progress;
    let floors = 0;
    let rideCost = 0;
    for (let i = this.leg; i < this.geo.length; i++) {
      if (!this.cross[i]) continue;
      floors++;
      rideCost += this.route.legs[i].lengthM;
    }
    const cost = walk + rideCost;
    return { metres: Math.round(walk), floors, minutes: cost <= 0 ? 0 : Math.max(1, Math.ceil(cost / speed / 60)) };
  }

  /** The first route vertex not yet passed (the current leg's start counts while you stand on it). */
  private firstVertexAhead(): number {
    return this._progress <= this.cum[this.leg] ? this.leg : this.leg + 1;
  }

  private project(i: number, p: PlanPoint): { t: number; d: number } {
    const a = this.nodes[i];
    const b = this.nodes[i + 1];
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const len2 = dx * dx + dy * dy;
    const t = len2 === 0 ? 0 : Math.min(1, Math.max(0, ((p.x - a.x) * dx + (p.y - a.y) * dy) / len2));
    return { t, d: Math.hypot(p.x - (a.x + dx * t), p.y - (a.y + dy * t)) };
  }
}

/** Signed bend at b going a → b → c, in degrees; + is left (plan x right, y forward). */
function turnDeg(a: PlanPoint, b: PlanPoint, c: PlanPoint): number {
  const ux = b.x - a.x;
  const uy = b.y - a.y;
  const vx = c.x - b.x;
  const vy = c.y - b.y;
  return (Math.atan2(ux * vy - uy * vx, ux * vx + uy * vy) * 180) / Math.PI;
}
