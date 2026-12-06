// Owns: tests for signShown (when the preview's "You are here" sign stand-in is on screen).  Talks to: SignShown.  Must not: touch Lens.
import { describe, expect, it } from "vitest";
import { signShown } from "../Assets/Scripts/core/SignShown";

// Alex (Dec 5): nothing may cover the view while you walk. The demo video showed the sign back in the middle of the view on the way to Northwind.
describe("signShown", () => {
  it("before the scan the sign is there to be scanned", () => {
    expect(signShown({ scanned: false, menuOpen: false, routing: false })).toBe(true);
    expect(signShown({ scanned: false, menuOpen: true, routing: false })).toBe(true);
  });
  it("steps aside while the menu is open in front of it", () => {
    expect(signShown({ scanned: true, menuOpen: true, routing: false })).toBe(false);
  });
  it("stays away for the whole trip once a route is running, docked menu or not", () => {
    expect(signShown({ scanned: true, menuOpen: false, routing: true })).toBe(false);
    expect(signShown({ scanned: true, menuOpen: true, routing: true })).toBe(false);
  });
  it("comes back once no route runs (after stop; arriving keeps the route, so the sign stays away) with the menu closed", () => {
    expect(signShown({ scanned: true, menuOpen: false, routing: false })).toBe(true);
  });
});

describe("signShown: every case", () => {
  it("matches the truth table", () => {
    const cases: [boolean, boolean, boolean, boolean][] = [
      [false, false, false, true],
      [false, false, true, true],
      [false, true, false, true],
      [false, true, true, true],
      [true, false, false, true],
      [true, false, true, false],
      [true, true, false, false],
      [true, true, true, false],
    ];
    for (const [scanned, menuOpen, routing, want] of cases) expect(signShown({ scanned, menuOpen, routing })).toBe(want);
  });
});
