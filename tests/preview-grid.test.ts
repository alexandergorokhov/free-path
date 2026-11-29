import { describe, expect, it } from "vitest";
import { floorQuad, gridQuads } from "../Assets/Scripts/core/PreviewGrid";

describe("gridQuads (preview floor grid lines, plan metres)", () => {
  it("has 2*(2*half/step+1) lines, each a thin quad", () => {
    const q = gridQuads({ x: 0, y: 0 }, 2, 1, 0.02);
    expect(q.length).toBe(10);
    for (const quad of q) expect(quad.length).toBe(4);
  });
  it("lines are centred on whole metres around the rounded centre", () => {
    const q = gridQuads({ x: 3.4, y: -1.6 }, 1, 1, 0.02);
    // first line: x = 3 - 1 = 2, running along y from -2-1 to -2+1
    expect(q[0]).toEqual([
      { x: 1.99, y: -3 },
      { x: 2.01, y: -3 },
      { x: 2.01, y: -1 },
      { x: 1.99, y: -1 },
    ]);
    // second: y = -2 - 1 = -3, running along x from 2 to 4
    expect(q[1]).toEqual([
      { x: 2, y: -3.01 },
      { x: 4, y: -3.01 },
      { x: 4, y: -2.99 },
      { x: 2, y: -2.99 },
    ]);
  });
  it("keeps under the 16-bit index limit at the default size", () => {
    expect(gridQuads({ x: 0, y: 0 }, 40, 1, 0.02).length * 4).toBeLessThan(65536);
  });
  it("a non-positive step gives no lines (no endless loop)", () => {
    expect(gridQuads({ x: 0, y: 0 }, 2, 0, 0.02)).toEqual([]);
  });
});

describe("floorQuad", () => {
  it("is the square of half-size h around the rounded centre", () => {
    expect(floorQuad({ x: 0.6, y: 0.4 }, 2)).toEqual([
      { x: -1, y: -2 },
      { x: 3, y: -2 },
      { x: 3, y: 2 },
      { x: -1, y: 2 },
    ]);
  });
});
