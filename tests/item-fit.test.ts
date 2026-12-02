// Owns: tests for ItemFit (sizing and centring the item peek model so it spins in place at a set size).  Talks to: ItemFit, WalkCam (quaternion helpers).  Must not: touch Lens.
import { describe, expect, it } from "vitest";
import { fitItem } from "../Assets/Scripts/core/ItemFit";
import { Q, V3, qAxisAngle, qRotate } from "../Assets/Scripts/core/WalkCam";

const ID: Q = { w: 1, x: 0, y: 0, z: 0 };
const near = (a: number, b: number, eps = 1e-6) => expect(Math.abs(a - b)).toBeLessThan(eps);
/** Where a model-space point lands in the pivot's space after the fit. */
const place = (p: V3, rot: Q, f: ReturnType<typeof fitItem>): V3 => {
  const s = { x: p.x * f.scale.x, y: p.y * f.scale.y, z: p.z * f.scale.z };
  const r = qRotate(rot, s);
  return { x: r.x + f.pos.x, y: r.y + f.pos.y, z: r.z + f.pos.z };
};

describe("fitItem", () => {
  // A 2.4 m patio umbrella as imported: model units in metres, root scale x100 (cm).
  const min = { x: -0.56, y: 0, z: -0.59 };
  const max = { x: 0.56, y: 2.43, z: 0.59 };
  const root = { x: 100, y: 100, z: 100 };

  it("scales the largest side to the target size, keeping the import scale's proportions", () => {
    const f = fitItem(min, max, root, ID, 10);
    near(f.scale.x, f.scale.y);
    near(2.43 * f.scale.y, 10);
  });

  it("puts the box centre on the pivot, so the model spins in place instead of orbiting", () => {
    const f = fitItem(min, max, root, ID, 10);
    const c = place({ x: 0, y: 1.215, z: 0 }, ID, f);
    near(c.x, 0);
    near(c.y, 0);
    near(c.z, 0);
  });

  it("centres an off-centre model (pivot at a corner) too", () => {
    const lo = { x: 0, y: 0, z: 0 };
    const hi = { x: 2, y: 1, z: 4 };
    const f = fitItem(lo, hi, { x: 1, y: 1, z: 1 }, ID, 8);
    near(4 * f.scale.z, 8);
    const c = place({ x: 1, y: 0.5, z: 2 }, ID, f);
    near(c.x, 0);
    near(c.y, 0);
    near(c.z, 0);
  });

  it("keeps the model's own import rotation and still centres it", () => {
    const rot = qAxisAngle({ x: 1, y: 0, z: 0 }, -90);
    const f = fitItem(min, max, root, rot, 10);
    const c = place({ x: 0, y: 1.215, z: 0 }, rot, f);
    near(c.x, 0);
    near(c.y, 0);
    near(c.z, 0);
  });

  it("measures non-uniform import scale in the size", () => {
    const f = fitItem({ x: 0, y: 0, z: 0 }, { x: 1, y: 1, z: 1 }, { x: 1, y: 3, z: 1 }, ID, 6);
    near(1 * f.scale.y, 6);
    near(f.scale.x / f.scale.y, 1 / 3);
  });

  it("finds the largest side along x or z too, with offset bounds and import scale", () => {
    const fx = fitItem({ x: -3, y: -1, z: 1 }, { x: 5, y: 1, z: 2 }, { x: 2, y: 1, z: 1 }, ID, 8);
    near(8 * fx.scale.x, 8);
    const fz = fitItem({ x: 0, y: 0, z: -2 }, { x: 1, y: 1, z: 6 }, { x: 1, y: 1, z: 2 }, ID, 8);
    near(8 * fz.scale.z, 8);
    const fy = fitItem({ x: 0, y: -4, z: 0 }, { x: 1, y: 2, z: 1 }, { x: 1, y: 2, z: 1 }, ID, 6);
    near(6 * fy.scale.y, 6);
  });

  it("leaves an empty or flat-zero model alone", () => {
    const f = fitItem({ x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: 0 }, root, ID, 10);
    expect(f.scale).toEqual(root);
    expect(f.pos).toEqual({ x: 0, y: 0, z: 0 });
  });
});
