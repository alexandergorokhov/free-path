// Owns: obstacle heads-up decisions (5-ray hit distances -> near / clear, one warn per approach, 3 s cooldown), the HitSource port and a simulated source.  Talks to: a HitSource (World Query on Specs, simulated in preview / tests).  Must not: ray cast, play sound, read a clock (nowS is passed in), or touch Lens.

/** Shown wherever the heads-up is on, and said when it is turned on. */
export const HEADS_UP_LABEL = "Heads-up only. Keep your cane or guide dog.";
/** A hit closer than this (metres) is near. */
export const OBSTACLE_NEAR_M = 1.2;
/** Near on this many checks in a row before a warn (one noisy hit is ignored). */
export const OBSTACLE_CHECKS = 2;
/** At least this long between warns. */
export const OBSTACLE_COOLDOWN_S = 3;
/** How often to sample the HitSource. */
export const OBSTACLE_CHECK_EVERY_S = 0.1;
/** The fan: ray yaw from your head's forward, degrees (+ left), in sample order. */
export const FAN_YAW_DEG: readonly number[] = [-20, -10, 0, 10, 20];

/** Hit distance in metres per fan ray; null = the ray hit nothing. */
export type Hits = ReadonlyArray<number | null>;
/** Port: World Query hit-test fan on Specs, SimulatedHitSource in preview and tests. */
export interface HitSource {
  sample(): Hits;
}
export interface ObstacleReading {
  /** "near" once near on OBSTACLE_CHECKS checks in a row. */
  state: "clear" | "near";
  /** True on the one check that should play the tone + "Something ahead". */
  warn: boolean;
  nearestM: number | null;
}

/** The closest real hit (ignores negative, NaN and infinite values). */
export function nearestHitM(hits: Hits): number | null {
  let best: number | null = null;
  for (const h of hits) {
    if (h === null || !Number.isFinite(h) || h < 0) continue;
    if (best === null || h < best) best = h;
  }
  return best;
}

/** Hidden "simulated obstacle" demo control and LEAF: one hit on the middle ray, or none. */
export class SimulatedHitSource implements HitSource {
  constructor(private distanceM: number | null = null) {}
  set(distanceM: number | null): void {
    this.distanceM = distanceM;
  }
  sample(): Hits {
    return FAN_YAW_DEG.map((yaw) => (yaw === 0 ? this.distanceM : null));
  }
}

/** Float slack so 0.3 - 0.2 counts as a full 0.1 s. */
const DUE_SLACK_S = 1e-6;

export class ObstacleDecider {
  private streak = 0;
  private warnedThisApproach = false;
  private lastWarnS: number | null = null;
  private lastCheckS: number | null = null;
  private _state: "clear" | "near" = "clear";

  get state(): "clear" | "near" {
    return this._state;
  }

  /** Sample `source` if a check is due (every 0.1 s); null when not due. */
  tick(source: HitSource, nowS: number): ObstacleReading | null {
    if (this.lastCheckS !== null && nowS - this.lastCheckS < OBSTACLE_CHECK_EVERY_S - DUE_SLACK_S) return null;
    this.lastCheckS = nowS;
    return this.check(source.sample(), nowS);
  }

  /** One check of the fan's hits at time nowS. */
  check(hits: Hits, nowS: number): ObstacleReading {
    const nearestM = nearestHitM(hits);
    if (nearestM === null || nearestM >= OBSTACLE_NEAR_M) {
      this.streak = 0;
      this.warnedThisApproach = false;
      this._state = "clear";
      return { state: "clear", warn: false, nearestM };
    }
    this.streak++;
    if (this.streak < OBSTACLE_CHECKS) return { state: "clear", warn: false, nearestM };
    this._state = "near";
    const cooled = this.lastWarnS === null || nowS - this.lastWarnS >= OBSTACLE_COOLDOWN_S;
    const warn = !this.warnedThisApproach && cooled;
    if (warn) {
      this.warnedThisApproach = true;
      this.lastWarnS = nowS;
    }
    return { state: "near", warn, nearestM };
  }
}
