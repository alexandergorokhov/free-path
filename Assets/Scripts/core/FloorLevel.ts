// Owns: deciding the floor height from steady samples (found after N samples within a spread; then locked).  Talks to: nothing.  Must not: hit-test, read a clock, or touch Lens.

export class FloorLevel {
  private readonly samples: number;
  private readonly spreadCm: number;
  private window: number[] = [];
  private _y: number | null = null;

  constructor(opts: { samples?: number; spreadCm?: number } = {}) {
    this.samples = opts.samples ?? 5;
    this.spreadCm = opts.spreadCm ?? 10;
  }

  get found(): boolean {
    return this._y !== null;
  }
  /** Floor height (cm), or null until found. */
  get y(): number | null {
    return this._y;
  }

  /** Add one height sample (cm). Returns whether the floor is found. */
  add(yCm: number): boolean {
    if (this._y !== null) return true;
    if (!Number.isFinite(yCm)) return false;
    this.window.push(yCm);
    if (this.window.length > this.samples) this.window.shift();
    if (this.window.length < this.samples) return false;
    const sorted = [...this.window].sort((a, b) => a - b);
    if (sorted[sorted.length - 1] - sorted[0] > this.spreadCm) return false;
    const mid = sorted.length >> 1;
    this._y = sorted.length % 2 === 1 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
    return true;
  }

  reset(): void {
    this.window = [];
    this._y = null;
  }
}
