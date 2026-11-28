// Owns: routing on a VenueMap (Dijkstra; step-free drops stairs and escalators; closed nodes are skipped), sign lookup, place list, nearest node.  Talks to: MapTypes.  Must not: use AI, throw, or touch Lens.
import { EdgeKind, MapNode, Mode, NodeKind, VenueMap } from "./MapTypes";

export interface RouteLeg {
  from: string;
  to: string;
  kind: EdgeKind;
  lengthM: number;
}

export type Route =
  | { ok: true; mode: Mode; nodes: MapNode[]; legs: RouteLeg[]; lengthM: number; floorsChanged: number }
  | { ok: false; reason: "unreachable" | "unknown-node"; askStaff: MapNode | null };

const NOT_STEP_FREE: EdgeKind[] = ["stairs", "escalator"];

function allowed(kind: EdgeKind, mode: Mode): boolean {
  return mode === "walk" || !NOT_STEP_FREE.includes(kind);
}

/** Closed = nodes out of service (e.g. a lift): no edge touching them is used. */
export function findRoute(map: VenueMap, fromId: string, toId: string, mode: Mode, closed: ReadonlySet<string> = new Set()): Route {
  const byId = new Map(map.nodes.map((n) => [n.id, n] as const));
  const askStaff = map.staffNode === undefined ? null : byId.get(map.staffNode)!;
  const start = byId.get(fromId);
  const goal = byId.get(toId);
  if (!start || !goal) return { ok: false, reason: "unknown-node", askStaff };

  const out = new Map<string, RouteLeg[]>(map.nodes.map((n) => [n.id, []]));
  for (const e of map.edges) {
    if (!allowed(e.kind, mode) || closed.has(e.from) || closed.has(e.to)) continue;
    const a = byId.get(e.from)!;
    const b = byId.get(e.to)!;
    const lengthM = e.lengthM ?? Math.hypot(b.x - a.x, b.y - a.y);
    out.get(a.id)!.push({ from: a.id, to: b.id, kind: e.kind, lengthM });
    if (!e.oneWay) out.get(b.id)!.push({ from: b.id, to: a.id, kind: e.kind, lengthM });
  }

  const dist = new Map<string, number>([[start.id, 0]]);
  const via = new Map<string, RouteLeg>();
  const done = new Set<string>();
  for (;;) {
    let current: string | null = null;
    for (const [id, d] of dist) {
      if (!done.has(id) && (current === null || d < dist.get(current)!)) current = id;
    }
    if (current === null) return { ok: false, reason: "unreachable", askStaff };
    if (current === goal.id) break;
    done.add(current);
    for (const leg of out.get(current)!) {
      const d = dist.get(current)! + leg.lengthM;
      const known = dist.get(leg.to);
      if (known === undefined || d < known) {
        dist.set(leg.to, d);
        via.set(leg.to, leg);
      }
    }
  }

  const legs: RouteLeg[] = [];
  for (let at = goal.id; at !== start.id; ) {
    const leg = via.get(at)!;
    legs.unshift(leg);
    at = leg.from;
  }
  const nodes = [start, ...legs.map((l) => byId.get(l.to)!)];
  let floorsChanged = 0;
  for (let i = 1; i < nodes.length; i++) if (nodes[i].floor !== nodes[i - 1].floor) floorsChanged++;
  return { ok: true, mode, nodes, legs, lengthM: dist.get(goal.id)!, floorsChanged };
}

/** The node whose "You are here" sign carries this QR payload, or null. */
export function nodeForSign(map: VenueMap, code: string): MapNode | null {
  return map.nodes.find((n) => n.signCode === code) ?? null;
}

function labelled(map: VenueMap, kind: NodeKind): MapNode[] {
  return map.nodes.filter((n) => n.kind === kind).sort((a, b) => a.label!.localeCompare(b.label!));
}

/** Places a person can pick (the place panel), sorted by label. Never includes shops. */
export function placesOf(map: VenueMap): MapNode[] {
  return labelled(map, "place");
}

/** Store entrances, sorted by label: routed to from a store answer ("Take me there"). */
export function shopsOf(map: VenueMap): MapNode[] {
  return labelled(map, "shop");
}

/** The closest node on this floor to a plan point (skipping closed nodes), or null. */
export function nearestNode(map: VenueMap, floor: number, p: { x: number; y: number }, closed: ReadonlySet<string> = new Set()): MapNode | null {
  let best: MapNode | null = null;
  let bestD = Infinity;
  for (const n of map.nodes) {
    if (n.floor !== floor || closed.has(n.id)) continue;
    const d = Math.hypot(n.x - p.x, n.y - p.y);
    if (d < bestD) {
      best = n;
      bestD = d;
    }
  }
  return best;
}
