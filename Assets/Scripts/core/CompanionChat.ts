// Owns: talking with Pip: one question in flight (a new one cancels the old), 6 s deadline, offline / template fallbacks, chat state for animations, short history.  Talks to: LlmPort, TimerPort, IntentRouter, PipPrompt, OfflineAnswers, Sentences.  Must not: answer route, store or command phrases with the LLM, invent facts, or touch Lens.
import { Intent, IntentRouter } from "./IntentRouter";
import { CancelSource, LlmPort, LlmRequest, TimerPort } from "./LlmPort";
import { MapNode } from "./MapTypes";
import { Picker, Topic, detectTopic, offlineAnswer, rotatingPicker } from "./OfflineAnswers";
import { ChatTurn, PipState, buildChatPrompt, buildRephrasePrompt } from "./PipPrompt";
import { splitSentences } from "./Sentences";

export const CHAT_DEADLINE_MS = 6000;
/** Messages (user + assistant) kept for the next prompt. */
export const HISTORY_TURNS = 6;
/** Captions show at most this many sentences of an LLM reply. */
const MAX_SENTENCES = 3;
const HAPPY: Topic[] = ["joke", "thanks", "compliment"];

export type ChatState = "idle" | "listening" | "thinking" | "talking" | "happy";
export type AnswerSource = "llm" | "offline" | "template";
export type FallbackReason = "offline" | "timeout" | "error" | "empty" | "guard";

export interface ChatAnswer {
  kind: "answer";
  text: string;
  /** Show these one at a time in the caption bubble. */
  sentences: string[];
  source: AnswerSource;
  /** Why the LLM reply was not used (absent when source is "llm"). */
  reason?: FallbackReason;
  /** The state Pip is now in: "happy" for jokes, thanks and compliments. */
  mood: "talking" | "happy";
}
/** The phrase is a route / store / command (or empty): the caller handles `intent`, Pip does not. */
export interface NotChat {
  kind: "not-chat";
  intent: Intent;
}
/** A newer question (or cancel()) replaced this one; show nothing. */
export interface Cancelled {
  kind: "cancelled";
}
export type AskResult = ChatAnswer | NotChat | Cancelled;
export type RephraseResult = ChatAnswer | Cancelled;

export interface CompanionChatOptions {
  port: LlmPort;
  timer: TimerPort;
  /** Map places, so bare place names ("coffee") count as routes, not chat. */
  places?: MapNode[];
  /** Preview / no network: answer offline without calling the port. */
  offline?: boolean;
  deadlineMs?: number;
  /** Prompt size cap in characters (default PROMPT_MAX_CHARS). */
  maxChars?: number;
  /** Offline variant picker (default: rotates). */
  pick?: Picker;
  onState?: (state: ChatState) => void;
}

interface Flight {
  done: boolean;
  source: CancelSource;
  stopTimer: () => void;
  resolve: (r: ChatAnswer | Cancelled) => void;
}

/** Strip a "Pip:" label, markdown, wrapping quotes and extra sentences. "" if nothing readable is left. */
function cleanReply(raw: unknown): string {
  if (typeof raw !== "string") return "";
  const t = raw
    .replace(/^\s*pip\s*:/i, "")
    .replace(/[*_#`]/g, "")
    .trim()
    .replace(/^["“](.*)["”]$/s, "$1");
  if (!/[a-z]/i.test(t)) return "";
  return splitSentences(t).slice(0, MAX_SENTENCES).join(" ");
}

export class CompanionChat {
  private readonly port: LlmPort;
  private readonly timer: TimerPort;
  private readonly places: MapNode[];
  private readonly deadlineMs: number;
  private readonly maxChars?: number;
  private readonly pick: Picker;
  private readonly onState?: (state: ChatState) => void;
  private readonly router = new IntentRouter();
  private flight?: Flight;
  private _offline: boolean;
  private _state: ChatState = "idle";
  private _history: ChatTurn[] = [];

  constructor(opts: CompanionChatOptions) {
    this.port = opts.port;
    this.timer = opts.timer;
    this.places = opts.places ?? [];
    this._offline = opts.offline ?? false;
    this.deadlineMs = opts.deadlineMs ?? CHAT_DEADLINE_MS;
    this.maxChars = opts.maxChars;
    this.pick = opts.pick ?? rotatingPicker();
    this.onState = opts.onState;
  }

  get state(): ChatState {
    return this._state;
  }
  get offline(): boolean {
    return this._offline;
  }
  get history(): readonly ChatTurn[] {
    return this._history;
  }

  setOffline(on: boolean): void {
    this._offline = on;
  }

  /** The mic / typed box is taking input: ears up. */
  listen(): void {
    this.setState("listening");
  }

  /** The caption for the last answer has finished showing. */
  doneTalking(): void {
    this.setState("idle");
  }

  /** Drop the question in flight (it resolves "cancelled") and go idle. */
  cancel(): void {
    this.drop();
    this.setState("idle");
  }

  /** Companion small talk. Route / store / command phrases come back as "not-chat" without touching the LLM. */
  ask(question: string, state?: PipState): Promise<AskResult> {
    const intent = this.router.handle(question, this.places, { source: "typed", nowS: 0 });
    if (intent.kind !== "chat") {
      // A route / store / command question replaces any chat answer still on its way.
      if (intent.kind !== "ignored" && this.flight) this.cancel();
      return Promise.resolve({ kind: "not-chat", intent });
    }
    const text = intent.text;
    const mood = HAPPY.includes(detectTopic(text)) ? "happy" : "talking";
    const fallback = (reason: FallbackReason) => this.answer(offlineAnswer(text, this.pick).text, "offline", mood, reason);
    const request = () => buildChatPrompt({ question: text, state, history: this._history, maxChars: this.maxChars });
    return this.run(request, fallback, (reply) => this.answer(reply, "llm", mood)).then((r) => {
      if (r.kind === "answer") this.remember(text, r.text);
      return r;
    });
  }

  /**
   * Store answer: the LLM may only rephrase `template` from `facts`. Falls back to `template` on offline,
   * deadline, port error, an empty reply, or when `guard(reply)` is false (or throws).
   */
  rephrase(question: string, facts: string[], template: string, guard: (reply: string) => boolean, state?: PipState): Promise<RephraseResult> {
    const fallback = (reason: FallbackReason) => this.answer(template, "template", "talking", reason);
    const request = () => buildRephrasePrompt({ question, facts, template, state, maxChars: this.maxChars });
    return this.run(request, fallback, (reply) => (passes(guard, reply) ? this.answer(reply, "llm", "talking") : fallback("guard")));
  }

  private run(
    request: () => LlmRequest,
    fallback: (reason: FallbackReason) => ChatAnswer,
    accept: (reply: string) => ChatAnswer,
  ): Promise<ChatAnswer | Cancelled> {
    this.drop();
    this.setState("thinking");
    return new Promise((resolve) => {
      const flight: Flight = { done: false, source: new CancelSource(), stopTimer: () => {}, resolve };
      this.flight = flight;
      if (this._offline) return this.land(flight, fallback("offline"));
      flight.stopTimer = this.timer.after(this.deadlineMs, () => {
        flight.source.cancel();
        this.land(flight, fallback("timeout"));
      });
      let pending: Promise<string>;
      try {
        pending = this.port.complete(request(), flight.source.token);
      } catch {
        return this.land(flight, fallback("error"));
      }
      pending.then(
        (raw) => {
          const reply = cleanReply(raw);
          this.land(flight, reply ? accept(reply) : fallback("empty"));
        },
        () => this.land(flight, fallback("error")),
      );
    });
  }

  /** Settle `flight` once with an answer; later results for it are ignored. */
  private land(flight: Flight, answer: ChatAnswer): void {
    if (flight.done) return;
    flight.done = true;
    flight.stopTimer();
    this.flight = undefined;
    this.setState(answer.mood);
    flight.resolve(answer);
  }

  /** Cancel the question in flight, if any. */
  private drop(): void {
    const f = this.flight;
    if (!f) return;
    this.flight = undefined;
    f.done = true;
    f.stopTimer();
    f.source.cancel();
    f.resolve({ kind: "cancelled" });
  }

  private answer(text: string, source: AnswerSource, mood: ChatAnswer["mood"], reason?: FallbackReason): ChatAnswer {
    const a: ChatAnswer = { kind: "answer", text, sentences: splitSentences(text), source, mood };
    if (reason) a.reason = reason;
    return a;
  }

  private remember(question: string, reply: string): void {
    this._history = [...this._history, { role: "user" as const, text: question }, { role: "assistant" as const, text: reply }].slice(-HISTORY_TURNS);
  }

  private setState(s: ChatState): void {
    if (s === this._state) return;
    this._state = s;
    this.onState?.(s);
  }
}

function passes(guard: (reply: string) => boolean, reply: string): boolean {
  try {
    return guard(reply) === true;
  } catch {
    return false;
  }
}
