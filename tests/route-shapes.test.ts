// Owns: tests for RouteShapes (thread ribbon outline and chevron placement in plan metres).  Talks to: RouteShapes.  Must not: touch Lens.
import { describe, expect, it } from "vitest";
import { ribbon, chevronsAlong, pathLength } from "../Assets/Scripts/core/RouteShapes";

const r3 = (v: { x: number; y: number }) => [+v.x.toFixed(3), +v.y.toFixed(3)];

describe("pathLength", () => {
  it("sums the segments", () => {
    expect(pathLength([{ x: 0, y: 0 }, { x: 0, y: 3 }, { x: 4, y: 3 }])).toBe(7);
    expect(pathLength([{ x: 1, y: 1 }])).toBe(0);
    expect(pathLength([{ x: 2, y: 1 }, { x: 5, y: 5 }])).toBe(5);
    expect(pathLength([])).toBe(0);
  });
});

describe("ribbon", () => {
  it("gives a left and right edge per point, half the width each side", () => {
    const q = ribbon([{ x: 0, y: 0 }, { x: 0, y: 10 }], 0.2);
    expect(q.map((p) => [r3(p.left), r3(p.right)])).toEqual([
      [[-0.1, 0], [0.1, 0]],
      [[-0.1, 10], [0.1, 10]],
    ]);
  });

  it("joins corners on the bisector (mitre)", () => {
    const q = ribbon([{ x: 0, y: 0 }, { x: 0, y: 10 }, { x: 10, y: 10 }], 2);
    // Right turn at (0,10): left edge goes outward to (-1, 11), right edge inward to (1, 9).
    expect(r3(q[1].left)).toEqual([-1, 11]);
    expect(r3(q[1].right)).toEqual([1, 9]);
    expect(r3(q[2].left)).toEqual([10, 11]);
    expect(r3(q[2].right)).toEqual([10, 9]);
  });

  it("skips repeated points and returns nothing for under two distinct points", () => {
    expect(ribbon([{ x: 0, y: 0 }, { x: 0, y: 0 }, { x: 0, y: 5 }], 1)).toHaveLength(2);
    expect(ribbon([{ x: 1, y: 1 }, { x: 1, y: 1 }], 1)).toEqual([]);
    expect(ribbon([], 1)).toEqual([]);
  });

  it("mitres a diagonal corner off the axes", () => {
    const q = ribbon([{ x: 1, y: 1 }, { x: 4, y: 5 }, { x: 4, y: 11 }], 2);
    expect(r3(q[0].left)).toEqual([0.2, 1.6]);
    expect(r3(q[1].left)).toEqual([3, 5.333]);
    expect(r3(q[1].right)).toEqual([5, 4.667]);
    expect(r3(q[2].right)).toEqual([5, 11]);
  });

  it("a full U-turn uses the incoming side", () => {
    const q = ribbon([{ x: 0, y: 0 }, { x: 0, y: 10 }, { x: 0, y: 0 }], 1);
    expect(r3(q[1].left)).toEqual([-0.5, 10]);
    expect(r3(q[1].right)).toEqual([0.5, 10]);
  });

  it("caps the mitre on sharp corners (at most 2× half width)", () => {
    const q = ribbon([{ x: 0, y: 0 }, { x: 0, y: 10 }, { x: 0.5, y: 0 }], 1);
    const d = Math.hypot(q[1].left.x - 0, q[1].left.y - 10);
    expect(d).toBeLessThanOrEqual(1.0000001);
    expect(d).toBeGreaterThan(0.4);
  });
});

describe("chevronsAlong", () => {
  it("places chevrons every spacing metres, starting half a spacing in, pointing along the path", () => {
    const c = chevronsAlong([{ x: 0, y: 0 }, { x: 0, y: 3 }], 1);
    expect(c.map((v) => r3(v.at))).toEqual([[0, 0.5], [0, 1.5], [0, 2.5]]);
    expect(c.map((v) => r3(v.dir))).toEqual([[0, 1], [0, 1], [0, 1]]);
  });

  it("follows corners", () => {
    const c = chevronsAlong([{ x: 0, y: 0 }, { x: 0, y: 1 }, { x: 2, y: 1 }], 1);
    expect(c.map((v) => r3(v.at))).toEqual([[0, 0.5], [0.5, 1], [1.5, 1]]);
    expect(r3(c[1].dir)).toEqual([1, 0]);
  });

  it("never goes past the end of the path", () => {
    const c = chevronsAlong([{ x: 0, y: 0 }, { x: 0, y: 3 }], 0.7);
    expect(c.every((v) => v.at.y <= 3)).toBe(true);
    expect(c).toHaveLength(4); // 0.35, 1.05, 1.75, 2.45
  });

  it("includes a chevron that lands exactly on the end", () => {
    expect(chevronsAlong([{ x: 0, y: 0 }, { x: 0, y: 2.5 }], 1)).toHaveLength(3);
  });

  it("works off the axes", () => {
    const c = chevronsAlong([{ x: 1, y: 1 }, { x: 4, y: 5 }], 2);
    expect(c.map((v) => r3(v.at))).toEqual([[1.6, 1.8], [2.8, 3.4], [4, 5]]);
    expect(r3(c[0].dir)).toEqual([0.6, 0.8]);
  });

  it("is empty for a path shorter than half a spacing, or a bad spacing", () => {
    expect(chevronsAlong([{ x: 0, y: 0 }, { x: 0, y: 0.4 }], 1)).toEqual([]);
    expect(chevronsAlong([{ x: 0, y: 0 }, { x: 0, y: 3 }], 0)).toEqual([]);
    expect(chevronsAlong([{ x: 0, y: 0 }], 1)).toEqual([]);
  });

  it("skips zero-length segments", () => {
    const c = chevronsAlong([{ x: 0, y: 0 }, { x: 0, y: 0 }, { x: 0, y: 1 }], 1);
    expect(c.map((v) => r3(v.at))).toEqual([[0, 0.5]]);
    expect(r3(c[0].dir)).toEqual([0, 1]);
  });
});
