// Owns: building one spoken cue (clip key sequence + caption) for a turn, ride, arrival, clock-face correction, event, fixed line or route start (with why it changed); the panel's next-step line; distance rounding.  Talks to: VoiceClips, ClockFace, RouteCursor (Ahead type), MapTypes.  Must not: decide when to speak, play audio or touch Lens.
import { clockHour } from "./ClockFace";
import { EdgeKind } from "./MapTypes";
import { Ahead } from "./RouteCursor";
import { ClipKey, FLOOR_CLIPS, CLIP_TEXT } from "./VoiceClips";

/** At or closer than this, a turn is "now" and a ride or the place is right here. */
export const NOW_M = 3;

export type Side = "left" | "right";
export type RideKind = Exclude<EdgeKind, "walk">;
export const RIDE_KINDS: readonly RideKind[] = ["lift", "escalator", "stairs", "ramp"];
/** Things that happen to the trip (not from the cursor's next step). */
export type GuideEvent = "rerouted" | "liftOutOfService" | "noRoute" | "obstacle";
export const GUIDE_EVENTS: readonly GuideEvent[] = ["rerouted", "liftOutOfService", "noRoute", "obstacle"];

export type CueKind = "turn" | "turnNow" | "ride" | "rideNow" | "destination" | "arrived" | "clock" | GuideEvent | "line";
export interface Cue {
  kind: CueKind;
  /** Clips to play back to back (each is VoiceClips.clipFile(key)). */
  keys: ClipKey[];
  caption: string;
}

const RIDE_KEY: Record<RideKind, ClipKey> = {
  lift: "lift_ahead",
  escalator: "escalator_ahead",
  stairs: "stairs_ahead",
  ramp: "ramp_ahead",
};
const RIDE_WORD: Record<RideKind, string> = { lift: "Lift", escalator: "Escalator", stairs: "Stairs", ramp: "Ramp" };

/** Spoken distance: whole metres to 10, fives to 30, tens to 100; null past 100 ("more than 100"). */
export function roundDistanceM(distanceM: number): number | null {
  const d = Math.max(0, distanceM);
  if (d <= 10) return Math.max(1, Math.round(d));
  if (d <= 30) return Math.round(d / 5) * 5;
  if (d <= 100) return Math.round(d / 10) * 10;
  return null;
}

export function distanceKeys(distanceM: number): ClipKey[] {
  const n = roundDistanceM(distanceM);
  if (n === null) return ["more_than", "n100", "metres"];
  return [`n${n}` as ClipKey, n === 1 ? "metre" : "metres"];
}

export function distanceText(distanceM: number): string {
  const n = roundDistanceM(distanceM);
  if (n === null) return "more than 100 metres";
  return n === 1 ? "1 metre" : `${n} metres`;
}

/** "In 10 metres, turn left." or, at 3 m or closer, "Turn left now." */
export function turnCue(side: Side, distanceM: number): Cue {
  const turnKey: ClipKey = side === "left" ? "turn_left" : "turn_right";
  if (distanceM <= NOW_M) return { kind: "turnNow", keys: [turnKey, "now"], caption: `Turn ${side} now.` };
  return { kind: "turn", keys: ["in", ...distanceKeys(distanceM), turnKey], caption: `In ${distanceText(distanceM)}, turn ${side}.` };
}

/** "Lift ahead in 10 metres, to floor 2." or, near, "Lift ahead, on your right, to floor 2." */
export function rideCue(ride: RideKind, toFloor: number, distanceM: number, side?: Side): Cue {
  const floorKey = `to_floor_${toFloor}`;
  const hasFloor = (FLOOR_CLIPS as readonly number[]).includes(toFloor);
  const floorKeys: ClipKey[] = hasFloor ? [floorKey as ClipKey] : [];
  const floorText = hasFloor ? `, to floor ${toFloor}` : "";
  if (distanceM <= NOW_M) {
    const sideKeys: ClipKey[] = side === undefined ? [] : [side === "left" ? "on_your_left" : "on_your_right"];
    const sideText = side === undefined ? "" : `, on your ${side}`;
    return { kind: "rideNow", keys: [RIDE_KEY[ride], ...sideKeys, ...floorKeys], caption: `${RIDE_WORD[ride]} ahead${sideText}${floorText}.` };
  }
  return {
    kind: "ride",
    keys: [RIDE_KEY[ride], "in", ...distanceKeys(distanceM), ...floorKeys],
    caption: `${RIDE_WORD[ride]} ahead in ${distanceText(distanceM)}${floorText}.`,
  };
}

/** "Arrived." or "Arrived, door on your left." */
export function arrivedCue(doorSide?: Side): Cue {
  if (doorSide === undefined) return { kind: "arrived", keys: ["arrived"], caption: "Arrived." };
  return {
    kind: "arrived",
    keys: ["arrived", doorSide === "left" ? "door_on_your_left" : "door_on_your_right"],
    caption: `Arrived, door on your ${doorSide}.`,
  };
}

/** The cue for the cursor's next step. `side` = which side the ride is on, `doorSide` = the place's door. */
export function aheadCue(ahead: Ahead, opts: { side?: Side; doorSide?: Side } = {}): Cue {
  if (ahead.kind === "turn") return turnCue(ahead.side, ahead.distanceM);
  if (ahead.kind === "ride") return rideCue(ahead.ride as RideKind, ahead.toFloor, ahead.distanceM, opts.side);
  if (ahead.distanceM <= NOW_M) return arrivedCue(opts.doorSide);
  return { kind: "destination", keys: ["destination", "in", ...distanceKeys(ahead.distanceM)], caption: `Destination in ${distanceText(ahead.distanceM)}.` };
}

/** "Your path is at 4 o'clock." for the signed angle (+ left) from your heading to the path. */
export function clockCue(pathAngleDeg: number): Cue {
  const h = clockHour(pathAngleDeg);
  return { kind: "clock", keys: ["your_path_is_at", `oclock_${h}` as ClipKey], caption: `Your path is at ${h} o'clock.` };
}

const EVENT_KEYS: Record<GuideEvent, ClipKey[]> = {
  rerouted: ["rerouting"],
  liftOutOfService: ["lift_out_of_service"],
  noRoute: ["no_route", "ask_staff"],
  obstacle: ["something_ahead"],
};

export function eventCue(event: GuideEvent): Cue {
  const keys = EVENT_KEYS[event];
  return { kind: event, keys: [...keys], caption: keys.map((k) => CLIP_TEXT[k]).join(" ") };
}

/** A whole fixed line (companion or system); the caption is its text. */
export function lineCue(key: ClipKey): Cue {
  return { kind: "line", keys: [key], caption: CLIP_TEXT[key] };
}

/** The status prefix for a new destination picked mid-trip or after arriving: a fresh start, not a re-route. */
export const NEW_DESTINATION = "Now to ";

/** Why a route changed, said before the new way. Only the lift has a clip for it; the rest are named in the caption. */
const CLOSED_KEYS: Partial<Record<RideKind, ClipKey[]>> = { lift: ["lift_out_of_service"] };
const CLOSED_TEXT: Record<RideKind, string> = {
  lift: CLIP_TEXT.lift_out_of_service,
  escalator: "The escalator is closed.",
  stairs: "The stairs are closed.",
  ramp: "The ramp is closed.",
};

/**
 * How a new route starts: a first route or a new destination says "Let's go"; any other reason, or a closed
 * lift / escalator / stairs / ramp (`closed`), is a re-route: "Hmm, let's try another way.", after the reason when a ride closed.
 */
export function routeStart(reason: string, closed?: RideKind): { line: ClipKey; rerouted: boolean; cue: Cue } {
  const rerouted = closed !== undefined || (reason !== "" && reason !== NEW_DESTINATION);
  const line: ClipKey = rerouted ? "pip_new_way" : "pip_lets_go";
  if (closed === undefined) return { line, rerouted, cue: lineCue(line) };
  return { line, rerouted, cue: { kind: "line", keys: [...(CLOSED_KEYS[closed] ?? []), line], caption: `${CLOSED_TEXT[closed]} ${CLIP_TEXT[line]}` } };
}

/**
 * The panel's next-step line. A ride gives no distance (the line would change with every metre and read as the
 * same cue again and again): it changes once, when you reach it. Turns and the place keep whole metres.
 */
export function nextStepText(next: Ahead): string {
  const m = Math.max(0, Math.round(next.distanceM));
  if (next.kind === "turn") return m === 0 ? `Turn ${next.side} now` : `In ${m} m, turn ${next.side}`;
  if (next.kind === "ride") {
    const here = next.distanceM <= NOW_M ? ", right here" : "";
    const floor = next.toFloor !== next.at.floor ? ` · to floor ${next.toFloor}` : "";
    return `${RIDE_WORD[next.ride as RideKind]} ahead${here}${floor}`;
  }
  const name = next.at.label ?? "Place";
  return m === 0 ? `${name} is here` : `${name} in ${m} m`;
}
