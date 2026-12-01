// Owns: whether the trip menu is up: open while you choose, gone once a destination is picked (the floor route guides you), back on "menu", away again on "hide menu", back by itself on arrival or stop.  Talks to: nothing (TripController reports events, TripPanelDock reads `open`).  Must not: touch Lens types or globals, route, or place the panel.

export class MenuState {
  private _open = true;
  private routeOn = false;

  get open(): boolean {
    return this._open;
  }

  /** A route to a new destination has started. */
  routeStarted(): void {
    this.routeOn = true;
    this._open = false;
  }

  /** You arrived or said stop: time to pick the next place. */
  routeEnded(): void {
    this.routeOn = false;
    this._open = true;
  }

  /** A spoken (or typed) menu command. */
  command(c: "menu" | "hideMenu"): void {
    if (c === "menu") this._open = true;
    else if (this.routeOn) this._open = false;
  }
}
