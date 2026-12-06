// Owns: tests for the fixed render order of the preview layers (DrawOrder).  Talks to: DrawOrder.  Must not: touch Lens.
import { describe, expect, it } from "vitest";
import { DRAW, mallLayer } from "../Assets/Scripts/core/DrawOrder";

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

describe("mallLayer (which layer and depth mode each mall face gets, from its tone)", () => {
  it("shop glass and lift glass: see-through, last of the mall; lights: see-through, before the glass", () => {
    expect(mallLayer("glass", false)).toEqual({ order: DRAW.mallGlass, flat: true });
    expect(mallLayer("wall", true)).toEqual({ order: DRAW.mallGlass, flat: true });
    expect(mallLayer("light", false)).toEqual({ order: DRAW.mallLight, flat: true });
  });
  it("floor tones are see-through and first; the ceiling and upright tones write depth, in the walls layer", () => {
    for (const t of ["plate", "corridor", "stairs", "ramp", "flight"] as const) expect(mallLayer(t, false)).toEqual({ order: DRAW.mallFloor, flat: true });
    for (const t of ["ceiling", "wall", "outer", "fascia", "backwall", "door", "awning", "goods", "trim", "desk", "lift"] as const)
      expect(mallLayer(t, false)).toEqual({ order: DRAW.mallWalls, flat: false });
  });
  it("every mall layer stays under the route thread", () => {
    for (const t of ["glass", "light", "wall", "plate"] as const) expect(mallLayer(t, false).order).toBeLessThan(DRAW.routeThread);
  });
});
