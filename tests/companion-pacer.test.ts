// Owns: tests for CompanionPacer (7 m lead on the line, walk / hurry speeds, waits when you lag and at rides, rides with you, destination trick once, re-route reset, pose and heading).  Talks to: CompanionPacer, RouteCursor, RouteModel, MapValidator, fixtures.  Must not: touch Lens.
import { describe, expect, it } from "vitest";
import { validateMap } from "../Assets/Scripts/core/MapValidator";
import { findRoute } from "../Assets/Scripts/core/RouteModel";
import { OkRoute, RouteCursor } from "../Assets/Scripts/core/RouteCursor";
import {
  CompanionPacer,
  CompanionPose,
  HURRY_GAP_M,
  HURRY_MPS,
  LEAD_M,
  PersonInput,
  START_LEAD_M,
  WAIT_GAP_M,
  WALK_MPS,
  personOf,
} from "../Assets/Scripts/core/CompanionPacer";
import { lShape } from "./fixtures/maps";

function route(raw: unknown, from: string, to: string): OkRoute {
  const v = validateMap(raw);
  if (!v.ok) throw new Error(v.errors.join("; "));
  const r = findRoute(v.map, from, to, "walk");
  if (!r.ok) throw new Error("no route");
  return r;
}
/** A one-floor chain n0 → n1 → … through the given points. */
function line(points: Array<[number, number]>) {
  return {
    venue: { id: "x", name: "X" },
    nodes: points.map(([x, y], i) => ({
      id: `n${i}`,
      floor: 1,
      x,
      y,
      kind: i === 0 ? "sign" : i === points.length - 1 ? "place" : "junction",
      label: i === points.length - 1 ? "End" : undefined,
    })),
    edges: points.slice(1).map((_, i) => ({ from: `n${i}`, to: `n${i + 1}`, kind: "walk" })),
  };
}
const straight = (lengthM: number) => route(line([[0, 0], [0, lengthM]]), "n0", `n1`);
const at = (progressM: number, floor = 1, arrived = false): PersonInput => ({ progressM, floor, arrived });
const DT = 1 / 30;

/** Walk the person from `from` to `to` at `mps`, one update per frame; returns every pose. */
function walk(p: CompanionPacer, from: number, to: number, mps = 1.2, floor = 1): CompanionPose[] {
  const out: CompanionPose[] = [];
  const dir = to >= from ? 1 : -1;
  for (let s = from; dir * (to - s) > 1e-9; ) {
    s = dir > 0 ? Math.min(to, s + mps * DT) : Math.max(to, s - mps * DT);
    out.push(p.update(DT, at(s, floor))!);
  }
  return out;
}
/** Stand still for `seconds`; returns the last pose. */
function wait(p: CompanionPacer, person: PersonInput, seconds: number): CompanionPose {
  let pose: CompanionPose | null = null;
  for (let t = 0; t < seconds; t += DT) pose = p.update(DT, person);
  return pose!;
}
/** Distance from a point to the closest segment of the route on that floor. */
function offLine(r: OkRoute, pose: CompanionPose): number {
  let best = Infinity;
  for (let i = 0; i + 1 < r.nodes.length; i++) {
    const a = r.nodes[i];
    const b = r.nodes[i + 1];
    if (a.floor !== pose.floor || b.floor !== pose.floor) continue;
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const len2 = dx * dx + dy * dy;
    const t = len2 === 0 ? 0 : Math.min(1, Math.max(0, ((pose.point.x - a.x) * dx + (pose.point.y - a.y) * dy) / len2));
    best = Math.min(best, Math.hypot(pose.point.x - (a.x + dx * t), pose.point.y - (a.y + dy * t)));
  }
  return best;
}

describe("constants (one place)", () => {
  it("lead 7 m, waits past 10 m, walks 1.4 m/s, hurries 2.5 m/s when over 2 m behind, starts 1.5 m ahead", () => {
    expect([LEAD_M, WAIT_GAP_M, WALK_MPS, HURRY_MPS, HURRY_GAP_M, START_LEAD_M]).toEqual([7, 10, 1.4, 2.5, 2, 1.5]);
  });
});

describe("no route", () => {
  it("has no pose and update does nothing", () => {
    const p = new CompanionPacer();
    expect(p.pose).toBeNull();
    expect(p.state).toBe("idle");
    expect(p.update(DT, at(0))).toBeNull();
  });
  it("clear() drops the route", () => {
    const p = new CompanionPacer();
    p.setRoute(straight(30));
    p.clear();
    expect(p.pose).toBeNull();
    expect(p.update(DT, at(5))).toBeNull();
  });
});

describe("start", () => {
  it("starts 1.5 m ahead of you on the line, facing along it, placed (jumped) once", () => {
    const p = new CompanionPacer();
    p.setRoute(straight(30));
    expect(p.pose).toEqual({
      point: { x: 0, y: START_LEAD_M },
      floor: 1,
      heading: { x: 0, y: 1 },
      progressM: START_LEAD_M,
      state: "idle",
      facePerson: true,
      jumped: true,
    });
    expect(p.update(DT, at(0))!.jumped).toBe(false);
  });
  it("starts from where you are (person progress given)", () => {
    const p = new CompanionPacer();
    p.setRoute(straight(30), at(10));
    expect(p.pose!.progressM).toBe(11.5);
    expect(p.pose!.point).toEqual({ x: 0, y: 11.5 });
  });
  it("never starts past the end", () => {
    const p = new CompanionPacer();
    p.setRoute(straight(30), at(29));
    expect(p.pose!.progressM).toBe(30);
  });
});

describe("lead and speed", () => {
  it("lead converges to 7 m while you walk, and it keeps your pace", () => {
    const p = new CompanionPacer();
    p.setRoute(straight(60));
    const poses = walk(p, 0, 30);
    const last = poses[poses.length - 1];
    expect(last.progressM - 30).toBeCloseTo(LEAD_M, 9);
    expect(last.state).toBe("walk");
    expect(last.facePerson).toBe(false);
    // Once caught up it moves exactly as far as you do each frame.
    const k = poses.length - 10;
    expect(poses[k].progressM - poses[k - 1].progressM).toBeCloseTo(1.2 * DT, 9);
  });

  it("hurries at 2.5 m/s when more than 2 m behind its spot, then walks at 1.4 m/s", () => {
    const p = new CompanionPacer();
    p.setRoute(straight(60));
    const first = p.update(0.1, at(0))!;
    expect(first.state).toBe("hurry");
    expect(first.facePerson).toBe(false);
    expect(first.progressM).toBeCloseTo(START_LEAD_M + 0.25, 9);
    // Hurry until the spot (7 m) is 2 m away or less, i.e. until 5 m.
    let pose = first;
    while (LEAD_M - pose.progressM > HURRY_GAP_M) pose = p.update(0.1, at(0))!;
    const before = pose.progressM;
    pose = p.update(0.1, at(0))!;
    expect(pose.state).toBe("walk");
    expect(pose.progressM - before).toBeCloseTo(0.14, 9);
  });

  it("hurry decision is strictly over 2 m short of its spot", () => {
    const p = new CompanionPacer();
    p.setRoute(straight(60), at(3.5)); // it starts at 5
    p.update(1, at(3)); // spot 10, 5 m short → hurry → 7.5
    expect(p.pose!.progressM).toBeCloseTo(7.5, 9);
    p.update(0.2, at(3)); // 2.5 m short → hurry → 8
    expect(p.pose!.state).toBe("hurry");
    expect(p.pose!.progressM).toBeCloseTo(8, 9);
    p.update(0.1, at(3)); // exactly 2 m short → walk
    expect(p.pose!.state).toBe("walk");
    expect(p.pose!.progressM).toBeCloseTo(8.14, 9);
  });

  it("your progress is clamped to the route (behind the start counts as the start)", () => {
    const p = new CompanionPacer();
    p.setRoute(straight(60), at(-5));
    expect(p.pose!.progressM).toBe(START_LEAD_M);
    expect(wait(p, at(-5), 10).progressM).toBe(LEAD_M);
    p.setRoute(straight(60), at(100));
    expect(p.pose!.progressM).toBe(60);
  });

  it("stops at its spot when you stop (idle, facing you)", () => {
    const p = new CompanionPacer();
    p.setRoute(straight(60));
    const pose = wait(p, at(0), 10);
    expect(pose.progressM).toBe(LEAD_M);
    expect(pose.state).toBe("idle");
    expect(pose.facePerson).toBe(true);
  });

  it("never moves backwards on its own (you walk back, bad dt)", () => {
    const p = new CompanionPacer();
    p.setRoute(straight(60));
    const seq = [...walk(p, 0, 20), ...walk(p, 20, 5), ...walk(p, 5, 25)];
    for (let i = 1; i < seq.length; i++) expect(seq[i].progressM).toBeGreaterThanOrEqual(seq[i - 1].progressM);
    const s = p.pose!.progressM;
    p.update(-1, at(0));
    p.update(Number.NaN, at(50));
    p.update(Number.POSITIVE_INFINITY, at(50));
    expect(p.pose!.progressM).toBe(s);
  });
});

describe("stays on the line (never cuts corners)", () => {
  it("every pose is on a route segment of its floor, and the corner is walked, not cut", () => {
    const r = route(lShape(), "s", "q");
    const p = new CompanionPacer();
    p.setRoute(r);
    const poses = walk(p, 0, 24, 2);
    for (const pose of poses) expect(offLine(r, pose)).toBeLessThan(1e-9);
    // Big steps across the bend at j (0,10): still on the line.
    const q = new CompanionPacer();
    q.setRoute(r, at(3));
    const pose = q.update(1, at(3))!; // 4.5 → 7 (hurry 2.5)
    expect(pose.point.x).toBeCloseTo(0, 9);
    expect(pose.point.y).toBeCloseTo(7, 9);
    const pose2 = q.update(10, at(5))!; // spot 12: just round the corner
    expect(pose2.point.x).toBeCloseTo(2, 9);
    expect(pose2.point.y).toBeCloseTo(10, 9);
    expect(pose2.heading).toEqual({ x: 1, y: 0 });
  });
});

describe("waits when you lag", () => {
  it("waits (facing you) once you are more than 10 m behind, until you are back within 7 m", () => {
    const p = new CompanionPacer();
    p.setRoute(straight(80), at(30));
    expect(wait(p, at(30), 5).progressM).toBe(37);
    // Back 4 m: 11 m behind → waits.
    let pose = p.update(DT, at(26))!;
    expect(pose.state).toBe("waitForYou");
    expect(pose.facePerson).toBe(true);
    expect(pose.progressM).toBe(37);
    // 9 m behind: still waiting (it needs you back within 7 m).
    pose = p.update(DT, at(28))!;
    expect(pose.state).toBe("waitForYou");
    pose = p.update(DT, at(30))!;
    expect(pose.state).toBe("idle");
    pose = p.update(DT, at(31))!;
    expect(pose.state).toBe("walk");
    expect(pose.progressM).toBeCloseTo(37 + WALK_MPS * DT, 9);
  });

  it("up to 10 m behind without having waited is just standing (idle)", () => {
    const p = new CompanionPacer();
    p.setRoute(straight(80), at(20));
    expect(wait(p, at(20), 5).progressM).toBe(27);
    expect(p.update(DT, at(18))!.state).toBe("idle");
    expect(p.update(DT, at(17))!.state).toBe("idle");
    expect(p.update(DT, at(16.99))!.state).toBe("waitForYou");
  });
});

describe("rides: waits at the lift, rides with you", () => {
  it("stops at the lift start on floor 1, then continues on floor 2 after you ride", () => {
    const r = route(lShape(), "s", "q");
    const c = new RouteCursor(r);
    const p = new CompanionPacer();
    p.setRoute(r, personOf(c));
    // Walk the person s → j → k (20 m) with the real cursor.
    const path: Array<[number, number]> = [];
    for (let y = 0; y <= 10; y += 0.5) path.push([0, y]);
    for (let x = 0.5; x <= 10; x += 0.5) path.push([x, 10]);
    let t = 0;
    let pose: CompanionPose | null = null;
    for (const [x, y] of path) {
      c.update({ x, y }, t);
      for (let k = 0; k < 10; k++) pose = p.update(0.05, personOf(c));
      t += 0.5;
    }
    expect(c.progressM).toBeCloseTo(20, 9);
    expect(pose!.state).toBe("waitAtRide");
    expect(pose!.facePerson).toBe(true);
    expect(pose!.floor).toBe(1);
    expect(pose!.point).toEqual({ x: 10, y: 14 });
    expect(pose!.progressM).toBe(24);
    expect(pose!.heading).toEqual({ x: 0, y: 1 });
    // At the lift door yourself: still waiting.
    c.update({ x: 10, y: 14 }, t);
    pose = wait(p, personOf(c), 3);
    expect(pose.state).toBe("waitAtRide");
    expect(pose.floor).toBe(1);
    // You ride: it comes with you (the only jump), then walks on floor 2.
    expect(c.ride()).toBe(true);
    pose = p.update(0.1, personOf(c))!;
    expect(pose.jumped).toBe(true);
    expect(pose.floor).toBe(2);
    expect(pose.state).toBe("hurry");
    expect(pose.point.x).toBeCloseTo(10, 9);
    expect(pose.point.y).toBeCloseTo(14.25, 9);
    expect(p.update(0.1, personOf(c))!.jumped).toBe(false);
    pose = wait(p, personOf(c), 10);
    expect(pose.state).toBe("atDestination");
    expect(pose.point).toEqual({ x: 10, y: 20 });
    expect(pose.floor).toBe(2);
    expect(offLine(r, pose)).toBeLessThan(1e-9);
  });

  it("never walks onto the ride by itself, even when you stand right at it", () => {
    const r = route(lShape(), "s", "q");
    const p = new CompanionPacer();
    p.setRoute(r, at(23));
    expect(p.pose!.progressM).toBe(24);
    expect(p.pose!.floor).toBe(1);
    const pose = p.update(DT, at(24, 1))!;
    expect(pose.state).toBe("waitAtRide");
    expect(pose.floor).toBe(1);
    expect(pose.jumped).toBe(false);
  });

  it("a new route after you rode starts it on your floor", () => {
    const r = route(lShape(), "s", "q");
    const p = new CompanionPacer();
    p.setRoute(r, at(24, 2));
    expect(p.pose!.floor).toBe(2);
    expect(p.pose!.progressM).toBe(25.5);
    expect(p.pose!.point).toEqual({ x: 10, y: 15.5 });
  });

  it("an unknown floor counts as the first stretch", () => {
    const r = route(lShape(), "s", "q");
    const p = new CompanionPacer();
    p.setRoute(r, at(24, 99));
    expect(p.pose!.floor).toBe(1);
    expect(p.pose!.progressM).toBe(24);
  });

  it("two rides back to back (no walk between) are both ridden with you", () => {
    const raw = {
      venue: { id: "t", name: "T" },
      nodes: [
        { id: "a", floor: 1, x: 0, y: 0, kind: "lift", signCode: "t:a" },
        { id: "b", floor: 2, x: 0, y: 0, kind: "lift" },
        { id: "c", floor: 3, x: 0, y: 0, kind: "lift" },
        { id: "d", floor: 3, x: 20, y: 0, kind: "place", label: "Top" },
      ],
      edges: [
        { from: "a", to: "b", kind: "lift", lengthM: 4, oneWay: false },
        { from: "b", to: "c", kind: "lift", lengthM: 4, oneWay: false },
        { from: "c", to: "d", kind: "walk", oneWay: false },
      ],
    };
    const r = route(raw, "a", "d");
    const p = new CompanionPacer();
    p.setRoute(r);
    expect(p.pose!.floor).toBe(1);
    expect(p.pose!.heading).toEqual({ x: 1, y: 0 });
    expect(p.update(DT, at(0, 1))!.state).toBe("waitAtRide");
    expect(p.update(DT, at(0, 2))!.floor).toBe(2);
    expect(p.pose!.state).toBe("waitAtRide");
    const pose = p.update(DT, at(0, 3))!;
    expect(pose.floor).toBe(3);
    expect(pose.jumped).toBe(true);
    expect(pose.state).toBe("hurry");
  });
});

/** A chain of [id, floor, x, y] nodes; consecutive nodes on one floor walk, else ride a lift. */
function chain(ns: Array<[string, number, number, number]>) {
  return {
    venue: { id: "c", name: "C" },
    nodes: ns.map(([id, floor, x, y], i) => ({ id, floor, x, y, kind: i === ns.length - 1 ? "place" : "junction", label: i === ns.length - 1 ? "End" : undefined })),
    edges: ns.slice(1).map(([id, floor], i) => {
      const lift = floor !== ns[i][1];
      return { from: ns[i][0], to: id, kind: lift ? "lift" : "walk", lengthM: lift ? 5 : undefined, oneWay: false };
    }),
  };
}

describe("stretches between rides", () => {
  it("finds your stretch when a floor comes back later on the route", () => {
    // floor 1 (0 → 10 m), lift, floor 2 (10 → 20 m), lift, floor 1 again (20 → 30 m).
    const r = route(chain([["a", 1, 0, 0], ["a2", 1, 0, 10], ["b", 2, 0, 10], ["c", 2, 0, 20], ["d", 1, 0, 20], ["e", 1, 0, 30]]), "a", "e");
    const p = new CompanionPacer();
    p.setRoute(r, at(5, 1));
    expect(p.pose!.progressM).toBe(6.5);
    p.setRoute(r, at(25, 1));
    expect(p.pose!.progressM).toBe(26.5);
    expect(p.pose!.point).toEqual({ x: 0, y: 26.5 });
    p.setRoute(r, at(15, 1)); // past the first floor-1 stretch: the later one
    expect(p.pose!.progressM).toBe(20);
    expect(p.pose!.point).toEqual({ x: 0, y: 20 });
    expect(p.pose!.floor).toBe(1);
    p.setRoute(r, at(15, 2));
    expect(p.pose!.progressM).toBe(16.5);
    expect(p.pose!.floor).toBe(2);
  });

  it("steps over a zero-length walk right after a lift, even on a frame with no time", () => {
    const r = route(chain([["a", 1, 0, 0], ["a2", 1, 0, 10], ["b", 2, 0, 10], ["b2", 2, 0, 10], ["c", 2, 10, 10]]), "a", "c");
    const p = new CompanionPacer();
    p.setRoute(r, at(9, 1));
    expect(p.update(DT, at(10, 1))!.state).toBe("waitAtRide");
    const pose = p.update(0, at(10, 2))!;
    expect(pose.jumped).toBe(true);
    expect(pose.floor).toBe(2);
    expect(pose.point).toEqual({ x: 0, y: 10 });
    expect(pose.heading).toEqual({ x: 1, y: 0 });
  });
});

describe("heading at a ride", () => {
  it("faces the way it came, not the way out of the lift", () => {
    const r = route(chain([["a", 1, 0, 0], ["b", 1, 0, 10], ["c", 2, 0, 10], ["d", 2, 10, 10]]), "a", "d");
    const p = new CompanionPacer();
    p.setRoute(r, at(9));
    expect(p.pose!.heading).toEqual({ x: 0, y: 1 });
  });
  it("after two lifts in a row, still the way it came", () => {
    const r = route(chain([["a", 1, 0, 0], ["b", 1, 0, 10], ["c", 2, 0, 10], ["d", 3, 0, 10], ["e", 3, 10, 10]]), "a", "e");
    const p = new CompanionPacer();
    p.setRoute(r, at(10, 2));
    expect(p.pose!.floor).toBe(2);
    expect(p.pose!.heading).toEqual({ x: 0, y: 1 });
  });
});

describe("destination", () => {
  it("stops at the end, does the trick once when you arrive, then stays", () => {
    const p = new CompanionPacer();
    p.setRoute(straight(20));
    walk(p, 0, 14);
    let pose = p.update(DT, at(14))!;
    expect(pose.state).toBe("atDestination");
    expect(pose.point).toEqual({ x: 0, y: 20 });
    expect(pose.heading).toEqual({ x: 0, y: 1 });
    expect(pose.facePerson).toBe(true);
    pose = p.update(DT, at(17, 1, true))!;
    expect(pose.state).toBe("trick");
    expect(pose.facePerson).toBe(true);
    expect(p.state).toBe("trick");
    expect(p.update(DT, at(17, 1, true))!.state).toBe("atDestination");
    expect(p.update(DT, at(17, 1, true))!.state).toBe("atDestination");
  });

  it("does the trick only once it has reached the end", () => {
    const p = new CompanionPacer();
    p.setRoute(straight(20), at(18)); // starts at 19.5
    let pose = p.update(0.1, at(18, 1, true))!;
    expect(pose.state).toBe("walk");
    pose = wait(p, at(18, 1, true), 1);
    expect(pose.progressM).toBe(20);
    expect(pose.state).toBe("atDestination");
  });

  it("does the trick when it reaches the end after you arrived", () => {
    const p = new CompanionPacer();
    p.setRoute(straight(20), at(18));
    const states = new Set<string>();
    for (let i = 0; i < 20; i++) states.add(p.update(0.1, at(18, 1, true))!.state);
    expect([...states]).toEqual(["walk", "trick", "atDestination"]);
  });

  it("a route to where you stand is already at the destination", () => {
    const r = route(line([[0, 0], [0, 5]]), "n0", "n0");
    const p = new CompanionPacer();
    p.setRoute(r);
    expect(p.pose!.progressM).toBe(0);
    expect(p.pose!.heading).toEqual({ x: 0, y: 1 });
    expect(p.update(DT, at(0, 1, true))!.state).toBe("trick");
  });
});

describe("re-route", () => {
  it("restarts on the new line just ahead of you; trick can happen again", () => {
    const p = new CompanionPacer();
    p.setRoute(straight(20));
    walk(p, 0, 17);
    expect(p.update(DT, at(17, 1, true))!.state).toBe("trick");
    expect(p.update(DT, at(17, 1, true))!.state).toBe("atDestination");
    const r2 = route(line([[5, 5], [25, 5]]), "n0", "n1");
    p.setRoute(r2);
    expect(p.pose).toEqual({
      point: { x: 6.5, y: 5 },
      floor: 1,
      heading: { x: 1, y: 0 },
      progressM: START_LEAD_M,
      state: "idle",
      facePerson: true,
      jumped: true,
    });
    walk(p, 0, 18);
    expect(p.update(DT, at(18, 1, true))!.state).toBe("trick");
  });
});

describe("heading", () => {
  it("follows the leg it is on, and keeps the last leg's direction at a node", () => {
    const r = route(line([[0, 0], [0, 10], [10, 10], [10, 0]]), "n0", "n3");
    const p = new CompanionPacer();
    p.setRoute(r, at(3.5)); // 5 m: going +y
    expect(p.pose!.heading).toEqual({ x: 0, y: 1 });
    p.setRoute(r, at(13.5)); // 15 m: going +x
    expect(p.pose!.heading).toEqual({ x: 1, y: 0 });
    p.setRoute(r, at(28.5)); // 30 m: end, last leg goes -y
    expect(p.pose!.heading).toEqual({ x: 0, y: -1 });
    p.setRoute(r, at(8.5)); // exactly at the bend (10 m): the new leg
    expect(p.pose!.heading).toEqual({ x: 1, y: 0 });
  });
});

describe("personOf(cursor)", () => {
  it("reads progress, floor and arrival from a RouteCursor", () => {
    const r = route(lShape(), "s", "q");
    const c = new RouteCursor(r);
    c.update({ x: 0, y: 4 }, 0);
    expect(personOf(c)).toEqual({ progressM: 4, floor: 1, arrived: false });
    c.ride();
    c.update({ x: 10, y: 19 }, 1);
    expect(personOf(c)).toEqual({ progressM: 29, floor: 2, arrived: true });
  });
});

describe("review findings", () => {
  it("a non-finite person progress does not hang and leaves the dog where it was", () => {
    const p = new CompanionPacer();
    p.setRoute(straight(30));
    const before = p.update(0.1, at(0))!;
    const after = p.update(0.1, at(Number.NaN));
    expect(after).not.toBeNull();
    expect(after!.progressM).toBe(before.progressM);
    expect(p.update(0.1, at(Number.POSITIVE_INFINITY))!.progressM).toBe(before.progressM);
  });
});
