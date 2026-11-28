// Owns: tests for CompanionChat (6 s deadline, cancel on new question, offline path, route/command/store never reach the LLM, rephrase + guard, chat state).  Talks to: CompanionChat, LlmPort, OfflineAnswers, PipPrompt, demo map.  Must not: touch Lens or a real network.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CHAT_DEADLINE_MS, ChatState, CompanionChat, CompanionChatOptions, HISTORY_TURNS } from "../Assets/Scripts/core/CompanionChat";
import { CancelToken, LlmPort, LlmRequest, TimerPort } from "../Assets/Scripts/core/LlmPort";
import { OFFLINE_LINES } from "../Assets/Scripts/core/OfflineAnswers";
import { PIP_RULES } from "../Assets/Scripts/core/PipPrompt";
import { placesOf } from "../Assets/Scripts/core/RouteModel";
import { DEMO_MALL } from "../Assets/Scripts/core/maps/demoMall";
import { validateMap } from "../Assets/Scripts/core/MapValidator";

const checked = validateMap(DEMO_MALL);
if (!checked.ok) throw new Error("bad map");
const places = placesOf(checked.map);

/** The Lens adapter will look like this (DelayedCallbackEvent); here it rides on vitest fake timers. */
const timer: TimerPort = {
  after: (ms, cb) => {
    const h = setTimeout(cb, ms);
    return () => clearTimeout(h);
  },
};

interface Call {
  request: LlmRequest;
  token: CancelToken;
  resolve: (s: string) => void;
  reject: (e: unknown) => void;
  cancelSeen: ReturnType<typeof vi.fn>;
}

/** A port whose replies the test settles by hand; records each call and whether its cancel fired. */
function manualPort() {
  const calls: Call[] = [];
  const complete = vi.fn(
    (request: LlmRequest, token: CancelToken) =>
      new Promise<string>((resolve, reject) => {
        const cancelSeen = vi.fn();
        token.onCancel(cancelSeen);
        calls.push({ request, token, resolve, reject, cancelSeen });
      }),
  );
  const port: LlmPort = { complete };
  return { port, calls, complete };
}

function make(port: LlmPort, opts: Partial<CompanionChatOptions> = {}) {
  return new CompanionChat({ port, timer, places, ...opts });
}

const flush = () => vi.advanceTimersByTimeAsync(0);

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
});

describe("CompanionChat.ask: LLM path", () => {
  it("returns the LLM reply split into sentences", async () => {
    const { port, calls } = manualPort();
    const chat = make(port);
    const p = chat.ask("How are you, Pip?");
    await flush();
    calls[0].resolve("Woof, great! Ready for a walk?");
    await expect(p).resolves.toStrictEqual({
      kind: "answer",
      text: "Woof, great! Ready for a walk?",
      sentences: ["Woof, great!", "Ready for a walk?"],
      source: "llm",
      mood: "talking",
    });
  });

  it("sends Pip's rules, the live state and the question", async () => {
    const { port, calls } = manualPort();
    const chat = make(port);
    void chat.ask("How are you?", { destination: "Coffee", stepFree: true });
    await flush();
    const msgs = calls[0].request.messages;
    expect(msgs[0].role).toBe("system");
    expect(msgs[0].content.startsWith(PIP_RULES)).toBe(true);
    expect(msgs[0].content).toContain("Going to: Coffee");
    expect(msgs[msgs.length - 1]).toEqual({ role: "user", content: "How are you?" });
  });

  it("respects maxChars for the prompt", async () => {
    const { port, calls } = manualPort();
    const chat = make(port, { maxChars: 10 });
    void chat.ask("How are you?");
    await flush();
    expect(calls[0].request.messages[0].content).toBe(PIP_RULES);
    expect(calls[0].request.messages[1].content).toBe("");
  });

  it("cleans the reply: labels, markdown, quotes, extra sentences", async () => {
    const { port, calls } = manualPort();
    const chat = make(port);
    const p = chat.ask("How are you?");
    await flush();
    calls[0].resolve('Pip: "**Woof!** I am   fine. One. Two. Three."');
    const r = await p;
    expect(r).toMatchObject({ kind: "answer", source: "llm", text: "Woof! I am fine. One.", sentences: ["Woof!", "I am fine.", "One."] });
  });

  it.each(["Pipes are fun.", "Say pip: woof.", "Xpip: woof.", "Pipsqueak: woof.", '"Woof" is my word.', 'I say "woof"'])(
    "keeps %j as is (only a leading Pip: label and wrapping quotes go)",
    async (reply) => {
      const { port, calls } = manualPort();
      const chat = make(port);
      const p = chat.ask("How are you?");
      await flush();
      calls[0].resolve(reply);
      expect(await p).toMatchObject({ text: reply });
    },
  );

  it("passes earlier exchanges as history, capped at HISTORY_TURNS", async () => {
    const { port, calls } = manualPort();
    const chat = make(port);
    for (let i = 0; i < 5; i++) {
      const p = chat.ask(`question ${i}`);
      await flush();
      calls[i].resolve(`answer ${i}.`);
      await p;
    }
    void chat.ask("question 5");
    await flush();
    const msgs = calls[5].request.messages;
    expect(msgs).toHaveLength(1 + HISTORY_TURNS + 1);
    expect(msgs[1]).toEqual({ role: "user", content: "question 2" });
    expect(msgs[HISTORY_TURNS]).toEqual({ role: "assistant", content: "answer 4." });
    expect(chat.history).toHaveLength(HISTORY_TURNS);
  });

  it("offline answers are kept in history too", async () => {
    const { port, calls } = manualPort();
    const chat = make(port, { offline: true });
    await chat.ask("tell me a joke");
    chat.setOffline(false);
    void chat.ask("another");
    await flush();
    expect(calls[0].request.messages[2]).toEqual({ role: "assistant", content: OFFLINE_LINES.joke[0] });
  });
});

describe("CompanionChat.ask: 6 s deadline", () => {
  it("defaults to 6000 ms", () => {
    expect(CHAT_DEADLINE_MS).toBe(6000);
  });

  it("a reply just before the deadline wins", async () => {
    const { port, calls } = manualPort();
    const chat = make(port);
    const p = chat.ask("how are you");
    await vi.advanceTimersByTimeAsync(CHAT_DEADLINE_MS - 1);
    calls[0].resolve("Fine!");
    expect(await p).toMatchObject({ source: "llm", text: "Fine!" });
    expect(calls[0].cancelSeen).not.toHaveBeenCalled();
  });

  it("at 6 s answers offline, cancels the port and ignores the late reply", async () => {
    const { port, calls } = manualPort();
    const chat = make(port);
    const p = chat.ask("tell me a joke");
    await vi.advanceTimersByTimeAsync(CHAT_DEADLINE_MS);
    const r = await p;
    expect(r).toEqual({
      kind: "answer",
      text: OFFLINE_LINES.joke[0],
      sentences: expect.any(Array),
      source: "offline",
      reason: "timeout",
      mood: "happy",
    });
    expect(calls[0].cancelSeen).toHaveBeenCalledTimes(1);
    expect(calls[0].token.cancelled).toBe(true);
    chat.doneTalking();
    calls[0].resolve("LATE");
    await flush();
    expect(chat.state).toBe("idle");
    expect(chat.history.map((t) => t.text)).not.toContain("LATE");
  });

  it("deadline is configurable", async () => {
    const { port } = manualPort();
    const chat = make(port, { deadlineMs: 100 });
    const p = chat.ask("how are you");
    await vi.advanceTimersByTimeAsync(100);
    expect(await p).toMatchObject({ source: "offline", reason: "timeout" });
  });

  it("a finished answer stops its deadline timer", async () => {
    const { port, calls } = manualPort();
    const chat = make(port);
    const p = chat.ask("how are you");
    await flush();
    calls[0].resolve("Fine!");
    await p;
    expect(vi.getTimerCount()).toBe(0);
  });
});

describe("CompanionChat.ask: cancel on a new question", () => {
  it("the old ask resolves cancelled, its port call is cancelled, and its reply never lands", async () => {
    const { port, calls } = manualPort();
    const chat = make(port);
    const first = chat.ask("how are you");
    await flush();
    const second = chat.ask("who are you");
    await flush();
    await expect(first).resolves.toEqual({ kind: "cancelled" });
    expect(calls[0].cancelSeen).toHaveBeenCalledTimes(1);
    expect(calls[1].cancelSeen).not.toHaveBeenCalled();

    calls[0].resolve("OLD");
    await flush();
    expect(chat.state).toBe("thinking");
    calls[1].resolve("NEW");
    expect(await second).toMatchObject({ source: "llm", text: "NEW" });
    expect(chat.history.map((t) => t.text)).not.toContain("OLD");
  });

  it("the old deadline does not fire on the new question", async () => {
    const { port, calls } = manualPort();
    const chat = make(port);
    void chat.ask("how are you");
    await vi.advanceTimersByTimeAsync(3000);
    const second = chat.ask("who are you");
    await vi.advanceTimersByTimeAsync(3000);
    calls[1].resolve("NEW");
    expect(await second).toMatchObject({ source: "llm", text: "NEW" });
  });

  it("cancel() drops the pending ask and goes idle", async () => {
    const { port, calls } = manualPort();
    const chat = make(port);
    const p = chat.ask("how are you");
    await flush();
    chat.cancel();
    await expect(p).resolves.toEqual({ kind: "cancelled" });
    expect(calls[0].cancelSeen).toHaveBeenCalledTimes(1);
    expect(chat.state).toBe("idle");
    expect(vi.getTimerCount()).toBe(0);
  });

  it("cancel() with nothing pending is harmless", () => {
    const { port } = manualPort();
    const chat = make(port);
    expect(() => chat.cancel()).not.toThrow();
    expect(chat.state).toBe("idle");
  });
});

describe("CompanionChat.ask: failures fall back to offline", () => {
  it("port rejects → offline (error)", async () => {
    const { port, calls } = manualPort();
    const chat = make(port);
    const p = chat.ask("how are you");
    await flush();
    calls[0].reject(new Error("503"));
    expect(await p).toMatchObject({ source: "offline", reason: "error", text: OFFLINE_LINES.how[0] });
    expect(vi.getTimerCount()).toBe(0);
  });

  it("port throws synchronously → offline (error)", async () => {
    const port: LlmPort = {
      complete: () => {
        throw new Error("no token");
      },
    };
    const chat = make(port);
    expect(await chat.ask("how are you")).toMatchObject({ source: "offline", reason: "error" });
  });

  it.each(["", "   ", "***", '""', "...", "Pip:"])("garbage reply %j → offline (empty)", async (reply) => {
    const { port, calls } = manualPort();
    const chat = make(port);
    const p = chat.ask("how are you");
    await flush();
    calls[0].resolve(reply);
    expect(await p).toMatchObject({ source: "offline", reason: "empty" });
  });

  it("non-string reply → offline (empty)", async () => {
    const port: LlmPort = { complete: async () => undefined as unknown as string };
    const chat = make(port);
    expect(await chat.ask("how are you")).toMatchObject({ source: "offline", reason: "empty" });
  });

  it("offline lines use the injected picker", async () => {
    const port: LlmPort = { complete: async () => "" };
    const chat = make(port, { pick: () => 1 });
    expect(await chat.ask("tell me a joke")).toMatchObject({ text: OFFLINE_LINES.joke[1] });
  });

  it("default picker rotates through variants", async () => {
    const port: LlmPort = { complete: async () => "" };
    const chat = make(port);
    const a = await chat.ask("tell me a joke");
    const b = await chat.ask("tell me a joke");
    expect(a).toMatchObject({ text: OFFLINE_LINES.joke[0] });
    expect(b).toMatchObject({ text: OFFLINE_LINES.joke[1] });
  });
});

describe("CompanionChat: offline mode", () => {
  it("never calls the port and answers offline", async () => {
    const { port, complete } = manualPort();
    const chat = make(port, { offline: true });
    expect(chat.offline).toBe(true);
    const r = await chat.ask("hello pip");
    expect(r).toMatchObject({ kind: "answer", source: "offline", reason: "offline", text: OFFLINE_LINES.greeting[0] });
    expect(complete).not.toHaveBeenCalled();
    expect(vi.getTimerCount()).toBe(0);
  });

  it("setOffline switches at runtime", async () => {
    const { port, complete, calls } = manualPort();
    const chat = make(port);
    expect(chat.offline).toBe(false);
    chat.setOffline(true);
    await chat.ask("hello pip");
    expect(complete).not.toHaveBeenCalled();
    chat.setOffline(false);
    void chat.ask("hello pip");
    await flush();
    expect(calls).toHaveLength(1);
  });
});

describe("CompanionChat: route, store and command phrases never reach the LLM", () => {
  it.each([
    ["Take me to the cafe", "route"],
    ["where is the restroom", "route"],
    ["coffee", "route"],
    ["take me to the moon", "route-unknown"],
    ["Do you have umbrellas?", "store"],
    ["who sells socks", "store"],
    ["stop", "command"],
    ["repeat that", "command"],
    ["mute", "command"],
    ["   ", "ignored"],
  ])("%s → not-chat (%s)", async (phrase, kind) => {
    const { port, complete } = manualPort();
    const chat = make(port);
    const r = await chat.ask(phrase);
    expect(r.kind).toBe("not-chat");
    if (r.kind === "not-chat") expect(r.intent.kind).toBe(kind);
    expect(complete).not.toHaveBeenCalled();
    expect(chat.state).toBe("idle");
    expect(chat.history).toHaveLength(0);
  });

  it("works with no places given (route phrases still caught)", async () => {
    const { port, complete } = manualPort();
    const chat = new CompanionChat({ port, timer });
    expect((await chat.ask("take me to the cafe")).kind).toBe("not-chat");
    expect(complete).not.toHaveBeenCalled();
  });

});

describe("CompanionChat.rephrase (store answers from facts)", () => {
  const facts = ["Northwind Outdoor sells compact umbrellas.", "Price $12-25."];
  const template = "Northwind Outdoor has compact umbrellas, $12-25. Take me there?";
  const yes = () => true;

  it("uses the LLM reply when the guard accepts it", async () => {
    const { port, calls } = manualPort();
    const guard = vi.fn(() => true);
    const chat = make(port);
    const p = chat.rephrase("do you have umbrellas", facts, template, guard, { stepFree: true });
    await flush();
    const sys = calls[0].request.messages[0].content;
    expect(sys).toContain("- Northwind Outdoor sells compact umbrellas.");
    expect(sys).toContain(`TEMPLATE: ${template}`);
    expect(sys).toContain("Step-free mode: on");
    calls[0].resolve("**Woof!** Northwind Outdoor has umbrellas for $12-25.");
    expect(await p).toEqual({
      kind: "answer",
      text: "Woof! Northwind Outdoor has umbrellas for $12-25.",
      sentences: ["Woof!", "Northwind Outdoor has umbrellas for $12-25."],
      source: "llm",
      mood: "talking",
    });
    expect(guard).toHaveBeenCalledWith("Woof! Northwind Outdoor has umbrellas for $12-25.");
  });

  it("guard rejects → template", async () => {
    const { port, calls } = manualPort();
    const chat = make(port);
    const p = chat.rephrase("q", facts, template, () => false);
    await flush();
    calls[0].resolve("Northwind has umbrellas for $5, 90% off!");
    expect(await p).toEqual({
      kind: "answer",
      text: template,
      sentences: ["Northwind Outdoor has compact umbrellas, $12-25.", "Take me there?"],
      source: "template",
      reason: "guard",
      mood: "talking",
    });
  });

  it("guard throws → template", async () => {
    const { port, calls } = manualPort();
    const chat = make(port);
    const p = chat.rephrase("q", facts, template, () => {
      throw new Error("bad");
    });
    await flush();
    calls[0].resolve("Something.");
    expect(await p).toMatchObject({ source: "template", reason: "guard" });
  });

  it("deadline → template and the port is cancelled", async () => {
    const { port, calls } = manualPort();
    const chat = make(port);
    const p = chat.rephrase("q", facts, template, yes);
    await vi.advanceTimersByTimeAsync(CHAT_DEADLINE_MS);
    expect(await p).toMatchObject({ source: "template", reason: "timeout", text: template });
    expect(calls[0].cancelSeen).toHaveBeenCalledTimes(1);
  });

  it("port error → template", async () => {
    const { port, calls } = manualPort();
    const chat = make(port);
    const p = chat.rephrase("q", facts, template, yes);
    await flush();
    calls[0].reject(new Error("x"));
    expect(await p).toMatchObject({ source: "template", reason: "error" });
  });

  it("empty reply → template, guard not asked", async () => {
    const { port, calls } = manualPort();
    const guard = vi.fn(() => true);
    const chat = make(port);
    const p = chat.rephrase("q", facts, template, guard);
    await flush();
    calls[0].resolve("  ");
    expect(await p).toMatchObject({ source: "template", reason: "empty" });
    expect(guard).not.toHaveBeenCalled();
  });

  it("offline → template without calling the port", async () => {
    const { port, complete } = manualPort();
    const chat = make(port, { offline: true });
    expect(await chat.rephrase("q", facts, template, yes)).toMatchObject({ source: "template", reason: "offline", text: template });
    expect(complete).not.toHaveBeenCalled();
  });

  it("a new ask cancels a pending rephrase, and vice versa", async () => {
    const { port, calls } = manualPort();
    const chat = make(port);
    const r = chat.rephrase("q", facts, template, yes);
    await flush();
    const a = chat.ask("how are you");
    await expect(r).resolves.toEqual({ kind: "cancelled" });
    await flush();
    void chat.rephrase("q", facts, template, yes);
    await expect(a).resolves.toEqual({ kind: "cancelled" });
    expect(calls[0].cancelSeen).toHaveBeenCalled();
    expect(calls[1].cancelSeen).toHaveBeenCalled();
  });

  it("does not add to chat history", async () => {
    const { port } = manualPort();
    const chat = make(port, { offline: true });
    await chat.rephrase("q", facts, template, yes);
    expect(chat.history).toHaveLength(0);
  });
});

describe("CompanionChat: state for animations", () => {
  function tracked(opts: Partial<CompanionChatOptions> = {}) {
    const { port, calls } = manualPort();
    const seen: ChatState[] = [];
    const chat = make(port, { onState: (s) => seen.push(s), ...opts });
    return { chat, calls, seen };
  }

  it("idle → listening → thinking → talking → idle", async () => {
    const { chat, calls, seen } = tracked();
    expect(chat.state).toBe("idle");
    chat.listen();
    expect(chat.state).toBe("listening");
    const p = chat.ask("how are you");
    expect(chat.state).toBe("thinking");
    await flush();
    calls[0].resolve("Fine.");
    await p;
    expect(chat.state).toBe("talking");
    chat.doneTalking();
    expect(chat.state).toBe("idle");
    expect(seen).toEqual(["listening", "thinking", "talking", "idle"]);
  });

  it("jokes, thanks and compliments make Pip happy", async () => {
    for (const q of ["tell me a joke", "thanks pip", "good dog"]) {
      const { chat, calls } = tracked();
      const p = chat.ask(q);
      await flush();
      calls[0].resolve("Woof.");
      expect(await p).toMatchObject({ mood: "happy" });
      expect(chat.state).toBe("happy");
    }
  });

  it("does not repeat a state it is already in", () => {
    const { chat, seen } = tracked();
    chat.listen();
    chat.listen();
    chat.doneTalking();
    chat.doneTalking();
    expect(seen).toEqual(["listening", "idle"]);
  });

  it("a new ask while thinking stays thinking", async () => {
    const { chat, seen } = tracked();
    void chat.ask("how are you");
    void chat.ask("who are you");
    expect(seen).toEqual(["thinking"]);
  });

  it("offline answers also go thinking → talking", async () => {
    const { chat, seen } = tracked({ offline: true });
    await chat.ask("how are you");
    expect(seen).toEqual(["thinking", "talking"]);
  });

  it("not-chat leaves listening as is (the caller handles it)", async () => {
    const { chat } = tracked();
    chat.listen();
    await chat.ask("stop");
    expect(chat.state).toBe("listening");
  });

  it("rephrase goes thinking → talking", async () => {
    const { chat, seen } = tracked({ offline: true });
    await chat.rephrase("q", ["f"], "Template.", () => true);
    expect(seen).toEqual(["thinking", "talking"]);
  });
});

describe("review findings", () => {
  it("a route or command phrase drops a chat answer still in flight", async () => {
    const { port, calls } = manualPort();
    const chat = make(port);
    const first = chat.ask("how are you");
    await flush();
    const route = await chat.ask("take me to the cafe");
    expect(route.kind).toBe("not-chat");
    await expect(first).resolves.toEqual({ kind: "cancelled" });
    expect(calls[0].cancelSeen).toHaveBeenCalledTimes(1);
    expect(chat.state).toBe("idle");
  });
});

describe("review findings (mutation gaps)", () => {
  it("an empty phrase does not drop the chat answer in flight", async () => {
    const { port, calls } = manualPort();
    const chat = make(port);
    const first = chat.ask("how are you");
    await flush();
    expect((await chat.ask("   ")).kind).toBe("not-chat");
    expect(calls[0].cancelSeen).not.toHaveBeenCalled();
    calls[0].resolve("Fine!");
    expect(await first).toMatchObject({ source: "llm" });
  });
});
