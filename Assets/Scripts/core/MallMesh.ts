// Owns: turning one MallLayout floor into flat and upright faces (outer walls ringing the plate and a ceiling included) (plan metres x/y plus height h in metres) with a tone each (box faces also carry their box id), and the name signs above the store doors, for the preview-only mall mock-up.  Talks to: MallLayout, PlanFrame (PlanXY type).  Must not: touch Lens types or globals, pick colours, change the layout, or be drawn on Specs.
import { BoxKind, MallBox, MallFloor, Quad4 } from "./MallLayout";
import { PlanXY } from "./PlanFrame";

/** Height of the sign band over a storefront (m). */
export const FASCIA_M = 0.7;
/** Width of the pillars at each end of an open storefront (m). */
export const PILLAR_M = 0.25;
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
/** Lift sign: this far under the shaft top (m). Desk sign: this far over the counter (m). */
const LIFT_SIGN_DROP_M = 0.3;
const DESK_SIGN_RISE_M = 0.6;

export type Tone = "plate" | "outer" | "ceiling" | "corridor" | "stairs" | "ramp" | "flight" | "wall" | "roof" | "fascia" | "lift" | "desk";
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

function shellFaces(b: MallBox): Face[] {
  const [fl, fr, br, bl] = b.corners;
  const H = b.heightM;
  if (b.kind === "desk") return [upright(fl, fr, 0, H, "desk"), upright(fr, br, 0, H, "desk"), upright(br, bl, 0, H, "desk"), upright(bl, fl, 0, H, "desk"), flat(b.corners, H, "desk")];
  const shell = [upright(bl, br, 0, H, "wall"), upright(fl, bl, 0, H, "wall"), upright(fr, br, 0, H, "wall"), flat(b.corners, H, "roof")];
  if (b.kind === "lift") return [...shell, upright(fl, fr, 0, H, "lift")];
  const low = H - FASCIA_M;
  return [...shell, upright(fl, fr, low, H, "fascia"), upright(fl, along(fl, fr, PILLAR_M), 0, low, "wall"), upright(along(fr, fl, PILLAR_M), fr, 0, low, "wall")];
}

function signOf(b: MallBox): MallSign {
  const h = b.kind === "desk" ? b.heightM + DESK_SIGN_RISE_M : b.kind === "lift" ? b.heightM - LIFT_SIGN_DROP_M : b.heightM - FASCIA_M / 2;
  return {
    id: b.id,
    label: b.label,
    kind: b.kind,
    at: at({ x: b.door.x + b.facing.x * SIGN_OUT_M, y: b.door.y + b.facing.y * SIGN_OUT_M }, h),
    facing: b.facing,
  };
}

/** Faces and signs for one floor of the mock-up. */
export function mallMesh(f: MallFloor): MallMesh {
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
  for (const p of f.pads) faces.push(flat(p.corners, CORRIDOR_H, "corridor"));
  for (const fl of f.flights) faces.push(flat(flightQuad(fl.start, fl.end), FLIGHT_H, "flight"));
  for (const b of f.boxes) faces.push(...boxFaces(b));
  return { faces, signs: f.boxes.map(signOf) };
}
