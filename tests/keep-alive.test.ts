// Owns: tests for KeepAlive (retry speech-to-text, give up after 3 fails in 60 s) with a fake clock.  Talks to: KeepAlive.  Must not: touch Lens.
import { describe, expect, it } from "vitest";
import { KeepAlive } from "../Assets/Scripts/core/KeepAlive";

describe("KeepAlive", () => {
  it("retries the first two fails and gives up on the third within 60 s", () => {
    const k = new KeepAlive();
    expect(k.gaveUp).toBe(false);
    expect(k.fail(0)).toBe("retry");
    expect(k.fail(10)).toBe("retry");
    expect(k.gaveUp).toBe(false);
    expect(k.fail(20)).toBe("giveUp");
    expect(k.gaveUp).toBe(true);
  });

  it("stays given up", () => {
    const k = new KeepAlive();
    k.fail(0);
    k.fail(1);
    k.fail(2);
    expect(k.fail(500)).toBe("giveUp");
    expect(k.gaveUp).toBe(true);
  });

  it("counts a fail exactly 60 s old, forgets older ones", () => {
    const edge = new KeepAlive();
    edge.fail(0);
    edge.fail(30);
    expect(edge.fail(60)).toBe("giveUp");

    const late = new KeepAlive();
    late.fail(0);
    late.fail(30);
    expect(late.fail(60.01)).toBe("retry");
    expect(late.fail(61)).toBe("giveUp");
  });

  it("streams that drop every few minutes are retried for ever", () => {
    const k = new KeepAlive();
    for (let t = 0; t < 3600; t += 180) expect(k.fail(t)).toBe("retry");
    expect(k.gaveUp).toBe(false);
  });

  it("reset (the person turns voice back on) clears everything", () => {
    const k = new KeepAlive();
    k.fail(0);
    k.fail(1);
    k.fail(2);
    k.reset();
    expect(k.gaveUp).toBe(false);
    expect(k.fail(3)).toBe("retry");
    expect(k.fail(4)).toBe("retry");
    expect(k.fail(5)).toBe("giveUp");
  });

  it("takes its own limits", () => {
    const k = new KeepAlive({ maxFails: 2, windowS: 5 });
    expect(k.fail(0)).toBe("retry");
    expect(k.fail(6)).toBe("retry");
    expect(k.fail(11)).toBe("giveUp");
  });
});
