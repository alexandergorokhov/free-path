// Owns: the LLM port shape (request in, text out, cancel token) and the timer port.  Talks to: nothing (Lens adapters implement it: Gemini RSG, OpenAI RSG, HTTP proxy).  Must not: hold keys, call a network, or touch Lens.
//
// Adapted from theBlackfish01/roomscript (MIT), Assets/Scripts/Engine/ai/LlmPort.ts (CancellationSource / CancellationToken).
// Original header (roomscript LlmPort.ts):
// /** Platform-neutral request boundary. Credentials belong only inside the Lens gateway adapter. */

export interface LlmMessage {
  role: "system" | "user" | "assistant";
  content: string;
}

export interface LlmRequest {
  messages: LlmMessage[];
  maxTokens: number;
  temperature: number;
}

/** Read-only side of a cancel: the port listens, and aborts its transport if it can. */
export interface CancelToken {
  readonly cancelled: boolean;
  /** Runs `listener` once on cancel (right away if already cancelled). Returns an unsubscribe. */
  onCancel(listener: () => void): () => void;
}

/**
 * One call to any LLM. Resolve with the reply text; reject on any failure.
 * After `cancel` fires, the result is ignored, so the adapter may abort or just let it finish.
 */
export interface LlmPort {
  complete(request: LlmRequest, cancel: CancelToken): Promise<string>;
}

/** Injected timer (Lens: DelayedCallbackEvent; tests: fake timers). Returns a stop function. */
export interface TimerPort {
  after(ms: number, callback: () => void): () => void;
}

export class CancelSource {
  private stopped = false;
  private listeners = new Set<() => void>();
  readonly token: CancelToken;

  constructor() {
    const owner = this;
    this.token = {
      get cancelled() {
        return owner.stopped;
      },
      onCancel(listener) {
        if (owner.stopped) {
          listener();
          return () => {};
        }
        owner.listeners.add(listener);
        return () => {
          owner.listeners.delete(listener);
        };
      },
    };
  }

  cancel(): void {
    if (this.stopped) return;
    this.stopped = true;
    for (const listener of this.listeners) {
      try {
        listener();
      } catch {
        // One bad listener must not keep the cancel from reaching the others.
      }
    }
  }
}
