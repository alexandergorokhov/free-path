// Owns: tests for the fixed render order of the preview layers (DrawOrder).  Talks to: DrawOrder.  Must not: touch Lens.
import { describe, expect, it } from "vitest";
import { DRAW, mallDrawOrder } from "../Assets/Scripts/core/DrawOrder";

// Every layer here is see-through (no depth write), so without a fixed order Lens sorts them by distance:
// a long route thread whose centre is farther than the floor plate's got painted over by the floor.
describe("DRAW (fixed render order of the see-through layers)", () => {
  const mall = [DRAW.mallFloor, DRAW.mallWalls, DRAW.mallGlass];

  it("draws the route thread after every mall layer, so the floor never covers it", () => {
    for (const m of mall) expect(DRAW.routeThread).toBeGreaterThan(m);
  });
  it("draws the chevrons on top of the thread", () => {
    expect(DRAW.routeChevrons).toBeGreaterThan(DRAW.routeThread);
  });
  it("draws mall floors first, then walls, then the lift glass", () => {
    expect(DRAW.mallWalls).toBeGreaterThan(DRAW.mallFloor);
    expect(DRAW.mallGlass).toBeGreaterThan(DRAW.mallWalls);
  });
  it("draws the ceiling lights after the ceiling and walls (they hang just under it), before the glass", () => {
    expect(DRAW.mallLight).toBeGreaterThan(DRAW.mallWalls);
    expect(DRAW.mallGlass).toBeGreaterThan(DRAW.mallLight);
  });
  it("keeps the route under the mock-up label and the panels", () => {
    expect(DRAW.label).toBeGreaterThan(DRAW.routeChevrons);
  });
  it("draws the route before anything at the default order 0 (panels, Pip, props), so a see-through panel is never painted over", () => {
    expect(DRAW.routeChevrons).toBeLessThan(0);
  });
});

describe("mallDrawOrder (which layer each mall tone draws in)", () => {
  it("glass and lift glass draw last of the mall, lights before them, other flat tones first, upright tones in between", () => {
    expect(mallDrawOrder("glass", true)).toBe(DRAW.mallGlass);
    expect(mallDrawOrder("lift glass", false)).toBe(DRAW.mallGlass);
    expect(mallDrawOrder("light", true)).toBe(DRAW.mallLight);
    for (const k of ["plate", "corridor", "stairs", "ramp", "ceiling"]) expect(mallDrawOrder(k, true)).toBe(DRAW.mallFloor);
    for (const k of ["wall", "outer", "fascia", "backwall", "door", "awning"]) expect(mallDrawOrder(k, false)).toBe(DRAW.mallWalls);
  });
  it("every mall layer stays under the route thread", () => {
    for (const [k, f] of [["glass", true], ["light", true], ["wall", false], ["plate", true]] as const) expect(mallDrawOrder(k, f)).toBeLessThan(DRAW.routeThread);
  });
});
