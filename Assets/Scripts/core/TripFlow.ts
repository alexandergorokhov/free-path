// Owns: the trip steps scan sign → pick mode → pick place → route (or ask staff), places asked for by voice, cancel, out-of-service nodes, re-plans.  Talks to: RouteModel, MapTypes.  Must not: draw, use AI, or touch Lens.
import { MapNode, Mode, VenueMap } from "./MapTypes";
import { Route, findRoute, nodeForSign, placesOf } from "./RouteModel";

export type TripStep = "awaitScan" | "pickMode" | "pickPlace" | "routing" | "askStaff";
export type TripResult = { ok: true } | { ok: false; error: "unknown-sign" | "wrong-step" | "unknown-place" | "unknown-node" };

export class TripFlow {
  private _step: TripStep = "awaitScan";
  private _start: MapNode | null = null;
  private _mode: Mode | null = null;
  private _destination: MapNode | null = null;
  private _route: Route | null = null;
  private readonly closed = new Set<string>();

  constructor(private readonly map: VenueMap) {}

  get step(): TripStep {
    return this._step;
  }
  get start(): MapNode | null {
    return this._start;
  }
  get mode(): Mode | null {
    return this._mode;
  }
  get destination(): MapNode | null {
    return this._destination;
  }
  get route(): Route | null {
    return this._route;
  }
  /** Node ids out of service, in the order they were closed. */
  get outOfService(): string[] {
    return [...this.closed];
  }
  /** Places to show; empty until a mode is picked. */
  get places(): MapNode[] {
    return this._mode === null ? [] : placesOf(this.map);
  }

  /** The person scanned a "You are here" sign. A known sign starts a new trip there. */
  scan(code: string): TripResult {
    const node = nodeForSign(this.map, code);
    if (!node) return { ok: false, error: "unknown-sign" };
    this._start = node;
    this._mode = null;
    this._destination = null;
    this._route = null;
    this._step = "pickMode";
    return { ok: true };
  }

  chooseMode(mode: Mode): TripResult {
    if (this._start === null) return { ok: false, error: "wrong-step" };
    this._mode = mode;
    if (this._destination === null) this._step = "pickPlace";
    else this.plan();
    return { ok: true };
  }

  choosePlace(id: string): TripResult {
    if (this._mode === null) return { ok: false, error: "wrong-step" };
    const place = this.places.find((p) => p.id === id);
    if (!place) return { ok: false, error: "unknown-place" };
    this._destination = place;
    this.plan();
    return { ok: true };
  }

  /**
   * A place asked for by voice or typing, at any step after a scan. Before a mode is picked
   * it is remembered and the mode is still asked for; after, it routes (also mid-trip).
   * Also takes a shop entrance node ("Take me there" after a store answer); choosePlace does not.
   */
  wantPlace(id: string): TripResult {
    if (this._start === null) return { ok: false, error: "wrong-step" };
    const place = this.map.nodes.find((n) => n.id === id && (n.kind === "place" || n.kind === "shop"));
    if (!place) return { ok: false, error: "unknown-place" };
    this._destination = place;
    if (this._mode === null) return { ok: true };
    this.plan();
    return { ok: true };
  }

  /** Stop the trip (or forget a wanted place): back to picking a place, or the mode if none yet. Lifts stay out of service. */
  cancel(): TripResult {
    if (this._start === null) return { ok: false, error: "wrong-step" };
    this._destination = null;
    this._route = null;
    this._step = this._mode === null ? "pickMode" : "pickPlace";
    return { ok: true };
  }

  /**
   * Mark a node (e.g. a lift) out of service or back in service.
   * During a trip, re-plans from `fromId` (the node nearest to you).
   */
  setOutOfService(nodeId: string, out: boolean, fromId: string): TripResult {
    if (!this.has(nodeId) || !this.has(fromId)) return { ok: false, error: "unknown-node" };
    if (out) this.closed.add(nodeId);
    else this.closed.delete(nodeId);
    this.replanFrom(fromId); // wrong-step before a place is picked: nothing to re-plan
    return { ok: true };
  }

  /** Re-plan to the same place in the same mode, starting at `fromId` (off route, lift out). */
  replanFrom(fromId: string): TripResult {
    if (!this.has(fromId)) return { ok: false, error: "unknown-node" };
    if (this._destination === null) return { ok: false, error: "wrong-step" };
    this._start = this.map.nodes.find((n) => n.id === fromId)!;
    this.plan();
    return { ok: true };
  }

  private has(id: string): boolean {
    return this.map.nodes.some((n) => n.id === id);
  }

  private plan(): void {
    this._route = findRoute(this.map, this._start!.id, this._destination!.id, this._mode!, this.closed);
    this._step = this._route.ok ? "routing" : "askStaff";
  }
}
