// Owns: tests for FloorLevel (floor found from steady height samples).  Talks to: FloorLevel.  Must not: touch Lens.
import { describe, expect, it } from "vitest";
import { FloorLevel } from "../Assets/Scripts/core/FloorLevel";

describe("FloorLevel", () => {
  it("is not found until 5 steady samples", () => {
    const f = new FloorLevel();
    for (const y of [-150, -151, -149, -150]) expect(f.add(y)).toBe(false);
    expect(f.found).toBe(false);
    expect(f.y).toBe(null);
    expect(f.add(-152)).toBe(true);
    expect(f.found).toBe(true);
    expect(f.y).toBe(-150); // median
  });

  it("samples spread over 10 cm do not count, then a steady run does", () => {
    const f = new FloorLevel();
    for (const y of [-150, -150, -170, -150, -150]) expect(f.add(y)).toBe(false);
    for (const y of [-150, -150, -150, -150]) f.add(y);
    expect(f.found).toBe(true);
    expect(f.y).toBe(-150);
  });

  it("10 cm spread exactly is steady", () => {
    const f = new FloorLevel();
    for (const y of [-145, -155, -150, -150, -150]) f.add(y);
    expect(f.found).toBe(true);
  });

  it("ignores NaN and Infinity", () => {
    const f = new FloorLevel();
    expect(f.add(NaN)).toBe(false);
    for (const y of [-150, NaN, -150, Infinity, -150, -150]) f.add(y);
    expect(f.found).toBe(false);
    f.add(-150);
    expect(f.found).toBe(true);
  });

  it("locks once found, until reset", () => {
    const f = new FloorLevel();
    for (let i = 0; i < 5; i++) f.add(-100);
    expect(f.add(-300)).toBe(true);
    expect(f.y).toBe(-100);
    f.reset();
    expect(f.found).toBe(false);
    expect(f.y).toBe(null);
    for (let i = 0; i < 4; i++) f.add(-90);
    expect(f.found).toBe(false);
  });

  it("takes custom count and spread", () => {
    const f = new FloorLevel({ samples: 2, spreadCm: 1 });
    f.add(0);
    expect(f.add(2)).toBe(false);
    expect(f.add(2.5)).toBe(true);
    expect(f.y).toBe(2.25);
  });
});
