// Owns: tests for the HTTP proxy shaping (OpenAI-chat JSON body, reply parser, thin port).  Talks to: LlmProxy, LlmPort.  Must not: touch Lens or a real network.
import { describe, expect, it, vi } from "vitest";
import { CancelSource, LlmRequest } from "../Assets/Scripts/core/LlmPort";
import { parseProxyReply, proxyPort, proxyRequestBody } from "../Assets/Scripts/core/LlmProxy";

const request: LlmRequest = {
  messages: [
    { role: "system", content: "You are Pip." },
    { role: "user", content: "hi" },
  ],
  maxTokens: 80,
  temperature: 0.7,
};

const ok = (content: unknown) => JSON.stringify({ choices: [{ message: { role: "assistant", content } }] });

describe("proxyRequestBody", () => {
  it("builds an OpenAI chat-completions body", () => {
    expect(JSON.parse(proxyRequestBody(request, "gpt-4o-mini"))).toEqual({
      model: "gpt-4o-mini",
      messages: [
        { role: "system", content: "You are Pip." },
        { role: "user", content: "hi" },
      ],
      max_tokens: 80,
      temperature: 0.7,
      stream: false,
    });
  });

  it("copies only role and content of each message", () => {
    const extra = { messages: [{ role: "user", content: "x", secret: 1 }], maxTokens: 1, temperature: 0 } as unknown as LlmRequest;
    expect(JSON.parse(proxyRequestBody(extra, "m")).messages).toEqual([{ role: "user", content: "x" }]);
  });
});

describe("parseProxyReply", () => {
  it("extracts the trimmed text of the first choice", () => {
    expect(parseProxyReply(200, ok("  Woof! Hi.  "))).toEqual({ ok: true, text: "Woof! Hi." });
  });

  it("accepts any 2xx status", () => {
    expect(parseProxyReply(201, ok("a"))).toEqual({ ok: true, text: "a" });
    expect(parseProxyReply(299, ok("a"))).toEqual({ ok: true, text: "a" });
  });

  it("reports non-2xx with the server's error message when present", () => {
    expect(parseProxyReply(429, JSON.stringify({ error: { message: "slow down" } }))).toEqual({ ok: false, error: "http 429: slow down" });
    expect(parseProxyReply(500, "oops")).toEqual({ ok: false, error: "http 500" });
    expect(parseProxyReply(199, ok("a"))).toEqual({ ok: false, error: "http 199" });
    expect(parseProxyReply(300, ok("a"))).toEqual({ ok: false, error: "http 300" });
    expect(parseProxyReply(0, "")).toEqual({ ok: false, error: "http 0" });
  });

  it("reports an error object even with 200", () => {
    expect(parseProxyReply(200, JSON.stringify({ error: { message: "bad key" } }))).toEqual({ ok: false, error: "bad key" });
  });

  it("reports bad JSON", () => {
    expect(parseProxyReply(200, "<html>")).toEqual({ ok: false, error: "bad json" });
    expect(parseProxyReply(200, "null")).toEqual({ ok: false, error: "no text" });
  });

  it("reports missing or empty text", () => {
    expect(parseProxyReply(200, JSON.stringify({}))).toEqual({ ok: false, error: "no text" });
    expect(parseProxyReply(200, JSON.stringify({ choices: [] }))).toEqual({ ok: false, error: "no text" });
    expect(parseProxyReply(200, JSON.stringify({ choices: [{}] }))).toEqual({ ok: false, error: "no text" });
    expect(parseProxyReply(200, ok(42))).toEqual({ ok: false, error: "no text" });
    expect(parseProxyReply(200, ok("   "))).toEqual({ ok: false, error: "no text" });
  });
});

describe("proxyPort", () => {
  it("sends the body with the cancel token and resolves the text", async () => {
    const send = vi.fn(async () => ({ status: 200, body: ok("Hello!") }));
    const port = proxyPort(send, "m1");
    const source = new CancelSource();
    await expect(port.complete(request, source.token)).resolves.toBe("Hello!");
    expect(send).toHaveBeenCalledWith(proxyRequestBody(request, "m1"), source.token);
  });

  it("rejects with the parse error", async () => {
    const port = proxyPort(async () => ({ status: 503, body: "" }), "m1");
    await expect(port.complete(request, new CancelSource().token)).rejects.toThrow("http 503");
  });

  it("passes transport errors through", async () => {
    const port = proxyPort(async () => {
      throw new Error("offline");
    }, "m1");
    await expect(port.complete(request, new CancelSource().token)).rejects.toThrow("offline");
  });
});
