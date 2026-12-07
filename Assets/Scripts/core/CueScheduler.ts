// Owns: the voice-only guide's timing (which one cue to say this frame: turn / ride stages (a ride at most twice: first in range, then near, kept across re-routes), arrival, clock-face drift correction, events, repeat, repeat guard).  Talks to: CuePhrases, RouteCursor (types).  Must not: play audio, read a clock (nowS is passed in), re-route, use AI, or touch Lens.
import { OBSTACLE_COOLDOWN_S } from "./ObstacleDecider";
import { Cue, CueKind, GuideEvent, NOW_M, Side, aheadCue, arrivedCue, clockCue, eventCue } from "./CuePhrases";
import { Ahead, CursorStatus } from "./RouteCursor";

/** Lines tied to a point on the route; "repeat" rebuilds them with the current distance. */
const STAGE_KINDS: readonly CueKind[] = ["turn", "turnNow", "ride", "rideNow", "destination"];

/** A turn / the place is announced again when this close ("In 10 metres, ..."). A ride is not: only first and near. */
export const APPROACH_M = 10;
/** Off the path by more than this ... */
export const DRIFT_DEG = 30;
/** ... for this long gets "Your path is at N o'clock." */
export const DRIFT_S = 2;
/** The same line is not said again within this long (unless you ask "repeat"). */
export const REPEAT_GUARD_S = 5;
/** "Something ahead" is dropped if it could not be said within this long. */
export const OBSTACLE_STALE_S = 1.5;
/** Other events are dropped if they could not be said within this long. */
export const EVENT_STALE_S = 5;

/** What the Lens passes every frame. */
export interface GuideFrame {
  nowS: number;
  /** RouteCursor.next(), or null with no route. */
  ahead: Ahead | null;
  /** RouteCursor.status; missing counts as on route. */
  status?: CursorStatus | null;
  /** Signed angle (+ left, ViewMath.signedAngleDeg) from your heading to the path ahead; null if unknown. */
  pathAngleDeg?: number | null;
  /** A clip is playing right now (one line at a time). */
  playing: boolean;
  /** The user said "repeat" this frame. */
  repeat?: boolean;
  /** Things that happened this frame. Pass "rerouted" when you swap in a new route. */
  events?: GuideEvent[];
  /** Which side the next ride is on (said when you reach it). */
  rideSide?: Side;
  /** Which side the destination's door is on (said on arrival). */
  doorSide?: Side;
}

type Stage = 0 | 1 | 2 | 3; // nothing said, far, approach, now
const STAGE_FAR: Stage = 1;
const STAGE_APPROACH: Stage = 2;
const STAGE_NOW: Stage = 3;

export class CueScheduler {
  private _last: Cue | null = null;
  private readonly saidAt = new Map<string, number>();
  private queue: Array<{ event: GuideEvent; atS: number }> = [];
  /** When "Something ahead" was first asked for (it jumps the queue). */
  private obstacleAtS: number | null = null;
  private repeatAsked = false;
  /** What was last said when "repeat" was asked (so an event in between is not what gets repeated). */
  private repeatCue: Cue | null = null;
  private target: string | null = null;
  private stage: Stage = 0;
  /** How far each ride (lift, escalator, ...) has been announced; kept across re-routes so the same lift is not said again. */
  private readonly rides = new Map<string, Stage>();
  private arrivedSaid = false;
  private driftSince: number | null = null;
  private clockArmed = true;

  /** The line most recently said (what "repeat" says). */
  get last(): Cue | null {
    return this._last;
  }

  /** New route: start the turn / ride stages, arrival and drift over. A re-route (`keepRides`) keeps what each ride has had said. */
  reset(keepRides = false): void {
    if (!keepRides) this.rides.clear();
    this.target = null;
    this.stage = 0;
    this.arrivedSaid = false;
    this.driftSince = null;
    this.clockArmed = true;
  }

  /** Call every frame; returns the cue to play now (keys + caption), or null. */
  tick(f: GuideFrame): Cue | null {
    const now = f.nowS;
    for (const event of f.events ?? []) {
      if (event === "obstacle") {
        this.obstacleAtS ??= now;
        continue;
      }
      if (event === "rerouted") this.reset(true);
      if (!this.queue.some((q) => q.event === event)) this.queue.push({ event, atS: now });
    }
    if (f.repeat === true) {
      this.repeatAsked = true;
      this.repeatCue = this._last;
    }
    const status = f.status;
    this.trackDrift(f.pathAngleDeg, now);
    if (f.playing) return null;

    // 1. Events: obstacle first, then the rest in order. Stale ones are dropped.
    if (this.obstacleAtS !== null) {
      const fresh = now - this.obstacleAtS <= OBSTACLE_STALE_S;
      this.obstacleAtS = null;
      // Its own guard: the decider already waits 3 s between warnings.
      const cue = fresh ? this.say(eventCue("obstacle"), now, false, "obstacle", OBSTACLE_COOLDOWN_S) : null;
      if (cue) return cue;
    }
    this.queue = this.queue.filter((q) => now - q.atS <= EVENT_STALE_S);
    while (this.queue.length > 0) {
      const cue = this.say(eventCue(this.queue.shift()!.event), now);
      if (cue) return cue;
    }

    // 2. Repeat (skips the guard).
    if (this.repeatAsked) {
      this.repeatAsked = false;
      // After a turn / ride / destination line, say the next step as it is now (fresh distance).
      const stale = this.repeatCue !== null && STAGE_KINDS.indexOf(this.repeatCue.kind) >= 0;
      const now_ = f.ahead ? aheadCue(f.ahead, { side: f.rideSide, doorSide: f.doorSide }) : null;
      const again = stale && now_ ? now_ : this.repeatCue ?? now_;
      if (stale && now_) this.stageCue(f.ahead!, f.rideSide);
      if (again) return this.say(again, now, true);
    }

    // 3. Arrival, once per route.
    if (status === "arrived") {
      if (this.arrivedSaid) return null;
      this.arrivedSaid = true;
      return this.say(arrivedCue(f.doorSide), now);
    }
    if (status === "offRoute") return null;

    // 4. Turn / ride / destination stages.
    if (f.ahead) {
      const cue = this.stageCue(f.ahead, f.rideSide);
      if (cue) {
        // Guard per target: the same words for the next turn are a new line, not a repeat.
        const said = this.say(cue, now, false, `${this.target}|${cue.caption}`);
        if (said) return said;
      }
    }

    // 5. Clock-face correction.
    if (this.clockArmed && this.driftSince !== null && now - this.driftSince >= DRIFT_S) {
      this.clockArmed = false;
      return this.say(clockCue(f.pathAngleDeg as number), now);
    }
    return null;
  }

  private trackDrift(angle: number | null | undefined, now: number): void {
    if (typeof angle !== "number" || !Number.isFinite(angle)) {
      this.driftSince = null;
    } else if (Math.abs(angle) > DRIFT_DEG) {
      if (this.driftSince === null) this.driftSince = now;
    } else {
      this.driftSince = null;
      this.clockArmed = true;
    }
  }

  /** The next unsaid stage for this target, or null. Marks it (and earlier stages) as used. */
  private stageCue(ahead: Ahead, rideSide: Side | undefined): Cue | null {
    const ride = ahead.kind === "ride";
    const id = ride ? `ride:${ahead.at.id}:${ahead.toFloor}` : `${ahead.kind}:${ahead.at.id}`;
    if (id !== this.target) {
      this.target = id;
      this.stage = this.rides.get(id) ?? 0;
    }
    const d = ahead.distanceM;
    // A ride has two lines only: when it comes in range, and when you reach it (distance alone never repeats it).
    const due: Stage = d <= NOW_M ? STAGE_NOW : d <= APPROACH_M && !ride ? STAGE_APPROACH : STAGE_FAR;
    if (due <= this.stage) return null;
    this.stage = due;
    if (ride) this.rides.set(id, due);
    // The place itself is announced by arrival (cursor status), not by distance.
    if (ahead.kind === "arrive" && due === STAGE_NOW) return null;
    return aheadCue(ahead, { side: rideSide });
  }

  /** Say `cue` unless the same line was said within the guard. */
  private say(cue: Cue, now: number, force = false, key = cue.caption, guardS = REPEAT_GUARD_S): Cue | null {
    const at = this.saidAt.get(key);
    if (!force && at !== undefined && now - at < guardS) return null;
    this.saidAt.set(key, now);
    this._last = cue;
    return cue;
  }
}
