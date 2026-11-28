// Owns: tests for the LLM port's cancel source / token.  Talks to: LlmPort.  Must not: touch Lens or a network.
import { describe, expect, it, vi } from "vitest";
import { CancelSource } from "../Assets/Scripts/core/LlmPort";

describe("CancelSource", () => {
  it("starts not cancelled and flips once on cancel", () => {
    const s = new CancelSource();
    expect(s.token.cancelled).toBe(false);
    s.cancel();
    expect(s.token.cancelled).toBe(true);
  });

  it("calls each listener exactly once, even if cancel is called twice", () => {
    const s = new CancelSource();
    const a = vi.fn();
    const b = vi.fn();
    s.token.onCancel(a);
    s.token.onCancel(b);
    s.cancel();
    s.cancel();
    expect(a).toHaveBeenCalledTimes(1);
    expect(b).toHaveBeenCalledTimes(1);
  });

  it("calls a listener added after cancel right away", () => {
    const s = new CancelSource();
    s.cancel();
    const late = vi.fn();
    s.token.onCancel(late);
    expect(late).toHaveBeenCalledTimes(1);
  });

  it("does not call a listener that unsubscribed", () => {
    const s = new CancelSource();
    const a = vi.fn();
    const stop = s.token.onCancel(a);
    stop();
    s.cancel();
    expect(a).not.toHaveBeenCalled();
  });

  it("the unsubscribe returned after cancel is harmless", () => {
    const s = new CancelSource();
    s.cancel();
    expect(() => s.token.onCancel(() => {})()).not.toThrow();
  });

  it("a throwing listener does not stop the others", () => {
    const s = new CancelSource();
    const after = vi.fn();
    s.token.onCancel(() => {
      throw new Error("boom");
    });
    s.token.onCancel(after);
    expect(() => s.cancel()).not.toThrow();
    expect(after).toHaveBeenCalledTimes(1);
  });
});
