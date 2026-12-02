// Owns: whether the trip menu is up: open while you set up (scan, mode, place), gone once a destination is picked (the floor route guides you), back on "menu", away again on "hide menu", back by itself on stop, a rescan or when no route is found; arriving leaves it as it is (Pip tells you; say "menu" for the next place).  Talks to: nothing (TripController reports events, TripPanelDock reads `open`).  Must not: touch Lens types or globals, route, or place the panel.

export class MenuState {
  private _open = true;
  /** Setting up (after a scan or stop): the menu is the only thing to look at, so it cannot be hidden. */
  private settingUp = true;

  get open(): boolean {
    return this._open;
  }

  /** A route to a new destination has started. */
  routeStarted(): void {
    this.settingUp = false;
    this._open = false;
  }

  /** You said stop, rescanned, or no route was found: time to set up again. */
  routeEnded(): void {
    this.settingUp = true;
    this._open = true;
  }

  /** You arrived: the menu stays as it is. */
  arrived(): void {}

  /** A spoken (or typed) menu command. */
  command(c: "menu" | "hideMenu"): void {
    if (c === "menu") this._open = true;
    else if (!this.settingUp) this._open = false;
  }
}
