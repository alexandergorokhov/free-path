// Owns: the Lens-side LlmPort and TimerPort for Pip's chat (timer = DelayedCallbackEvent; port = none in preview, RSG on Specs when enabled).  Talks to: core LlmPort types, Lens events.  Must not: build prompts, decide fallbacks or parse intents (core CompanionChat does).
import {CancelToken, LlmPort, LlmRequest, TimerPort} from "./core/LlmPort"

/** Timer port on Lens delayed callbacks. */
export function lensTimer(owner: BaseScriptComponent): TimerPort {
  return {
    after(ms: number, cb: () => void): () => void {
      const e = owner.createEvent("DelayedCallbackEvent")
      e.bind(() => {
        owner.removeEvent(e)
        cb()
      })
      e.reset(ms / 1000)
      return () => {
        e.enabled = false
        owner.removeEvent(e)
      }
    },
  }
}

/** A port that always fails: CompanionChat then answers offline (canned lines). */
export const NO_LLM: LlmPort = {
  complete(_request: LlmRequest, _cancel: CancelToken): Promise<string> {
    return Promise.reject(new Error("live chat not configured"))
  },
}
