// Owns: tests for ObstacleDecider (5-ray hit fan -> warn / clear) and the simulated HitSource.  Talks to: ObstacleDecider.  Must not: touch Lens or World Query (hits are faked).
import { describe, expect, it } from "vitest";
import {
  FAN_YAW_DEG,
  HEADS_UP_LABEL,
  HitSource,
  Hits,
  OBSTACLE_CHECKS,
  OBSTACLE_CHECK_EVERY_S,
  OBSTACLE_COOLDOWN_S,
  OBSTACLE_NEAR_M,
  ObstacleDecider,
  SimulatedHitSource,
  nearestHitM,
} from "../Assets/Scripts/core/ObstacleDecider";

const none: Hits = [null, null, null, null, null];
const at = (m: number, ray = 2): Hits => none.map((v, i) => (i === ray ? m : v));

describe("constants and label", () => {
  it("match the plan", () => {
    expect(OBSTACLE_NEAR_M).toBe(1.2);
    expect(OBSTACLE_CHECKS).toBe(2);
    expect(OBSTACLE_COOLDOWN_S).toBe(3);
    expect(OBSTACLE_CHECK_EVERY_S).toBe(0.1);
    expect(FAN_YAW_DEG).toEqual([-20, -10, 0, 10, 20]);
    expect(HEADS_UP_LABEL).toBe("Heads-up only. Keep your cane or guide dog.");
  });
});

describe("nearestHitM", () => {
  it("is the closest real hit", () => {
    expect(nearestHitM([2, null, 0.9, 1.5, null])).toBe(0.9);
    expect(nearestHitM([0, 3])).toBe(0);
  });
  it("is null with no hits", () => {
    expect(nearestHitM(none)).toBeNull();
    expect(nearestHitM([])).toBeNull();
  });
  it("ignores bad values (negative, NaN, infinite)", () => {
    expect(nearestHitM([-1, Number.NaN, Number.POSITIVE_INFINITY, null])).toBeNull();
    expect(nearestHitM([-0.5, 2])).toBe(2);
    expect(nearestHitM([Number.NaN, 1.1])).toBe(1.1);
  });
});

describe("ObstacleDecider.check", () => {
  it("clear with nothing near", () => {
    const d = new ObstacleDecider();
    expect(d.check(none, 0)).toEqual({ state: "clear", warn: false, nearestM: null });
    expect(d.check(at(1.2), 0.1)).toEqual({ state: "clear", warn: false, nearestM: 1.2 });
    expect(d.state).toBe("clear");
  });

  it("one near check is not enough; two in a row warn once", () => {
    const d = new ObstacleDecider();
    expect(d.check(at(1.0), 0)).toEqual({ state: "clear", warn: false, nearestM: 1.0 });
    expect(d.check(at(0.9, 4), 0.1)).toEqual({ state: "near", warn: true, nearestM: 0.9 });
    expect(d.state).toBe("near");
    expect(d.check(at(0.8), 0.2)).toEqual({ state: "near", warn: false, nearestM: 0.8 });
    expect(d.check(at(0.8), 5)).toEqual({ state: "near", warn: false, nearestM: 0.8 });
  });

  it("exactly 1.2 m is not near, however long", () => {
    const d = new ObstacleDecider();
    d.check(at(1.2), 0);
    expect(d.check(at(1.2), 0.1)).toEqual({ state: "clear", warn: false, nearestM: 1.2 });
    expect(d.check(at(1.19), 0.2).warn).toBe(false);
    expect(d.check(at(1.19), 0.3).warn).toBe(true);
  });

  it("a near, far, near pattern does not warn", () => {
    const d = new ObstacleDecider();
    d.check(at(1), 0);
    expect(d.check(none, 0.1).warn).toBe(false);
    expect(d.check(at(1), 0.2).warn).toBe(false);
    expect(d.check(at(1), 0.3).warn).toBe(true);
  });

  it("clears when nothing is near, then can warn again after the 3 s cooldown", () => {
    const d = new ObstacleDecider();
    d.check(at(1), 0);
    expect(d.check(at(1), 0.1).warn).toBe(true);
    expect(d.check(none, 0.2)).toEqual({ state: "clear", warn: false, nearestM: null });
    expect(d.state).toBe("clear");
    d.check(at(1), 3.0);
    expect(d.check(at(1), 3.1)).toEqual({ state: "near", warn: true, nearestM: 1 });
  });

  it("inside the cooldown it stays near without warning, and warns when the cooldown ends", () => {
    const d = new ObstacleDecider();
    d.check(at(1), 0);
    d.check(at(1), 0.1); // warn at 0.1
    d.check(none, 0.5);
    d.check(at(1), 1.0);
    expect(d.check(at(1), 1.1)).toEqual({ state: "near", warn: false, nearestM: 1 });
    expect(d.check(at(1), 3.09).warn).toBe(false);
    expect(d.check(at(1), 3.1).warn).toBe(true);
    expect(d.check(at(1), 3.2).warn).toBe(false);
  });

  it("any ray counts", () => {
    for (let ray = 0; ray < 5; ray++) {
      const d = new ObstacleDecider();
      d.check(at(0.5, ray), 0);
      expect(d.check(at(0.5, ray), 0.1).warn).toBe(true);
    }
  });
});

describe("ObstacleDecider.tick (samples a HitSource every 0.1 s)", () => {
  it("samples on the first tick and then only when due", () => {
    let calls = 0;
    const src: HitSource = { sample: () => (calls++, at(1)) };
    const d = new ObstacleDecider();
    expect(d.tick(src, 0)).toEqual({ state: "clear", warn: false, nearestM: 1 });
    expect(d.tick(src, 0.05)).toBeNull();
    expect(d.tick(src, 0.099)).toBeNull();
    expect(calls).toBe(1);
    expect(d.tick(src, 0.1)).toEqual({ state: "near", warn: true, nearestM: 1 });
    expect(calls).toBe(2);
  });

  it("tolerates float drift in the frame times", () => {
    const src = new SimulatedHitSource();
    const d = new ObstacleDecider();
    d.tick(src, 0.2);
    expect(d.tick(src, 0.3)).not.toBeNull(); // 0.3 - 0.2 is just under 0.1 in floats
  });

  it("counts from the last sample, not the last tick", () => {
    const src = new SimulatedHitSource();
    const d = new ObstacleDecider();
    d.tick(src, 0);
    d.tick(src, 0.06);
    expect(d.tick(src, 0.12)).not.toBeNull();
    expect(d.tick(src, 0.18)).toBeNull();
  });
});

describe("SimulatedHitSource (demo control and LEAF)", () => {
  it("starts clear: five empty rays", () => {
    expect(new SimulatedHitSource().sample()).toEqual(none);
  });
  it("set(m) puts a hit on the middle ray; set(null) clears", () => {
    const s = new SimulatedHitSource();
    s.set(0.8);
    expect(s.sample()).toEqual([null, null, 0.8, null, null]);
    s.set(null);
    expect(s.sample()).toEqual(none);
  });
  it("can be constructed with a hit", () => {
    expect(new SimulatedHitSource(1).sample()).toEqual(at(1));
  });
  it("drives the decider to a warn", () => {
    const s = new SimulatedHitSource(0.7);
    const d = new ObstacleDecider();
    d.tick(s, 0);
    expect(d.tick(s, 0.1)?.warn).toBe(true);
  });
  it("returns a fresh array each time", () => {
    const s = new SimulatedHitSource(1);
    const a = s.sample() as number[];
    a[2] = 99;
    expect(s.sample()[2]).toBe(1);
  });
});
