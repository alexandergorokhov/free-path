// Owns: tests for MenuState (the trip menu goes away once you pick a destination; "menu" brings it back).  Talks to: MenuState.  Must not: touch Lens.
import { describe, expect, it } from "vitest";
import { MenuState } from "../Assets/Scripts/core/MenuState";

describe("MenuState", () => {
  it("starts open (scan, mode and place are chosen on it)", () => {
    expect(new MenuState().open).toBe(true);
  });

  it("closes once a destination is chosen and the route starts", () => {
    const m = new MenuState();
    m.routeStarted();
    expect(m.open).toBe(false);
  });

  it('"menu" brings it back mid-route; "hide menu" puts it away again', () => {
    const m = new MenuState();
    m.routeStarted();
    m.command("menu");
    expect(m.open).toBe(true);
    m.command("hideMenu");
    expect(m.open).toBe(false);
  });

  it('"hide menu" does nothing without a route (there is nothing else to look at)', () => {
    const m = new MenuState();
    m.command("hideMenu");
    expect(m.open).toBe(true);
  });

  it("comes back by itself when you arrive or stop (time to pick the next place)", () => {
    const a = new MenuState();
    a.routeStarted();
    a.routeEnded();
    expect(a.open).toBe(true);
    a.command("hideMenu");
    expect(a.open).toBe(true);
  });

  it("a new destination while the menu is up closes it again", () => {
    const m = new MenuState();
    m.routeStarted();
    m.command("menu");
    m.routeStarted();
    expect(m.open).toBe(false);
  });
});
