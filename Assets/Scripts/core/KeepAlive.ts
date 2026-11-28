// Owns: deciding whether to restart speech-to-text after it drops: retry, or give up after 3 fails within 60 s (until the person turns voice back on).  Talks to: nothing.  Must not: touch Lens or the mic.
export interface KeepAliveOptions {
  maxFails?: number;
  windowS?: number;
}

export class KeepAlive {
  private readonly maxFails: number;
  private readonly windowS: number;
  private fails: number[] = [];
  private _gaveUp = false;

  constructor(opts: KeepAliveOptions = {}) {
    this.maxFails = opts.maxFails ?? 3;
    this.windowS = opts.windowS ?? 60;
  }

  get gaveUp(): boolean {
    return this._gaveUp;
  }

  /** The stream failed or dropped at `nowS`. */
  fail(nowS: number): "retry" | "giveUp" {
    this.fails = this.fails.filter((t) => nowS - t <= this.windowS);
    this.fails.push(nowS);
    if (this.fails.length >= this.maxFails) this._gaveUp = true; // stays true until reset()
    return this._gaveUp ? "giveUp" : "retry";
  }

  /** The person turned voice back on: start counting again. */
  reset(): void {
    this.fails = [];
    this._gaveUp = false;
  }
}
