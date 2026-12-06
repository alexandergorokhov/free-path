import { describe, expect, it } from "vitest";
import { DRAW } from "../Assets/Scripts/core/DrawOrder";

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
