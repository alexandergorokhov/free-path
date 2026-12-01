// Owns: tests for MallViewState (when the preview mall mock-up is built, rebuilt or hidden).  Talks to: MallViewState.  Must not: touch Lens.
import { describe, expect, it } from "vitest";
import { MallViewInput, MallViewState } from "../Assets/Scripts/core/MallViewState";

const F1 = { id: 1 };
const F2 = { id: 2 };
const base: MallViewInput = { preview: true, frame: F1, floor: 1, floorY: -150 };
const run = (s: MallViewState, i: Partial<MallViewInput>) => s.step({ ...base, ...i });

describe("MallViewState (preview mall mock-up)", () => {
  it("builds the current floor once, then does nothing", () => {
    const s = new MallViewState();
    expect(run(s, {})).toEqual({ build: 1, hide: false });
    expect(run(s, {})).toEqual({ build: null, hide: false });
    expect(s.shownFloor).toBe(1);
  });

  it("never shows on Specs (the real mall is there)", () => {
    const s = new MallViewState();
    expect(run(s, { preview: false })).toEqual({ build: null, hide: false });
    expect(s.shownFloor).toBeNull();
  });

  it("switches floor after a ride", () => {
    const s = new MallViewState();
    run(s, {});
    expect(run(s, { floor: 2 })).toEqual({ build: 2, hide: false });
    expect(s.shownFloor).toBe(2);
  });

  it("hides once while the floor height is being found, then rebuilds", () => {
    const s = new MallViewState();
    run(s, {});
    expect(run(s, { floor: 2, floorY: null })).toEqual({ build: null, hide: true });
    expect(s.shownFloor).toBeNull();
    expect(run(s, { floor: 2, floorY: null })).toEqual({ build: null, hide: false });
    expect(run(s, { floor: 2 }).build).toBe(2);
  });

  it("rebuilds on a new scan or a new floor height", () => {
    const s = new MallViewState();
    run(s, {});
    expect(run(s, { frame: F2 }).build).toBe(1);
    expect(run(s, { frame: F2, floorY: -160 }).build).toBe(1);
  });

  it("hides with no frame or no floor (before a scan), and builds again after", () => {
    const s = new MallViewState();
    run(s, {});
    expect(run(s, { frame: null })).toEqual({ build: null, hide: true });
    expect(run(s, { floor: null })).toEqual({ build: null, hide: false });
    expect(run(s, {}).build).toBe(1);
  });

  it("hides when the floor is lost while shown", () => {
    const s = new MallViewState();
    run(s, {});
    expect(run(s, { floor: null })).toEqual({ build: null, hide: true });
  });

  it("hides if switched to device mode while shown", () => {
    const s = new MallViewState();
    run(s, {});
    expect(run(s, { preview: false })).toEqual({ build: null, hide: true });
  });
});
