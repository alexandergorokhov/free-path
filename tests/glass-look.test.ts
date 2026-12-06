// Owns: tests for the frosted-glass look constants (GlassLook).  Talks to: GlassLook.  Must not: touch Lens.
import { describe, expect, it } from "vitest";
import { GLASS } from "../Assets/Scripts/core/GlassLook";

// Alex (Dec 5): the menu covered the view; make it more transparent. The scene must show through.
describe("GLASS (panel see-through levels)", () => {
  it("the panel fill lets more than half of the scene through", () => {
    expect(GLASS.fillAlpha).toBeLessThanOrEqual(0.45);
    expect(GLASS.fillAlpha).toBeGreaterThan(0.2);
  });
  it("buttons stay a little stronger than the panel, so they read as buttons, but still see-through", () => {
    expect(GLASS.buttonOpacity).toBeGreaterThan(GLASS.fillAlpha);
    expect(GLASS.buttonOpacity).toBeLessThanOrEqual(0.65);
  });
});
