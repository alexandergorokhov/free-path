// Owns: the Specs ASR stream: start / stop, final transcripts out, drops reported (never throws).  Talks to: LensStudio:AsrModule; its owner via callbacks.  Must not: parse phrases, decide retries (core KeepAlive does), or run in the Lens Studio preview.
//
// Original header (allergylens/Assets/Scripts/AllergyLensVoice.ts):
// AllergyLensVoice — "say the dish name" as a secondary way to pick a line (pinch stays
// primary). Owns: the fuzzy dish-name matcher (pure, unit-tested) and a thin wrapper
// around the Specs ASR module that listens only while Main says a menu is in view.
// Any ASR error is swallowed with one log line and never affects the rest of the Lens.
//
// Adapted from mukesh-Guntumadugu/AllergyLens (MIT): the VoiceListener class (ASR options,
// "stopping" flag so our own stop is not a drop, errors caught and logged). Changed: ASR only
// (no VoiceML preview path: the preview uses the typed box), drops go to an onDropped callback
// so core KeepAlive decides whether to restart.

export class VoiceListener {
  private asr: AsrModule | null = null
  private active = false
  private stopping = false
  private _lastError = ""

  constructor(
    private readonly onFinalTranscript: (text: string) => void,
    private readonly onDropped: (why: string) => void,
  ) {}

  get isListening(): boolean {
    return this.active
  }

  get lastError(): string {
    return this._lastError
  }

  /** Start (or restart) speech-to-text. Returns false (and reports a drop) if it could not start. */
  start(): boolean {
    if (this.active) return true
    this.stopping = false
    try {
      if (!this.asr) this.asr = require("LensStudio:AsrModule") as AsrModule
      const options = AsrModule.AsrTranscriptionOptions.create()
      options.silenceUntilTerminationMs = 900
      options.mode = AsrModule.AsrMode.Balanced
      options.onTranscriptionUpdateEvent.add((e: AsrModule.TranscriptionUpdateEvent) => {
        if (e.isFinal && e.text && e.text.trim().length > 0) this.onFinalTranscript(e.text)
      })
      options.onTranscriptionErrorEvent.add((code: AsrModule.AsrStatusCode) => {
        // The stream also ends on its own after a few minutes, and when we stop it.
        const ours = this.stopping
        this.active = false
        this._lastError = `ASR error ${code}`
        if (ours) return
        print(`[Voice] stream dropped (${this._lastError})`)
        this.onDropped(this._lastError)
      })
      this.asr.startTranscribing(options)
      this.active = true
      print("[Voice] listening")
      return true
    } catch (e) {
      this.active = false
      this._lastError = String(e)
      print(`[Voice] could not start (${e}); pinch and typing still work`)
      this.onDropped(this._lastError)
      return false
    }
  }

  stop(): void {
    if (!this.active) return
    this.active = false
    this.stopping = true
    try {
      const done = this.asr?.stopTranscribing() as unknown as Promise<void> | undefined
      if (done && typeof done.then === "function") done.then(undefined, (e) => print(`[Voice] stop failed (${e})`))
      print("[Voice] stopped")
    } catch (e) {
      print(`[Voice] stop failed (${e})`)
    }
  }
}
