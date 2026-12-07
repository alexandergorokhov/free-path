// Owns: turning one MallLayout floor into flat and upright faces (outer walls ringing the plate, a ceiling, light strips over the corridors; storefronts with glass windows either side of an open doorway, a base under each window, an awning, goods on display and a back wall in the shop's colour; the restroom a closed front with a door) (plan metres x/y plus height h in metres) with a tone each (box faces also carry their box id), and the name signs above the store doors (a lift's says it is a lift and where it goes), for the preview-only mall mock-up.  Talks to: MallLayout, PlanFrame (PlanXY type).  Must not: touch Lens types or globals, pick colours, change the layout, or be drawn on Specs.
import { BoxKind, MallBox, MallFloor, Quad4 } from "./MallLayout";
import { PlanXY } from "./PlanFrame";

/** Height of the sign band over a storefront (m). */
export const FASCIA_M = 0.7;
/** Width of the pillars at each end of an open storefront (m). */
export const PILLAR_M = 0.25;
/** Solid base under a shop window (m). */
export const RISER_M = 0.35;
/** Open doorway in the middle of a storefront (m); narrower on a narrow front. */
export const DOORWAY_M = 1.4;
/** An awning sticks out this far over the corridor (m). */
export const AWNING_M = 0.7;
const AWNING_DROP_M = 0.35;
/** Its low edge stays above head height (m). */
const AWNING_MIN_H = 2.1;
/** No window narrower than this (m); the doorway gives way first, down to MIN_DOORWAY_M. */
const MIN_WINDOW_M = 0.3;
const MIN_DOORWAY_M = 0.9;
/** Goods on display: this far behind the glass, this deep and wide, in a box at least this deep (m). */
const DISPLAY_IN_M = 0.35;
const GOODS_D = 0.3;
const GOODS_W = 0.35;
const GOODS_SLOT_M = 0.6;
const GOODS_MAX = 3;
const GOODS_H = [0.5, 0.75, 0.6];
const DISPLAY_MIN_DEPTH_M = 1;
/** Restroom door: height, and this far in front of the wall (m). */
const DOOR_H = 2.1;
const DOOR_OUT_M = 0.01;
/** Corridor light strips: width, under the ceiling by, kept back from the strip ends by (m). */
const LIGHT_W = 0.4;
const LIGHT_DROP_M = 0.05;
const LIGHT_END_M = 0.5;
/** Outer walls around the floor plate: tall enough to close the view from inside (m), under the 4 m mock-up height. */
export const OUTER_WALL_M = 3.6;
/** Flat layers, all under the route thread (2 cm). */
const PLATE_H = 0.003;
const CORRIDOR_H = 0.01;
const FLIGHT_H = 0.015;
/** Width of a stair / escalator marker (m). */
const FLIGHT_W = 1.6;
/** Signs sit this far in front of their face (m). */
const SIGN_OUT_M = 0.03;
/** Desk sign: this far over the counter (m). */
const DESK_SIGN_RISE_M = 0.6;

export type Tone =
  | "plate"
  | "outer"
  | "ceiling"
  | "light"
  | "corridor"
  | "stairs"
  | "ramp"
  | "flight"
  | "wall"
  | "backwall"
  | "roof"
  | "fascia"
  | "glass"
  | "trim"
  | "awning"
  | "goods"
  | "door"
  | "lift"
  | "desk";
export interface P3 {
  x: number;
  y: number;
  /** Height above the floor (m). */
  h: number;
}
export interface Face {
  tone: Tone;
  pts: [P3, P3, P3, P3];
  /** The storefront, lift or desk this face belongs to (none for floors, corridors and flights). */
  boxId?: string;
}
export interface MallSign {
  id: string;
  label: string;
  kind: BoxKind;
  at: P3;
  /** Unit plan vector the sign faces (out to the corridor). */
  facing: PlanXY;
}
export interface MallMesh {
  faces: Face[];
  signs: MallSign[];
}

const at = (p: PlanXY, h: number): P3 => ({ x: p.x, y: p.y, h });
const flat = (q: Quad4, h: number, tone: Tone): Face => ({ tone, pts: [at(q[0], h), at(q[1], h), at(q[2], h), at(q[3], h)] });
const upright = (a: PlanXY, b: PlanXY, h0: number, h1: number, tone: Tone): Face => ({ tone, pts: [at(a, h0), at(b, h0), at(b, h1), at(a, h1)] });
const along = (a: PlanXY, b: PlanXY, m: number): PlanXY => {
  const l = Math.hypot(b.x - a.x, b.y - a.y);
  return { x: a.x + ((b.x - a.x) / l) * m, y: a.y + ((b.y - a.y) / l) * m };
};

function flightQuad(s: PlanXY, e: PlanXY): Quad4 {
  const l = Math.hypot(e.x - s.x, e.y - s.y);
  const n = { x: (-(e.y - s.y) / l) * (FLIGHT_W / 2), y: ((e.x - s.x) / l) * (FLIGHT_W / 2) };
  return [
    { x: s.x - n.x, y: s.y - n.y },
    { x: s.x + n.x, y: s.y + n.y },
    { x: e.x + n.x, y: e.y + n.y },
    { x: e.x - n.x, y: e.y - n.y },
  ];
}

function boxFaces(b: MallBox): Face[] {
  return shellFaces(b).map((f) => ({ ...f, boxId: b.id }));
}

const isRestroom = (b: MallBox) => b.kind === "place" && /restroom|toilet|\bwc\b/i.test(b.label);

/** A closed box (sides, back, top) with `top` faces of one tone. */
function block(c: Quad4, h0: number, h1: number, tone: Tone): Face[] {
  const [a, b, d, e] = c;
  return [upright(a, b, h0, h1, tone), upright(b, d, h0, h1, tone), upright(d, e, h0, h1, tone), upright(e, a, h0, h1, tone), flat(c, h1, tone)];
}

function shellFaces(b: MallBox): Face[] {
  const [fl, fr, br, bl] = b.corners;
  const H = b.heightM;
  if (b.kind === "desk") return block(b.corners, 0, H, "desk");
  if (b.kind === "lift") return [upright(bl, br, 0, H, "wall"), upright(fl, bl, 0, H, "wall"), upright(fr, br, 0, H, "wall"), flat(b.corners, H, "roof"), upright(fl, fr, 0, H, "lift")];
  const low = H - FASCIA_M;
  const W = b.widthM;
  const out = b.facing;
  const shell = [upright(bl, br, 0, H, "backwall"), upright(fl, bl, 0, H, "wall"), upright(fr, br, 0, H, "wall"), flat(b.corners, H, "roof"), upright(fl, fr, low, H, "fascia")];
  // Along the front from fl: pillar | window | doorway | window | pillar.
  const door = Math.max(MIN_DOORWAY_M, Math.min(DOORWAY_M, W - 2 * PILLAR_M - 2 * MIN_WINDOW_M));
  const d0 = (W - door) / 2;
  const d1 = d0 + door;
  const at0 = (m: number) => along(fl, fr, m);
  if (isRestroom(b)) {
    const shift = (p: PlanXY): PlanXY => ({ x: p.x + out.x * DOOR_OUT_M, y: p.y + out.y * DOOR_OUT_M });
    const top = Math.min(DOOR_H, low);
    const rest = [upright(fl, at0(d0), 0, low, "wall"), upright(at0(d1), fr, 0, low, "wall"), upright(shift(at0(d0)), shift(at0(d1)), 0, top, "door")];
    // Close the band over the door up to the sign.
    if (top < low) rest.push(upright(at0(d0), at0(d1), top, low, "wall"));
    return [...shell, ...rest];
  }
  const faces = [...shell, upright(fl, at0(PILLAR_M), 0, low, "wall"), upright(at0(W - PILLAR_M), fr, 0, low, "wall")];
  const windows: [number, number][] = [
    [PILLAR_M, d0],
    [d1, W - PILLAR_M],
  ];
  for (const [u0, u1] of windows) {
    if (u1 - u0 < MIN_WINDOW_M - 1e-9) {
      // No room for a window: wall up to the doorway.
      if (u1 > u0) faces.push(upright(at0(u0), at0(u1), 0, low, "wall"));
      continue;
    }
    faces.push(upright(at0(u0), at0(u1), 0, RISER_M, "trim"), upright(at0(u0), at0(u1), RISER_M, low, "glass"));
    if (b.depthM >= DISPLAY_MIN_DEPTH_M) faces.push(...goods(b, u0, u1, low));
  }
  const drop = Math.max(0, Math.min(AWNING_DROP_M, low - AWNING_MIN_H));
  const o = (p: PlanXY): PlanXY => ({ x: p.x + out.x * AWNING_M, y: p.y + out.y * AWNING_M });
  faces.push({ tone: "awning", pts: [at(fl, low), at(fr, low), at(o(fr), low - drop), at(o(fl), low - drop)] });
  return faces;
}

/** Product blocks standing behind one shop window (front from u0 to u1 along fl→fr). */
function goods(b: MallBox, u0: number, u1: number, low: number): Face[] {
  const [fl, fr] = b.corners;
  const inward = { x: -b.facing.x, y: -b.facing.y };
  const n = Math.min(GOODS_MAX, Math.floor((u1 - u0 + 1e-9) / GOODS_SLOT_M));
  const out: Face[] = [];
  for (let i = 0; i < n; i++) {
    const mid = u0 + ((u1 - u0) * (i + 0.5)) / n;
    const a = along(fl, fr, mid - GOODS_W / 2);
    const c = along(fl, fr, mid + GOODS_W / 2);
    const back = (p: PlanXY, m: number): PlanXY => ({ x: p.x + inward.x * m, y: p.y + inward.y * m });
    const q: Quad4 = [back(a, DISPLAY_IN_M), back(c, DISPLAY_IN_M), back(c, DISPLAY_IN_M + GOODS_D), back(a, DISPLAY_IN_M + GOODS_D)];
    out.push(...block(q, 0, Math.min(GOODS_H[i % GOODS_H.length], low - 0.1), "goods"));
  }
  return out;
}

/** A light strip down the middle of a corridor strip, just under the ceiling, wound like the ceiling (sign `ceil` of its plan area) so it shows from below. */
function lightOf(c: Quad4, ceil: number): Face | null {
  const mid = (p: PlanXY, q: PlanXY): PlanXY => ({ x: (p.x + q.x) / 2, y: (p.y + q.y) / 2 });
  const d = (p: PlanXY, q: PlanXY) => Math.hypot(q.x - p.x, q.y - p.y);
  const longFirst = d(c[0], c[1]) >= d(c[1], c[2]);
  const a0 = longFirst ? mid(c[3], c[0]) : mid(c[0], c[1]);
  const b0 = longFirst ? mid(c[1], c[2]) : mid(c[2], c[3]);
  const L = d(a0, b0);
  if (L <= 2 * LIGHT_END_M) return null;
  const a = along(a0, b0, LIGHT_END_M);
  const b = along(b0, a0, LIGHT_END_M);
  const w = { x: (-(b.y - a.y) / d(a, b)) * (LIGHT_W / 2), y: ((b.x - a.x) / d(a, b)) * (LIGHT_W / 2) };
  let q: Quad4 = [
    { x: a.x - w.x, y: a.y - w.y },
    { x: b.x - w.x, y: b.y - w.y },
    { x: b.x + w.x, y: b.y + w.y },
    { x: a.x + w.x, y: a.y + w.y },
  ];
  const area = (r: Quad4) => (r[1].x - r[0].x) * (r[2].y - r[0].y) - (r[1].y - r[0].y) * (r[2].x - r[0].x);
  if (Math.sign(area(q)) !== ceil) q = [q[3], q[2], q[1], q[0]];
  return flat(q, OUTER_WALL_M - LIGHT_DROP_M, "light");
}

/** "Lift · to floor 2": a lift's sign names it as a lift (the shaft is see-through glass) and where it goes. */
function liftSign(b: MallBox): string {
  const name = /lift/i.test(b.label) ? b.label : `Lift ${b.label}`;
  const to = b.toFloors ?? [];
  if (to.length === 0) return name;
  return `${name} · to floor${to.length > 1 ? "s" : ""} ${to.join(", ")}`;
}

function signOf(b: MallBox): MallSign {
  const h = b.kind === "desk" ? b.heightM + DESK_SIGN_RISE_M : b.heightM - FASCIA_M / 2;
  return {
    id: b.id,
    label: b.kind === "lift" ? liftSign(b) : b.label,
    kind: b.kind,
    at: at({ x: b.door.x + b.facing.x * SIGN_OUT_M, y: b.door.y + b.facing.y * SIGN_OUT_M }, h),
    facing: b.facing,
  };
}

/** Faces and signs for one floor of the mock-up; `extra` are scenery shopfronts (MallFronts) built like its stores. */
export function mallMesh(f: MallFloor, extra: MallBox[] = []): MallMesh {
  const faces: Face[] = [flat(f.plate, PLATE_H, "plate")];
  const [lo, , hi] = f.plate;
  // Close the mock-up off: what lies beyond the plate is the empty preview room, not the mall.
  if (hi.x > lo.x && hi.y > lo.y) {
    for (let i = 0; i < 4; i++) faces.push(upright(f.plate[i], f.plate[(i + 1) % 4], 0, OUTER_WALL_M, "outer"));
    // Reverse order: wound the other way round from the floor, so a one-sided ceiling shows from below only.
    const [a, b, c, d] = f.plate;
    faces.push(flat([d, c, b, a], OUTER_WALL_M, "ceiling"));
  }
  for (const s of f.strips) faces.push(flat(s.corners, CORRIDOR_H, s.kind === "stairs" ? "stairs" : s.kind === "ramp" ? "ramp" : "corridor"));
  if (hi.x > lo.x && hi.y > lo.y) {
    const [a, b, , d] = f.plate;
    // The ceiling is the plate wound the other way round.
    const ceil = -Math.sign((b.x - a.x) * (d.y - a.y) - (b.y - a.y) * (d.x - a.x));
    for (const s of f.strips) {
      const l = s.kind === "walk" ? lightOf(s.corners, ceil) : null;
      if (l) faces.push(l);
    }
  }
  for (const p of f.pads) faces.push(flat(p.corners, CORRIDOR_H, "corridor"));
  for (const fl of f.flights) faces.push(flat(flightQuad(fl.start, fl.end), FLIGHT_H, "flight"));
  const boxes = [...f.boxes, ...extra];
  for (const b of boxes) faces.push(...boxFaces(b));
  return { faces, signs: boxes.map(signOf) };
}
