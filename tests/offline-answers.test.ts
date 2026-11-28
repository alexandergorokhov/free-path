// Owns: tests for Pip's canned offline replies (topic detection, deterministic picker, no store/route claims).  Talks to: OfflineAnswers.  Must not: touch Lens.
import { describe, expect, it } from "vitest";
import { OFFLINE_LINES, Topic, detectTopic, offlineAnswer, rotatingPicker } from "../Assets/Scripts/core/OfflineAnswers";

describe("detectTopic", () => {
  it.each<[string, Topic]>([
    ["Hi Pip", "greeting"],
    ["hello!", "greeting"],
    ["Hey there", "greeting"],
    ["Good morning", "greeting"],
    ["Who are you?", "who"],
    ["what's your name", "who"],
    ["What are you", "who"],
    ["Tell me a joke", "joke"],
    ["say something funny", "joke"],
    ["make me laugh", "joke"],
    ["Pip, what's your favourite shop?", "favourite"],
    ["what is your favorite store", "favourite"],
    ["Thanks!", "thanks"],
    ["thank you so much", "thanks"],
    ["cheers pip", "thanks"],
    ["What can you do?", "help"],
    ["help", "help"],
    ["how does this work", "help"],
    ["How are you?", "how"],
    ["how's it going", "how"],
    ["Good dog!", "compliment"],
    ["you're so cute", "compliment"],
    ["I love you Pip", "compliment"],
    ["good boy", "compliment"],
    ["what's the meaning of life", "default"],
    ["", "default"],
    ["highway", "default"],
    ["they", "default"],
  ])("%s → %s", (text, topic) => {
    expect(detectTopic(text)).toBe(topic);
  });

  it("copes with leading spaces, hyphens and runs of spaces", () => {
    expect(detectTopic("   Hi Pip")).toBe("greeting");
    expect(detectTopic("thank-you!")).toBe("thanks");
    expect(detectTopic("thank   you")).toBe("thanks");
  });

  it("a joke request beats a greeting", () => {
    expect(detectTopic("hi pip, tell me a joke")).toBe("joke");
  });

  it("how-are-you beats a greeting", () => {
    expect(detectTopic("hey, how are you")).toBe("how");
  });
});

describe("OFFLINE_LINES", () => {
  const all = Object.values(OFFLINE_LINES).flat();

  it("has several variants for every topic", () => {
    const topics: Topic[] = ["greeting", "who", "joke", "favourite", "thanks", "help", "how", "compliment", "default"];
    for (const t of topics) expect(OFFLINE_LINES[t].length).toBeGreaterThanOrEqual(2);
  });

  it("never claims prices, stock, hours or directions", () => {
    for (const line of all) {
      expect(line).not.toMatch(/\$|\d|in stock|open until|turn (left|right)|metres|meters|on your (left|right)/i);
    }
  });

  it("every line is a real, distinct sentence in Pip's voice", () => {
    expect(new Set(all).size).toBe(all.length);
    for (const line of all) expect(line).toMatch(/^[A-Z].{10,}[.!?]$/);
  });

  it("keeps every line short (1–2 sentences)", () => {
    for (const line of all) expect(line.length).toBeLessThanOrEqual(160);
  });
});

describe("offlineAnswer", () => {
  it("returns the topic and the picked variant", () => {
    expect(offlineAnswer("tell me a joke", () => 0)).toEqual({ topic: "joke", text: OFFLINE_LINES.joke[0] });
    expect(offlineAnswer("tell me a joke", () => 1)).toEqual({ topic: "joke", text: OFFLINE_LINES.joke[1] });
  });

  it("passes the variant count to the picker", () => {
    const seen: number[] = [];
    offlineAnswer("thanks", (n) => {
      seen.push(n);
      return 0;
    });
    expect(seen).toEqual([OFFLINE_LINES.thanks.length]);
  });

  it("wraps out-of-range, negative, fractional and NaN picks", () => {
    const n = OFFLINE_LINES.default.length;
    expect(offlineAnswer("zzz", () => n).text).toBe(OFFLINE_LINES.default[0]);
    expect(offlineAnswer("zzz", () => n + 1).text).toBe(OFFLINE_LINES.default[1]);
    expect(offlineAnswer("zzz", () => -1).text).toBe(OFFLINE_LINES.default[n - 1]);
    expect(offlineAnswer("zzz", () => 1.9).text).toBe(OFFLINE_LINES.default[1]);
    expect(offlineAnswer("zzz", () => NaN).text).toBe(OFFLINE_LINES.default[0]);
  });

  it("defaults to the first variant", () => {
    expect(offlineAnswer("hello").text).toBe(OFFLINE_LINES.greeting[0]);
  });
});

describe("rotatingPicker", () => {
  it("counts up from 0 on each call", () => {
    const pick = rotatingPicker();
    expect([pick(3), pick(3), pick(3), pick(3)]).toEqual([0, 1, 2, 3]);
  });

  it("each picker has its own counter", () => {
    const a = rotatingPicker();
    const b = rotatingPicker();
    a(2);
    expect(b(2)).toBe(0);
  });
});
