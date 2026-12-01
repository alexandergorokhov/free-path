// Owns: the preview mall mock-up's per-frame decision: build the floor you are on, rebuild after a ride, a new scan or a new floor height, hide it while there is nothing to stand on, never show it on Specs.  Talks to: nothing (MallView passes plain inputs and acts on the answer).  Must not: touch Lens types or globals, build shapes, or change trip state.

export interface MallViewInput {
  /** Running in the Lens Studio preview (false on Specs). */
  preview: boolean;
  /** The current plan frame (any object identity), or null before a scan. */
  frame: object | null;
  /** The floor you are on, or null before a scan. */
  floor: number | null;
  /** Found floor height, or null while it is being found. */
  floorY: number | null;
}
export interface MallViewActions {
  /** Build this floor now (replaces what is shown), or null. */
  build: number | null;
  hide: boolean;
}

export class MallViewState {
  private frame: object | null = null;
  private floor: number | null = null;
  private y = Number.NaN;

  /** The floor shown right now, or null. Read by LEAF. */
  get shownFloor(): number | null {
    return this.floor;
  }

  step(i: MallViewInput): MallViewActions {
    if (!i.preview || i.frame === null || i.floor === null || i.floorY === null) {
      const hide = this.floor !== null;
      this.frame = null;
      this.floor = null;
      this.y = Number.NaN;
      return { build: null, hide };
    }
    if (i.frame === this.frame && i.floor === this.floor && i.floorY === this.y) return { build: null, hide: false };
    this.frame = i.frame;
    this.floor = i.floor;
    this.y = i.floorY;
    return { build: i.floor, hide: false };
  }
}
