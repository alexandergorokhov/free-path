// Owns: tests for splitSentences (captions shown one sentence at a time).  Talks to: Sentences.  Must not: touch Lens.
import { describe, expect, it } from "vitest";
import { splitSentences } from "../Assets/Scripts/core/Sentences";

describe("splitSentences", () => {
  it("splits on . ! ?", () => {
    expect(splitSentences("Woof! I'm Pip. Shall we go?")).toEqual(["Woof!", "I'm Pip.", "Shall we go?"]);
  });

  it("keeps trailing text without punctuation", () => {
    expect(splitSentences("Hi there. Follow me")).toEqual(["Hi there.", "Follow me"]);
    expect(splitSentences("just one bit")).toEqual(["just one bit"]);
  });

  it("returns nothing for empty or blank text", () => {
    expect(splitSentences("")).toEqual([]);
    expect(splitSentences("   \n ")).toEqual([]);
    expect(splitSentences(undefined as unknown as string)).toEqual([]);
  });

  it("keeps prices and decimals inside a sentence", () => {
    expect(splitSentences("It costs $12.50 today. Nice!")).toEqual(["It costs $12.50 today.", "Nice!"]);
    expect(splitSentences("About 3.5 metres.")).toEqual(["About 3.5 metres."]);
  });

  it("keeps titles together with the name", () => {
    expect(splitSentences("Ask Dr. Paws. He knows.")).toEqual(["Ask Dr. Paws.", "He knows."]);
    expect(splitSentences("Mr. and Mrs. Woof say hi.")).toEqual(["Mr. and Mrs. Woof say hi."]);
    expect(splitSentences("ms. Lee, prof. Bark and st. Bernard.")).toEqual(["ms. Lee, prof. Bark and st. Bernard."]);
  });

  it("keeps e.g., i.e., a.m. and p.m. mid-sentence", () => {
    expect(splitSentences("Snacks, e.g. a cookie, are great. Yum.")).toEqual(["Snacks, e.g. a cookie, are great.", "Yum."]);
    expect(splitSentences("Treats, i.e. biscuits. Yes.")).toEqual(["Treats, i.e. biscuits.", "Yes."]);
    expect(splitSentences("Open at 9 a.m. and shut at 5 p.m. Every day.")).toEqual(["Open at 9 a.m. and shut at 5 p.m.", "Every day."]);
  });

  it("a sentence ending followed by lowercase or a number still splits", () => {
    expect(splitSentences("Woof. then go.")).toEqual(["Woof.", "then go."]);
    expect(splitSentences("Treats, e.g. bones. 2 is plenty.")).toEqual(["Treats, e.g. bones.", "2 is plenty."]);
    expect(splitSentences("Hmm... ok. sure.")).toEqual(["Hmm... ok.", "sure."]);
  });

  it("ends a sentence on an abbreviation at the very end", () => {
    expect(splitSentences("See you at 5 p.m.")).toEqual(["See you at 5 p.m."]);
    expect(splitSentences("Ask Dr.")).toEqual(["Ask Dr."]);
  });

  it("keeps runs of ! and ? together", () => {
    expect(splitSentences("Really?! Wow!!! Ok.")).toEqual(["Really?!", "Wow!!!", "Ok."]);
  });

  it("splits after an ellipsis before a capital, keeps it before lowercase", () => {
    expect(splitSentences("Hmm... let me think. Okay!")).toEqual(["Hmm... let me think.", "Okay!"]);
    expect(splitSentences("Hmm... Okay!")).toEqual(["Hmm...", "Okay!"]);
    expect(splitSentences("Well… maybe. Sure… Fine.")).toEqual(["Well… maybe.", "Sure…", "Fine."]);
    expect(splitSentences("And then...")).toEqual(["And then..."]);
  });

  it("keeps closing quotes and brackets with their sentence", () => {
    expect(splitSentences('He said "woof." Then left.')).toEqual(['He said "woof."', "Then left."]);
    expect(splitSentences("(Just kidding!) Let's go.")).toEqual(["(Just kidding!)", "Let's go."]);
  });

  it("collapses whitespace and newlines inside a sentence", () => {
    expect(splitSentences("  Hello\n  there.   Bye  ")).toEqual(["Hello there.", "Bye"]);
  });
});
