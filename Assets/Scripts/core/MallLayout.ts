// Owns: the preview-only mall mock-up for one floor, in plan metres: corridor strips along the map edges, pads where corridors meet, storefront / lift (with the floors it goes to) / desk boxes set behind their door nodes (never blocking another corridor or each other), and short stair / escalator markers.  Talks to: MapTypes, PlanFrame (PlanXY type).  Must not: touch Lens types or globals, change the map or routes, or be drawn on Specs (the real mall is there).
import { EdgeKind, MapNode, VenueMap } from "./MapTypes";
import { PlanXY } from "./PlanFrame";

export type Quad4 = [PlanXY, PlanXY, PlanXY, PlanXY];

/** Corridor width (m). */
export const CORRIDOR_M = 3;
/** Stair / escalator markers are at most this long (m). */
export const FLIGHT_MAX_M = 6;
/** Gap between a corridor end and a storefront (m). */
const GAP_M = 0.1;
/** Extra floor around everything (m): room for the scenery shopfronts along the walls (MallFronts). */
const PLATE_MARGIN_M = 2.5;
const EPS = 1e-9;

export type BoxKind = "store" | "place" | "lift" | "desk";
export interface MallBox {
  /** The map node (the door). */
  id: string;
  kind: BoxKind;
  label: string;
  /** Footprint: front-left, front-right, back-right, back-left. */
  corners: Quad4;
  widthM: number;
  depthM: number;
  heightM: number;
  /** Middle of the front face, on the corridor. */
  door: PlanXY;
  /** Unit vector out of the front face, toward the corridor. */
  facing: PlanXY;
  /** Lifts only: the floors this lift goes to from here, lowest first. */
  toFloors?: number[];
}
export interface MallStrip {
  from: string;
  to: string;
  kind: EdgeKind;
  corners: Quad4;
}
export interface MallPad {
  id: string;
  corners: Quad4;
}
export interface MallFlight {
  from: string;
  to: string;
  kind: "stairs" | "escalator";
  start: PlanXY;
  end: PlanXY;
  dir: "up" | "down";
}
export interface MallFloor {
  floor: number;
  /** Axis-aligned floor plate: low corner first, high corner third. */
  plate: Quad4;
  strips: MallStrip[];
  pads: MallPad[];
  boxes: MallBox[];
  flights: MallFlight[];
}

interface Size {
  w: number;
  d: number;
  h: number;
}
const SIZES: Record<BoxKind, Size[]> = {
  store: [
    { w: 6, d: 5, h: 3.2 },
    { w: 5, d: 4, h: 3.2 },
    { w: 4, d: 3.5, h: 3.2 },
    { w: 3, d: 3, h: 3.2 },
    { w: 3, d: 2, h: 3.2 },
    { w: 2.4, d: 0.4, h: 3 },
  ],
  place: [
    { w: 5, d: 4, h: 3.2 },
    { w: 4, d: 3.5, h: 3.2 },
    { w: 3, d: 3, h: 3.2 },
    { w: 3, d: 2, h: 3.2 },
    { w: 2.4, d: 0.4, h: 3 },
  ],
  lift: [
    { w: 2.6, d: 2.4, h: 3.4 },
    { w: 2.2, d: 2, h: 3.4 },
    { w: 2, d: 0.4, h: 3.4 },
  ],
  desk: [
    { w: 2.4, d: 1.2, h: 1.1 },
    { w: 1.6, d: 0.9, h: 1.1 },
  ],
};
const BOX_KIND: Partial<Record<MapNode["kind"], BoxKind>> = { shop: "store", place: "place", lift: "lift", staff: "desk" };

const sub = (a: PlanXY, b: PlanXY): PlanXY => ({ x: a.x - b.x, y: a.y - b.y });
const add = (a: PlanXY, b: PlanXY, k = 1): PlanXY => ({ x: a.x + b.x * k, y: a.y + b.y * k });
const dot = (a: PlanXY, b: PlanXY) => a.x * b.x + a.y * b.y;
const cross = (a: PlanXY, b: PlanXY) => a.x * b.y - a.y * b.x;
const len = (a: PlanXY) => Math.hypot(a.x, a.y);
const unit = (a: PlanXY): PlanXY => {
  const l = len(a);
  return l < EPS ? { x: 0, y: 0 } : { x: a.x / l, y: a.y / l };
};
/** 90 degrees counter-clockwise. */
const perp = (a: PlanXY): PlanXY => ({ x: -a.y, y: a.x });
const xy = (p: PlanXY): PlanXY => ({ x: p.x, y: p.y });

/** True when two convex quads share area (touching edges do not count). */
export function quadsOverlap(a: Quad4, b: Quad4): boolean {
  for (const q of [a, b]) {
    for (let i = 0; i < 4; i++) {
      const axis = perp(sub(q[(i + 1) % 4], q[i]));
      const pa = a.map((p) => dot(p, axis));
      const pb = b.map((p) => dot(p, axis));
      if (Math.min(Math.max(...pa), Math.max(...pb)) - Math.max(Math.min(...pa), Math.min(...pb)) <= 1e-7) return false;
    }
  }
  return true;
}

function pointSegment(p: PlanXY, a: PlanXY, b: PlanXY): number {
  const ab = sub(b, a);
  const l2 = dot(ab, ab);
  const t = l2 < EPS ? 0 : Math.max(0, Math.min(1, dot(sub(p, a), ab) / l2));
  return len(sub(p, add(a, ab, t)));
}

function segmentsCross(a: PlanXY, b: PlanXY, c: PlanXY, d: PlanXY): boolean {
  const d1 = cross(sub(b, a), sub(c, a));
  const d2 = cross(sub(b, a), sub(d, a));
  const d3 = cross(sub(d, c), sub(a, c));
  const d4 = cross(sub(d, c), sub(b, c));
  return d1 * d2 < 0 && d3 * d4 < 0;
}

function insideQuad(p: PlanXY, q: Quad4): boolean {
  let pos = 0;
  let neg = 0;
  for (let i = 0; i < 4; i++) {
    const c = cross(sub(q[(i + 1) % 4], q[i]), sub(p, q[i]));
    if (c > EPS) pos++;
    else if (c < -EPS) neg++;
  }
  return pos === 0 || neg === 0;
}

/** Shortest distance from segment a-b to a convex quad (0 when they touch or cross). */
export function segmentQuadDistance(a: PlanXY, b: PlanXY, q: Quad4): number {
  if (insideQuad(a, q) || insideQuad(b, q)) return 0;
  let best = Infinity;
  for (let i = 0; i < 4; i++) {
    const c = q[i];
    const d = q[(i + 1) % 4];
    if (segmentsCross(a, b, c, d)) return 0;
    best = Math.min(best, pointSegment(a, c, d), pointSegment(b, c, d), pointSegment(c, a, b), pointSegment(d, a, b));
  }
  return best;
}

function stripQuad(a: PlanXY, b: PlanXY, widthM: number): Quad4 {
  const p = perp(unit(sub(b, a)));
  const h = widthM / 2;
  return [add(a, p, -h), add(a, p, h), add(b, p, h), add(b, p, -h)];
}

function boxQuad(front: PlanXY, dir: PlanXY, s: Size): Quad4 {
  const t = perp(dir);
  const fl = add(front, t, -s.w / 2);
  const fr = add(front, t, s.w / 2);
  return [fl, fr, add(fr, dir, s.d), add(fl, dir, s.d)];
}

/** The mock-up for `floor`: same map and floor always give the same shapes. */
/** The floors a lift goes to from `id` (lift edges out of it, and into it unless one-way), lowest first. */
function liftFloors(map: VenueMap, byId: Map<string, MapNode>, id: string): number[] {
  const floors = new Set<number>();
  for (const ed of map.edges) {
    if (ed.kind !== "lift") continue;
    if (ed.from === id) floors.add(byId.get(ed.to)!.floor);
    else if (ed.to === id && !ed.oneWay) floors.add(byId.get(ed.from)!.floor);
  }
  return [...floors].sort((a, b) => a - b);
}

export function mallLayout(map: VenueMap, floor: number): MallFloor {
  const byId = new Map(map.nodes.map((x) => [x.id, x]));
  const here = (id: string) => byId.get(id)?.floor === floor;

  const strips: MallStrip[] = [];
  const flights: MallFlight[] = [];
  for (const ed of map.edges) {
    const a = byId.get(ed.from)!;
    const b = byId.get(ed.to)!;
    if (here(ed.from) && here(ed.to)) {
      strips.push({ from: ed.from, to: ed.to, kind: ed.kind, corners: stripQuad(a, b, CORRIDOR_M) });
    } else if ((ed.kind === "stairs" || ed.kind === "escalator") && (here(ed.from) || here(ed.to))) {
      const [me, other] = here(ed.from) ? [a, b] : [b, a];
      const v = sub(other, me);
      const l = Math.min(len(v), FLIGHT_MAX_M);
      flights.push({
        from: me.id,
        to: other.id,
        kind: ed.kind,
        start: xy(me),
        end: add(xy(me), unit(v), l),
        dir: other.floor > me.floor ? "up" : "down",
      });
    }
  }

  const degree = new Map<string, number>();
  for (const s of strips) for (const id of [s.from, s.to]) degree.set(id, (degree.get(id) ?? 0) + 1);
  const h = CORRIDOR_M / 2;
  const pads: MallPad[] = map.nodes
    .filter((x) => (degree.get(x.id) ?? 0) >= 2)
    .map((x) => ({ id: x.id, corners: [{ x: x.x - h, y: x.y - h }, { x: x.x + h, y: x.y - h }, { x: x.x + h, y: x.y + h }, { x: x.x - h, y: x.y + h }] }));

  const boxes: MallBox[] = [];
  for (const node of map.nodes) {
    const kind = BOX_KIND[node.kind];
    if (node.floor !== floor || kind === undefined) continue;
    const mine = strips.filter((s) => s.from === node.id || s.to === node.id);
    const others = strips.filter((s) => s.from !== node.id && s.to !== node.id);
    let toward: PlanXY = { x: 0, y: 0 };
    for (const s of mine) toward = add(toward, unit(sub(byId.get(s.from === node.id ? s.to : s.from)!, node)));
    const away = len(toward) < 1e-6 ? (mine.length > 0 ? perp(unit(sub(byId.get(mine[0].to)!, byId.get(mine[0].from)!))) : { x: 0, y: 1 }) : unit({ x: -toward.x, y: -toward.y });
    const dirs = [away, { x: away.y, y: -away.x }, perp(away)];
    const fits = (q: Quad4) =>
      mine.every((s) => !quadsOverlap(q, s.corners)) &&
      others.every((s) => segmentQuadDistance(byId.get(s.from)!, byId.get(s.to)!, q) >= h) &&
      flights.every((f) => segmentQuadDistance(f.start, f.end, q) >= h) &&
      boxes.every((b) => !quadsOverlap(q, b.corners));
    let placed: MallBox | null = null;
    search: for (const s of SIZES[kind])
      for (const dir of dirs)
        for (const off of [GAP_M, h + GAP_M]) {
          const front = add(xy(node), dir, off);
          const q = boxQuad(front, dir, s);
          if (!fits(q)) continue;
          placed = { id: node.id, kind, label: node.label ?? node.id, corners: q, widthM: s.w, depthM: s.d, heightM: s.h, door: front, facing: { x: -dir.x + 0, y: -dir.y + 0 } };
          if (kind === "lift") placed.toFloors = liftFloors(map, byId, node.id);
          break search;
        }
    if (placed !== null) boxes.push(placed);
  }

  const all: PlanXY[] = [
    ...strips.flatMap((s) => s.corners),
    ...pads.flatMap((p) => p.corners),
    ...boxes.flatMap((b) => b.corners),
    ...flights.flatMap((f) => [f.start, f.end]),
  ];
  let plate: Quad4 = [{ x: 0, y: 0 }, { x: 0, y: 0 }, { x: 0, y: 0 }, { x: 0, y: 0 }];
  if (all.length > 0) {
    const lo = { x: Math.min(...all.map((p) => p.x)) - PLATE_MARGIN_M, y: Math.min(...all.map((p) => p.y)) - PLATE_MARGIN_M };
    const hi = { x: Math.max(...all.map((p) => p.x)) + PLATE_MARGIN_M, y: Math.max(...all.map((p) => p.y)) + PLATE_MARGIN_M };
    plate = [lo, { x: hi.x, y: lo.y }, hi, { x: lo.x, y: hi.y }];
  }
  return { floor, plate, strips, pads, boxes, flights };
}
