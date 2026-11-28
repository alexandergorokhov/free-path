// Owns: tests for ClockFace (signed angle -> "N o'clock").  Talks to: ClockFace, ViewMath.  Must not: touch Lens.
import { describe, expect, it } from "vitest";
import { clockHour, DEG_PER_HOUR } from "../Assets/Scripts/core/ClockFace";
import { signedAngleDeg } from "../Assets/Scripts/core/ViewMath";

describe("clockHour (+ is left, like ViewMath.signedAngleDeg)", () => {
  it("is 30 degrees per hour", () => {
    expect(DEG_PER_HOUR).toBe(30);
  });

  it("12 straight ahead, 3 right, 9 left, 6 behind", () => {
    expect(clockHour(0)).toBe(12);
    expect(clockHour(-90)).toBe(3);
    expect(clockHour(90)).toBe(9);
    expect(clockHour(180)).toBe(6);
    expect(clockHour(-180)).toBe(6);
  });

  it("every whole hour both ways", () => {
    for (let h = 1; h <= 11; h++) {
      expect(clockHour(-h * 30)).toBe(h);
      expect(clockHour(h * 30)).toBe(12 - h);
    }
  });

  it("rounds to the nearest hour", () => {
    expect(clockHour(14.9)).toBe(12);
    expect(clockHour(-14.9)).toBe(12);
    expect(clockHour(-44.9)).toBe(1);
    expect(clockHour(-46)).toBe(2);
    expect(clockHour(44.9)).toBe(11);
    expect(clockHour(46)).toBe(10);
    expect(clockHour(-170)).toBe(6);
    expect(clockHour(170)).toBe(6);
    expect(clockHour(-160)).toBe(5);
    expect(clockHour(160)).toBe(7);
  });

  it("exact half hours round away from 12 o'clock, the same on both sides", () => {
    expect(clockHour(-15)).toBe(1);
    expect(clockHour(15)).toBe(11);
    expect(clockHour(-45)).toBe(2);
    expect(clockHour(45)).toBe(10);
    expect(clockHour(-75)).toBe(3);
    expect(clockHour(75)).toBe(9);
    expect(clockHour(-165)).toBe(6);
    expect(clockHour(165)).toBe(6);
  });

  it("wraps angles outside -180..180", () => {
    expect(clockHour(360)).toBe(12);
    expect(clockHour(-360)).toBe(12);
    expect(clockHour(450)).toBe(9);
    expect(clockHour(-450)).toBe(3);
    expect(clockHour(270)).toBe(3);
    expect(clockHour(-270)).toBe(9);
    expect(clockHour(720 + 120)).toBe(8);
  });

  it("always returns 1..12 (whole numbers)", () => {
    for (let a = -400; a <= 400; a += 0.5) {
      const h = clockHour(a);
      expect(Number.isInteger(h)).toBe(true);
      expect(h).toBeGreaterThanOrEqual(1);
      expect(h).toBeLessThanOrEqual(12);
    }
  });

  it("agrees with ViewMath: a path to your right is at 3 o'clock", () => {
    const heading = { x: 0, y: 1 };
    expect(clockHour(signedAngleDeg(heading, { x: 5, y: 0 }))).toBe(3);
    expect(clockHour(signedAngleDeg(heading, { x: -5, y: 0 }))).toBe(9);
    expect(clockHour(signedAngleDeg(heading, { x: 2, y: 1 }))).toBe(2); // ~63 deg right
  });
});
