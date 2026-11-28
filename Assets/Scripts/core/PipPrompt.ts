// Owns: Pip's persona rules and the LLM prompt (live state, FACT lines, history) under a size cap.  Talks to: LlmPort (types only).  Must not: decide routes or store facts, call the LLM, or touch Lens.
import { LlmMessage, LlmRequest } from "./LlmPort";

export const PIP_RULES = [
  "You are Pip, a friendly little dog who walks people around an indoor mall, seen through AR glasses.",
  "Reply in 1 or 2 short sentences, warm and playful, with a light joke now and then.",
  "Never give directions, routes, distances or turns of your own; the app does that. If asked the way, say: just say 'take me to' and the place.",
  "You may repeat the NEXT TURN line word for word.",
  "Never invent stores, products, prices, stock, deals or opening hours. Use only the STATE and FACTS below; if they don't say, say you don't know.",
  "No lists, no markdown, no emojis.",
].join("\n");

export const REPHRASE_RULES =
  "Rephrase the TEMPLATE answer in Pip's voice using ONLY the FACT lines. Keep every store name, price and stock word exactly as written. Add nothing new; if the FACTS don't answer the question, say you don't know.";

/** Whole prompt (all message contents) stays at or under this many characters. */
export const PROMPT_MAX_CHARS = 2000;
/** The question is clipped to this many characters first. */
export const QUESTION_MAX_CHARS = 300;
const MAX_TOKENS = 80;

/** Live state, passed in as plain data from TS (never looked up by the LLM). */
export interface PipState {
  here?: string;
  destination?: string;
  /** The current turn text from the route, e.g. "Turn left at the fountain". */
  nextTurn?: string;
  stepFree?: boolean;
  openNearby?: string[];
}

export interface ChatTurn {
  role: "user" | "assistant";
  text: string;
}

export interface ChatPromptInput {
  question: string;
  state?: PipState;
  facts?: string[];
  /** Oldest first. */
  history?: ChatTurn[];
  maxChars?: number;
}

export interface RephrasePromptInput {
  question: string;
  facts: string[];
  template: string;
  state?: PipState;
  maxChars?: number;
}

interface Parts {
  /** Fixed system text (rules); never dropped. */
  head: string;
  state: PipState;
  nearby: string[];
  facts: string[];
  /** Fixed system text after the facts (the template); never dropped. */
  tail: string;
  history: ChatTurn[];
  question: string;
}

function stateLines(s: PipState, nearby: string[]): string[] {
  const lines: string[] = [];
  if (s.here) lines.push(`We are at: ${s.here}`);
  if (s.destination) lines.push(`Going to: ${s.destination}`);
  if (s.nextTurn) lines.push(`NEXT TURN: ${s.nextTurn}`);
  if (s.stepFree !== undefined) lines.push(`Step-free mode: ${s.stepFree ? "on" : "off"}`);
  if (nearby.length) lines.push(`Open nearby: ${nearby.join(", ")}`);
  return lines;
}

function render(p: Parts): LlmMessage[] {
  const sys = [p.head];
  const st = stateLines(p.state, p.nearby);
  if (st.length) sys.push("STATE:", ...st);
  if (p.facts.length) sys.push("FACTS:", ...p.facts.map((f) => `- ${f}`));
  if (p.tail) sys.push(p.tail);
  return [
    { role: "system", content: sys.join("\n") },
    ...p.history.map((t): LlmMessage => ({ role: t.role, content: t.text })),
    { role: "user", content: p.question },
  ];
}

function size(messages: LlmMessage[]): number {
  return messages.reduce((n, m) => n + m.content.length, 0);
}

/** Drop oldest history, then the last facts, then the last nearby stores, then clip the question. Rules stay. */
function fit(p: Parts, cap: number): LlmMessage[] {
  let msgs = render(p);
  while (size(msgs) > cap && p.history.length) {
    p.history = p.history.slice(1);
    msgs = render(p);
  }
  while (size(msgs) > cap && p.facts.length) {
    p.facts = p.facts.slice(0, -1);
    msgs = render(p);
  }
  while (size(msgs) > cap && p.nearby.length) {
    p.nearby = p.nearby.slice(0, -1);
    msgs = render(p);
  }
  // Over by `over` chars (negative when it already fits: the slice then keeps it all).
  const over = size(msgs) - cap;
  p.question = p.question.slice(0, Math.max(0, p.question.length - over));
  return render(p);
}

function parts(head: string, question: string, state: PipState = {}, facts: string[] = [], tail: string, history: ChatTurn[] = []): Parts {
  return { head, state, nearby: state.openNearby ?? [], facts, tail, history, question: question.trim().slice(0, QUESTION_MAX_CHARS) };
}

export function buildChatPrompt(input: ChatPromptInput): LlmRequest {
  const p = parts(PIP_RULES, input.question, input.state, input.facts, "", input.history);
  return { messages: fit(p, input.maxChars ?? PROMPT_MAX_CHARS), maxTokens: MAX_TOKENS, temperature: 0.8 };
}

export function buildRephrasePrompt(input: RephrasePromptInput): LlmRequest {
  const p = parts(`${PIP_RULES}\n${REPHRASE_RULES}`, input.question, input.state, input.facts, `TEMPLATE: ${input.template}`);
  return { messages: fit(p, input.maxChars ?? PROMPT_MAX_CHARS), maxTokens: MAX_TOKENS, temperature: 0.3 };
}

/** Total characters across all message contents (what the cap measures). */
export function promptChars(request: LlmRequest): number {
  return size(request.messages);
}
