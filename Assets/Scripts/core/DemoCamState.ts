// Owns: the preview walking camera's per-frame decisions: when to go home, start a walk, follow the walker, rebuild or hide the floor grid.  Talks to: nothing (DemoCamera passes plain inputs and acts on the answer).  Must not: touch Lens types or globals, do pose maths, or change trip state.

/** What the Lens sees this frame. */
export interface DemoCamInput {
  /** The walking camera is switched on (and we are in the preview). */
  enabled: boolean;
  /** The current plan frame (any object identity), or null before a route / after a new scan. */
  frame: object | null;
  /** Demo walk is on and there is a walker on a route. */
  walking: boolean;
  /** Found floor height, or null while it is being found. */
  floorY: number | null;
}

/** What to do this frame. */
export interface DemoCamActions {
  goHome: boolean;
  startWalk: boolean;
  follow: boolean;
  rebuildGrid: boolean;
  hideGrid: boolean;
}

export class DemoCamState {
  private _walking = false;
  private atHome = true;
  private gridShown = false;
  private gridFor: object | null = null;
  private gridY = Number.NaN;

  /** The camera follows the walker right now. */
  get walking(): boolean {
    return this._walking;
  }

  step(i: DemoCamInput): DemoCamActions {
    const a: DemoCamActions = { goHome: false, startWalk: false, follow: false, rebuildGrid: false, hideGrid: false };
    if (!i.enabled || i.frame === null) {
      // Switched off, or a new scan: back home, no grid.
      this._walking = false;
      a.goHome = !this.atHome;
      this.atHome = true;
      a.hideGrid = this.gridShown;
      this.gridShown = false;
      this.gridFor = null;
      return a;
    }
    if (i.floorY === null) {
      a.hideGrid = this.gridShown;
      this.gridShown = false;
      this.gridFor = null;
    } else if (i.frame !== this.gridFor || i.floorY !== this.gridY) {
      a.rebuildGrid = true;
      this.gridShown = true;
      this.gridFor = i.frame;
      this.gridY = i.floorY;
    }
    if (!i.walking) {
      this._walking = false;
      return a;
    }
    a.startWalk = !this._walking;
    this._walking = true;
    a.follow = true;
    this.atHome = false;
    return a;
  }
}
