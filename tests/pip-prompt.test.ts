// Owns: tests for Pip's persona and prompt builder (live state, FACT lines, history, size cap).  Talks to: PipPrompt.  Must not: touch Lens.
import { describe, expect, it } from "vitest";
import {
  PIP_RULES,
  PROMPT_MAX_CHARS,
  QUESTION_MAX_CHARS,
  REPHRASE_RULES,
  buildChatPrompt,
  buildRephrasePrompt,
  promptChars,
} from "../Assets/Scripts/core/PipPrompt";

const system = (r: { messages: { role: string; content: string }[] }) => r.messages[0].content;
const last = (r: { messages: { role: string; content: string }[] }) => r.messages[r.messages.length - 1];

describe("PIP_RULES", () => {
  it("is Pip the dog, short replies, no invented routes or store facts", () => {
    expect(PIP_RULES).toMatch(/Pip/);
    expect(PIP_RULES).toMatch(/dog/i);
    expect(PIP_RULES).toMatch(/1 or 2 short sentences/i);
    expect(PIP_RULES).toMatch(/never give directions/i);
    expect(PIP_RULES).toMatch(/never invent/i);
  });

  it("is one rule per line, including the NEXT TURN and no-markdown rules", () => {
    const lines = PIP_RULES.split("\n");
    expect(lines).toHaveLength(6);
    expect(lines).toContain("You may repeat the NEXT TURN line word for word.");
    expect(lines).toContain("No lists, no markdown, no emojis.");
  });
});

describe("buildChatPrompt", () => {
  it("puts the rules first as system and the question last as user", () => {
    const r = buildChatPrompt({ question: "How are you?" });
    expect(r.messages[0].role).toBe("system");
    expect(system(r).startsWith(PIP_RULES)).toBe(true);
    expect(last(r)).toEqual({ role: "user", content: "How are you?" });
    expect(r.messages).toHaveLength(2);
  });

  it("sets short replies and a lively temperature", () => {
    const r = buildChatPrompt({ question: "hi" });
    expect(r.maxTokens).toBe(80);
    expect(r.temperature).toBe(0.8);
  });

  it("adds the live state as plain lines", () => {
    const r = buildChatPrompt({
      question: "hi",
      state: { here: "Entrance sign", destination: "Coffee", nextTurn: "Turn left at the fountain", stepFree: true, openNearby: ["Northwind Outdoor", "Bean There"] },
    });
    const s = system(r);
    expect(s).toContain("\nSTATE:\n");
    expect(s).toContain("We are at: Entrance sign");
    expect(s).toContain("Going to: Coffee");
    expect(s).toContain("NEXT TURN: Turn left at the fountain");
    expect(s).toContain("Step-free mode: on");
    expect(s).toContain("Open nearby: Northwind Outdoor, Bean There");
  });

  it("says step-free off and leaves out fields that are missing", () => {
    const s = system(buildChatPrompt({ question: "hi", state: { stepFree: false } }));
    expect(s).toContain("Step-free mode: off");
    expect(s.slice(PIP_RULES.length)).toBe("\nSTATE:\nStep-free mode: off");
  });

  it("has no STATE block when there is no state", () => {
    expect(system(buildChatPrompt({ question: "hi", state: {} }))).not.toContain("STATE:");
    expect(system(buildChatPrompt({ question: "hi", state: { openNearby: [] } }))).not.toContain("STATE:");
  });

  it("adds FACT lines when given", () => {
    const s = system(buildChatPrompt({ question: "hi", facts: ["Lifts are by the fountain.", "Coffee opens at 9."] }));
    expect(s).toContain("\nFACTS:\n- Lifts are by the fountain.\n- Coffee opens at 9.");
    expect(system(buildChatPrompt({ question: "hi", facts: [] }))).not.toContain("FACTS:");
  });

  it("puts history between system and question, oldest first", () => {
    const r = buildChatPrompt({
      question: "and you?",
      history: [
        { role: "user", text: "hi" },
        { role: "assistant", text: "Woof!" },
      ],
    });
    expect(r.messages.map((m) => m.role)).toEqual(["system", "user", "assistant", "user"]);
    expect(r.messages[1].content).toBe("hi");
    expect(r.messages[2].content).toBe("Woof!");
  });

  it("trims the question and clips it to QUESTION_MAX_CHARS", () => {
    expect(last(buildChatPrompt({ question: "  hi  " })).content).toBe("hi");
    const long = "a".repeat(QUESTION_MAX_CHARS + 50);
    expect(last(buildChatPrompt({ question: long })).content).toHaveLength(QUESTION_MAX_CHARS);
  });

  it("stays within the default cap", () => {
    const r = buildChatPrompt({
      question: "x".repeat(400),
      facts: Array.from({ length: 50 }, (_, i) => `Fact number ${i} is about something rather long.`),
      history: Array.from({ length: 30 }, (_, i) => ({ role: i % 2 ? "assistant" : "user", text: `turn ${i} `.repeat(10) }) as const),
    });
    expect(promptChars(r)).toBeLessThanOrEqual(PROMPT_MAX_CHARS);
    expect(system(r).startsWith(PIP_RULES)).toBe(true);
  });
});

describe("prompt cap: truncation order", () => {
  const base = PIP_RULES.length;

  it("drops the oldest history first and keeps the newest", () => {
    const history = [
      { role: "user" as const, text: "old question" },
      { role: "assistant" as const, text: "old answer" },
      { role: "user" as const, text: "new question" },
      { role: "assistant" as const, text: "new answer" },
    ];
    const full = buildChatPrompt({ question: "q", history, maxChars: 100000 });
    const cap = promptChars(full) - 1;
    const r = buildChatPrompt({ question: "q", history, maxChars: cap });
    const contents = r.messages.map((m) => m.content);
    expect(contents).not.toContain("old question");
    expect(contents).toContain("old answer");
    expect(contents).toContain("new question");
    expect(contents).toContain("new answer");
    expect(promptChars(r)).toBeLessThanOrEqual(cap);
  });

  it("a prompt exactly at the cap keeps everything", () => {
    const history = [{ role: "user" as const, text: "hello there" }];
    const full = buildChatPrompt({ question: "q", history, facts: ["f"], maxChars: 100000 });
    expect(buildChatPrompt({ question: "q", history, facts: ["f"], maxChars: promptChars(full) })).toEqual(full);
  });

  it("drops all history before any fact, then the last facts first", () => {
    const facts = ["first fact", "second fact", "third fact"];
    const history = [{ role: "user" as const, text: "hello there" }];
    const noHistory = buildChatPrompt({ question: "q", facts, maxChars: 100000 });
    const r1 = buildChatPrompt({ question: "q", facts, history, maxChars: promptChars(noHistory) });
    expect(r1.messages).toHaveLength(2);
    expect(system(r1)).toContain("- third fact");

    const r2 = buildChatPrompt({ question: "q", facts, history, maxChars: promptChars(noHistory) - 1 });
    expect(system(r2)).toContain("- first fact");
    expect(system(r2)).toContain("- second fact");
    expect(system(r2)).not.toContain("third fact");
  });

  it("drops nearby stores (last first) after the facts, before the question", () => {
    const state = { destination: "Coffee", openNearby: ["Alpha", "Beta"] };
    const facts = ["one fact"];
    const noFacts = buildChatPrompt({ question: "question", state, maxChars: 100000 });
    const r1 = buildChatPrompt({ question: "question", state, facts, maxChars: promptChars(noFacts) });
    expect(system(r1)).not.toContain("FACTS:");
    expect(system(r1)).toContain("Open nearby: Alpha, Beta");

    const r2 = buildChatPrompt({ question: "question", state, facts, maxChars: promptChars(noFacts) - 1 });
    expect(system(r2)).toContain("Open nearby: Alpha");
    expect(system(r2)).not.toContain("Beta");
    expect(last(r2).content).toBe("question");
  });

  it("clips the question last and never touches the rules", () => {
    const state = { destination: "Coffee", openNearby: ["Alpha"] };
    const bare = buildChatPrompt({ question: "", state: { destination: "Coffee" }, maxChars: 100000 });
    const r = buildChatPrompt({ question: "abcdefgh", state, maxChars: promptChars(bare) + 3 });
    expect(last(r).content).toBe("abc");
    expect(system(r)).not.toContain("Open nearby");
    expect(system(r)).toContain("Going to: Coffee");
    expect(promptChars(r)).toBe(promptChars(bare) + 3);
  });

  it("keeps the full rules even when the cap is smaller than the rules", () => {
    const r = buildChatPrompt({ question: "hello", facts: ["f"], history: [{ role: "user", text: "h" }], maxChars: 10 });
    expect(system(r)).toBe(PIP_RULES);
    expect(last(r).content).toBe("");
    expect(promptChars(r)).toBe(base);
  });
});

describe("buildRephrasePrompt", () => {
  const facts = ["Northwind Outdoor sells compact umbrellas.", "Price $12-25.", "In stock."];
  const template = "Northwind Outdoor has compact umbrellas, $12-25, in stock.";

  it("adds the rephrase rules, the facts and the template; question is the user turn", () => {
    const r = buildRephrasePrompt({ question: "do you have umbrellas", facts, template });
    const s = system(r);
    expect(s.startsWith(PIP_RULES)).toBe(true);
    expect(s).toContain(REPHRASE_RULES);
    expect(s).toContain("\nFACTS:\n- Northwind Outdoor sells compact umbrellas.\n- Price $12-25.\n- In stock.");
    expect(s).toContain(`\nTEMPLATE: ${template}`);
    expect(last(r)).toEqual({ role: "user", content: "do you have umbrellas" });
    expect(r.messages).toHaveLength(2);
    expect(r.temperature).toBe(0.3);
    expect(r.maxTokens).toBe(80);
  });

  it("rephrase rules say only from FACTS, else you don't know", () => {
    expect(REPHRASE_RULES).toMatch(/ONLY/);
    expect(REPHRASE_RULES).toMatch(/FACT/);
    expect(REPHRASE_RULES).toMatch(/don't know/i);
  });

  it("includes live state", () => {
    expect(system(buildRephrasePrompt({ question: "q", facts, template, state: { stepFree: true } }))).toContain("Step-free mode: on");
  });

  it("under the cap drops the last facts but keeps the template and rules", () => {
    const full = buildRephrasePrompt({ question: "q", facts, template, maxChars: 100000 });
    const r = buildRephrasePrompt({ question: "q", facts, template, maxChars: promptChars(full) - 1 });
    expect(system(r)).not.toContain("In stock.");
    expect(system(r)).toContain("Price $12-25.");
    expect(system(r)).toContain(`TEMPLATE: ${template}`);
    expect(system(r)).toContain(REPHRASE_RULES);
  });
});

describe("promptChars", () => {
  it("sums message contents", () => {
    expect(promptChars({ messages: [{ role: "system", content: "abc" }, { role: "user", content: "de" }], maxTokens: 1, temperature: 0 })).toBe(5);
  });
});
