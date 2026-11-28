// Owns: shaping for the HTTP proxy LLM (OpenAI chat-completions JSON body, reply parsing) and a port built on a bare `send`.  Talks to: LlmPort.  Must not: hold keys or URLs, call a network itself, or touch Lens.
import { CancelToken, LlmPort, LlmRequest } from "./LlmPort";

export type ProxyReply = { ok: true; text: string } | { ok: false; error: string };

/** What the Lens adapter does: POST `body` (JSON) to the proxy, return status + raw body text. */
export type ProxySend = (body: string, cancel: CancelToken) => Promise<{ status: number; body: string }>;

export function proxyRequestBody(request: LlmRequest, model: string): string {
  return JSON.stringify({
    model,
    messages: request.messages.map((m) => ({ role: m.role, content: m.content })),
    max_tokens: request.maxTokens,
    temperature: request.temperature,
    stream: false,
  });
}

function parseJson(body: string): { ok: true; value: any } | { ok: false } {
  try {
    return { ok: true, value: JSON.parse(body) };
  } catch {
    return { ok: false };
  }
}

export function parseProxyReply(status: number, body: string): ProxyReply {
  const json = parseJson(body);
  const message = json.ok ? json.value?.error?.message : undefined;
  if (status < 200 || status > 299) {
    return { ok: false, error: typeof message === "string" ? `http ${status}: ${message}` : `http ${status}` };
  }
  if (!json.ok) return { ok: false, error: "bad json" };
  if (typeof message === "string") return { ok: false, error: message };
  const content = json.value?.choices?.[0]?.message?.content;
  const text = typeof content === "string" ? content.trim() : "";
  return text ? { ok: true, text } : { ok: false, error: "no text" };
}

/** An LlmPort over the proxy: the Lens side only supplies `send`. */
export function proxyPort(send: ProxySend, model: string): LlmPort {
  return {
    async complete(request, cancel) {
      const res = await send(proxyRequestBody(request, model), cancel);
      const reply = parseProxyReply(res.status, res.body);
      if (!reply.ok) throw new Error((reply as { error: string }).error);
      return reply.text;
    },
  };
}
