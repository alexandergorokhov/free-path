// Owns: playing pre-made voice clips one at a time (a cue's keys back to back), mute, and the caption shown while a cue plays.  Talks to: an AudioComponent it creates, the clip AudioTrackAssets (asset name = clip key).  Must not: decide what to say or when (core CueScheduler does).
import {ClipKey} from "./core/VoiceClips"

export class VoiceOut {
  private audio: AudioComponent
  private clips = new Map<string, AudioTrackAsset>()
  private queue: AudioTrackAsset[] = []
  private _playing = false
  private _caption = ""
  muted = false
  /** Keys asked for that have no clip (read by LEAF; should stay empty). */
  readonly missing: string[] = []

  constructor(owner: SceneObject, clips: AudioTrackAsset[], private onLine: (clipSeconds: number) => void, private onStopped: () => void = () => {}) {
    this.audio = owner.createComponent("Component.AudioComponent") as AudioComponent
    for (const c of clips) if (c) this.clips.set(c.name, c)
    this.audio.setOnFinish(() => this.playNext())
  }

  get playing(): boolean {
    return this._playing
  }
  get caption(): string {
    return this._caption
  }
  get clipCount(): number {
    return this.clips.size
  }

  /** Plays the keys back to back. Returns false if muted, busy or a clip is missing. */
  say(keys: readonly ClipKey[], caption: string): boolean {
    if (this.muted || this._playing) return false
    const tracks: AudioTrackAsset[] = []
    for (const k of keys) {
      const t = this.clips.get(k)
      if (!t) {
        this.missing.push(k)
        print(`[Voice] no clip for "${k}"`)
        return false
      }
      tracks.push(t)
    }
    if (tracks.length === 0) return false
    this.queue = tracks
    this._caption = caption
    this._playing = true
    this.playNext()
    return true
  }

  stop(): void {
    this.queue = []
    if (this._playing) {
      this.audio.stop(false)
      this.onStopped()
    }
    this._playing = false
    this._caption = ""
  }

  private playNext(): void {
    const next = this.queue.shift()
    if (!next) {
      this._playing = false
      this._caption = ""
      return
    }
    this.audio.audioTrack = next
    this.audio.play(1)
    print(`[Audio] clip ${next.name}`)
    this.onLine(this.audio.duration > 0 ? this.audio.duration : 1.5)
  }
}
