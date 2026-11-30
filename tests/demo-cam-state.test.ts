import { describe, expect, it } from "vitest";
import { DemoCamState, DemoCamInput } from "../Assets/Scripts/core/DemoCamState";

const F1 = { id: 1 };
const F2 = { id: 2 };
const base: DemoCamInput = { enabled: true, frame: F1, walking: false, floorY: -150 };
const run = (s: DemoCamState, i: Partial<DemoCamInput>) => s.step({ ...base, ...i });

describe("DemoCamState (what the preview walking camera does each frame)", () => {
  it("starts home: no frame means nothing to do", () => {
    const a = run(new DemoCamState(), { frame: null });
    expect(a).toEqual({ goHome: false, startWalk: false, follow: false, rebuildGrid: false, hideGrid: false });
  });

  it("builds the grid once per frame and floor height", () => {
    const s = new DemoCamState();
    expect(run(s, {}).rebuildGrid).toBe(true);
    expect(run(s, {}).rebuildGrid).toBe(false);
    expect(run(s, { floorY: -160 }).rebuildGrid).toBe(true);
    expect(run(s, { frame: F2, floorY: -160 }).rebuildGrid).toBe(true);
  });

  it("hides the grid while the floor is not found, once", () => {
    const s = new DemoCamState();
    run(s, {});
    expect(run(s, { floorY: null }).hideGrid).toBe(true);
    expect(run(s, { floorY: null }).hideGrid).toBe(false);
    expect(run(s, {}).rebuildGrid).toBe(true);
  });

  it("starts a walk once, then follows every frame", () => {
    const s = new DemoCamState();
    const a = run(s, { walking: true });
    expect(a.startWalk).toBe(true);
    expect(a.follow).toBe(true);
    const b = run(s, { walking: true });
    expect(b.startWalk).toBe(false);
    expect(b.follow).toBe(true);
    expect(s.walking).toBe(true);
  });

  it("stopping the walk keeps the pose (no home), and walking again starts again", () => {
    const s = new DemoCamState();
    run(s, { walking: true });
    const stop = run(s, { walking: false });
    expect(stop).toEqual({ goHome: false, startWalk: false, follow: false, rebuildGrid: false, hideGrid: false });
    expect(s.walking).toBe(false);
    expect(run(s, { walking: true }).startWalk).toBe(true);
  });

  it("a new scan (no frame) after walking goes home once and hides the grid", () => {
    const s = new DemoCamState();
    run(s, { walking: true });
    const a = run(s, { frame: null });
    expect(a.goHome).toBe(true);
    expect(a.hideGrid).toBe(true);
    expect(s.walking).toBe(false);
    const again = run(s, { frame: null });
    expect(again.goHome).toBe(false);
    expect(again.hideGrid).toBe(false);
  });

  it("switching it off goes home even mid-walk, and does nothing else", () => {
    const s = new DemoCamState();
    run(s, { walking: true });
    const a = run(s, { enabled: false, walking: true });
    expect(a).toEqual({ goHome: true, startWalk: false, follow: false, rebuildGrid: false, hideGrid: true });
    expect(run(s, { enabled: false, walking: true }).goHome).toBe(false);
  });

  it("after going home the same frame gets its grid rebuilt when switched back on", () => {
    const s = new DemoCamState();
    run(s, {});
    run(s, { enabled: false });
    expect(run(s, {}).rebuildGrid).toBe(true);
  });
});
