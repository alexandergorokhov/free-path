// Owns: the clips-complete gate (every key any phrase builder or the scheduler can say has a clip; no dead, duplicate or badly named clips).  Talks to: VoiceClips, CuePhrases, CueScheduler, ObstacleDecider.  Must not: touch Lens.
import { describe, expect, it } from "vitest";
import {
  CLIPS,
  CLIP_TEXT,
  COMPANION_LINES,
  SYSTEM_LINES,
  VOICE_DIR,
  clipFile,
  hasClip,
  DISTANCE_CLIPS_M,
  FLOOR_CLIPS,
} from "../Assets/Scripts/core/VoiceClips";
import {
  Cue,
  aheadCue,
  arrivedCue,
  clockCue,
  distanceKeys,
  eventCue,
  lineCue,
  rideCue,
  turnCue,
  GUIDE_EVENTS,
  RIDE_KINDS,
} from "../Assets/Scripts/core/CuePhrases";
import { CueScheduler } from "../Assets/Scripts/core/CueScheduler";
import { HEADS_UP_LABEL } from "../Assets/Scripts/core/ObstacleDecider";
import { Ahead } from "../Assets/Scripts/core/RouteCursor";
import { MapNode } from "../Assets/Scripts/core/MapTypes";

const node = (id: string): MapNode => ({ id, floor: 1, x: 0, y: 0, kind: "junction" });
const SIDES = ["left", "right"] as const;
const OPT_SIDES = [undefined, "left", "right"] as const;

/** Distances 0..120 m in 0.1 m steps, plus negatives and exact boundaries. */
function distances(): number[] {
  const out = [-1, -0.01];
  for (let i = 0; i <= 1200; i++) out.push(i * 0.1);
  for (const b of [0.5, 1.5, 2.5, 3, 3.0001, 9.5, 10, 10.0001, 12.5, 17.5, 22.5, 27.5, 30, 30.0001, 35, 45, 95, 100, 100.0001, 1000]) out.push(b);
  return out;
}
const FLOORS = [-3, -2, -1, 0, 1, 2, 3, 4, 5, 6, 7, 10, 1.5];

/** Every cue every builder can produce over the sweep (built once). */
let swept: Cue[] | null = null;
function everyCue(): Cue[] {
  swept ??= sweep();
  return swept;
}
function sweep(): Cue[] {
  const cues: Cue[] = [];
  for (const d of distances()) {
    for (const side of SIDES) cues.push(turnCue(side, d));
    for (const ride of RIDE_KINDS) for (const s of OPT_SIDES) cues.push(rideCue(ride, 2, d, s));
    for (const s of OPT_SIDES) cues.push(aheadCue({ kind: "arrive", at: node("p"), distanceM: d }, { doorSide: s }));
    cues.push({ kind: "line", keys: distanceKeys(d), caption: "" });
  }
  for (const ride of RIDE_KINDS) for (const f of FLOORS) for (const s of OPT_SIDES) for (const d of [0, 3, 3.5, 10, 50, 200]) cues.push(rideCue(ride, f, d, s));
  for (const s of OPT_SIDES) cues.push(arrivedCue(s));
  for (let a = -720; a <= 720; a += 0.25) cues.push(clockCue(a));
  for (const e of GUIDE_EVENTS) cues.push(eventCue(e));
  for (const k of [...COMPANION_LINES, ...SYSTEM_LINES]) cues.push(lineCue(k));
  return cues;
}

/** Drive the scheduler down a route with turns, rides, drift, events and repeats; collect what it says. */
function schedulerCues(): Cue[] {
  const out: Cue[] = [];
  const s = new CueScheduler();
  let t = 0;
  const targets: Array<(d: number) => Ahead> = [
    (d) => ({ kind: "turn", side: "left", at: node("t1"), distanceM: d }),
    (d) => ({ kind: "ride", ride: "lift", at: node("l1"), toFloor: 2, distanceM: d }),
    (d) => ({ kind: "turn", side: "right", at: node("t2"), distanceM: d }),
    (d) => ({ kind: "ride", ride: "escalator", at: node("e1"), toFloor: 3, distanceM: d }),
    (d) => ({ kind: "arrive", at: node("p1"), distanceM: d }),
  ];
  for (const make of targets) {
    for (let d = 130; d >= 0; d -= 0.5) {
      t += 0.5;
      const drift = Math.round(t) % 17 < 4 ? (t * 37) % 360 - 180 : 0;
      const events = Math.round(t * 2) % 97 === 0 ? [...GUIDE_EVENTS] : [];
      const cue = s.tick({ nowS: t, ahead: make(d), status: "onRoute", pathAngleDeg: drift, playing: false, events, repeat: Math.round(t * 2) % 41 === 0, rideSide: "left", doorSide: "right" });
      if (cue) out.push(cue);
    }
  }
  t += 1;
  const end = s.tick({ nowS: t, ahead: { kind: "arrive", at: node("p1"), distanceM: 0 }, status: "arrived", pathAngleDeg: 0, playing: false, doorSide: "left" });
  if (end) out.push(end);
  return out;
}

describe("clips-complete", () => {
  it("every key a phrase builder can output has a clip", () => {
    const missing = new Set<string>();
    for (const cue of everyCue()) for (const k of cue.keys) if (!hasClip(k)) missing.add(k);
    expect([...missing]).toEqual([]);
  });

  it("every key the scheduler says has a clip (and it says something)", () => {
    const cues = schedulerCues();
    expect(cues.length).toBeGreaterThan(20);
    const missing = cues.flatMap((c) => c.keys).filter((k) => !hasClip(k));
    expect(missing).toEqual([]);
    expect(cues.every((c) => c.keys.length > 0 && c.caption.length > 0)).toBe(true);
  });

  it("no dead clips: every clip is said by some builder or is a fixed line", () => {
    const used = new Set<string>();
    for (const cue of everyCue()) for (const k of cue.keys) used.add(k);
    const dead = CLIPS.map((c) => c.key).filter((k) => !used.has(k));
    expect(dead).toEqual([]);
  });

  it("no duplicate keys, files or texts", () => {
    const keys = CLIPS.map((c) => c.key);
    const files = CLIPS.map((c) => c.file.toLowerCase());
    const texts = CLIPS.map((c) => c.text.toLowerCase());
    expect(new Set(keys).size).toBe(keys.length);
    expect(new Set(files).size).toBe(files.length);
    expect(new Set(texts).size).toBe(texts.length);
  });

  it("keys are safe file names and each file is Assets/Audio/voice/<key>.wav", () => {
    expect(VOICE_DIR).toBe("Assets/Audio/voice");
    for (const c of CLIPS) {
      expect(c.key).toMatch(/^[a-z][a-z0-9_]*$/);
      expect(c.file).toBe(`Assets/Audio/voice/${c.key}.wav`);
      expect(clipFile(c.key)).toBe(c.file);
      expect(c.text.trim().length).toBeGreaterThan(0);
      expect(c.text).toBe(c.text.trim());
      expect(CLIP_TEXT[c.key]).toBe(c.text);
      expect(hasClip(c.key)).toBe(true);
    }
    expect(CLIPS.length).toBe(Object.keys(CLIP_TEXT).length);
  });

  it("hasClip is false for unknown keys and object built-ins", () => {
    expect(hasClip("n11")).toBe(false);
    expect(hasClip("")).toBe(false);
    expect(hasClip("toString")).toBe(false);
    expect(hasClip("constructor")).toBe(false);
    expect(hasClip("__proto__")).toBe(false);
  });

  it("number clips: 1..10, 15, 20, 25, 30, 40 .. 100 (spoken as words)", () => {
    expect(DISTANCE_CLIPS_M).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 15, 20, 25, 30, 40, 50, 60, 70, 80, 90, 100]);
    for (const n of DISTANCE_CLIPS_M) {
      expect(hasClip(`n${n}`)).toBe(true);
      expect(CLIP_TEXT[`n${n}` as keyof typeof CLIP_TEXT]).toMatch(/^[a-z ]+$/);
    }
    expect(CLIP_TEXT.n1).toBe("one");
    expect(CLIP_TEXT.n15).toBe("fifteen");
    expect(CLIP_TEXT.n100).toBe("one hundred");
  });

  it("floor clips 0..5, clock clips 1..12", () => {
    expect(FLOOR_CLIPS).toEqual([0, 1, 2, 3, 4, 5]);
    for (const f of FLOOR_CLIPS) expect(hasClip(`to_floor_${f}`)).toBe(true);
    for (let h = 1; h <= 12; h++) expect(hasClip(`oclock_${h}`)).toBe(true);
    expect(CLIP_TEXT.oclock_12).toBe("twelve o'clock");
  });

  it("companion lines are pip_* clips; system lines include the heads-up label word for word", () => {
    expect(COMPANION_LINES.length).toBeGreaterThanOrEqual(8);
    for (const k of COMPANION_LINES) expect(k.startsWith("pip_")).toBe(true);
    for (const k of SYSTEM_LINES) expect(k.startsWith("pip_")).toBe(false);
    expect(CLIP_TEXT.heads_up_only).toBe(HEADS_UP_LABEL);
    expect(HEADS_UP_LABEL).toBe("Heads-up only. Keep your cane or guide dog.");
    expect(SYSTEM_LINES).toContain("heads_up_only");
    expect(SYSTEM_LINES).toContain("voice_guide_on");
    expect(SYSTEM_LINES).toContain("voice_guide_off");
  });

  it("the set stays small", () => {
    expect(CLIPS.length).toBeLessThanOrEqual(110);
  });
});
