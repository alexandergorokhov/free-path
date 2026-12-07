// Owns: which furniture models dress each storefront of the preview mall mock-up and where (plan metres): a theme per box (its venue store's category, or the place's name), then rows along the back wall, the side walls and the middle, kept inside the box, apart from each other and clear of the doorway; and benches, plants and bins along the walking corridors (clear of the middle, the doors and the junctions).  Talks to: MallLayout, PlanFrame (PlanXY type), VenueTypes (Venue type).  Must not: touch Lens types or globals, load models, or be drawn on Specs.
import { MallBox, MallFloor } from "./MallLayout";
import { PlanXY } from "./PlanFrame";
import { Venue } from "./VenueTypes";

export interface MallProp {
  /** Unique: box id + slot. */
  id: string;
  boxId: string;
  /** Model key = prefab name (Kenney CC0 models, see Assets/models/CREDITS.md). */
  model: string;
  /** Plan point of the prop's footprint centre, on the floor. */
  at: PlanXY;
  /** Unit plan vector the prop's front faces (toward the door). */
  facing: PlanXY;
  /** Longest horizontal side once fitted (m). */
  sizeM: number;
}

/** Nothing stands within this of the door, straight in front of it (m). */
const DOOR_CLEAR_M = 0.8;
/** Gap to the walls (m). */
const WALL_GAP_M = 0.05;
/** Props may overlap this much (their footprints are smaller than their longest side) (m). */
const OVERLAP_M = 0.25;
/** No room for furniture in a box shallower than this (wall-mounted fronts) (m). */
const MIN_DEPTH_M = 1.5;

type Slot = { model: string; sizeM: number; max: number };
interface Recipe {
  back: Slot[];
  sides: Slot[];
  centre: Slot[];
}
const s = (model: string, sizeM: number, max = 99): Slot => ({ model, sizeM, max });
/** The Kenney chair is 0.2 m wide, 0.47 m tall: fitted 0.3 m wide it stands 0.7 m (0.45 m made it 1.06 m, a giant beside the 0.37 m table). */
const CHAIR_M = 0.3;
/** Kenney's "bench" is a chair-shaped seat, 0.4 m wide, 0.47 m tall: 0.7 m wide stands 0.82 m (1.2 m made it 1.41 m, the giant in the corridor). */
export const BENCH_M = 0.7;
const LOW_SHELF = s("bookcaseOpenLow", 0.9, 5);
const SIDE_SHELF = s("bookcaseOpenLow", 0.9, 2);
const RECIPES: Record<string, Recipe> = {
  books: { back: [s("bookcaseOpen", 1.0, 5)], sides: [SIDE_SHELF], centre: [s("bookcaseOpenLow", 0.9, 1)] },
  convenience: { back: [s("kitchenFridgeLarge", 0.9, 5)], sides: [SIDE_SHELF], centre: [s("bookcaseOpenLow", 0.9, 2)] },
  electronics: { back: [s("bookcaseClosedWide", 1.4, 3)], sides: [s("speaker", 0.4, 2)], centre: [s("televisionModern", 0.9, 2), s("desk", 1.2, 1)] },
  food: { back: [s("kitchenBar", 1.0, 3), s("kitchenFridgeSmall", 0.6, 1)], sides: [s("chair", CHAIR_M, 2)], centre: [s("tableRound", 0.8, 2)] },
  cafe: { back: [s("kitchenBar", 1.0, 3), s("kitchenFridgeSmall", 0.6, 1)], sides: [s("stoolBar", 0.4, 2)], centre: [s("tableRound", 0.8, 1), s("chair", CHAIR_M, 1), s("tableRound", 0.8, 1), s("chair", CHAIR_M, 1)] },
  clothing: { back: [LOW_SHELF], sides: [s("coatRackStanding", 0.5, 2)], centre: [s("coatRackStanding", 0.5, 3)] },
  outdoor: { back: [LOW_SHELF], sides: [s("coatRackStanding", 0.5, 2)], centre: [s("coatRackStanding", 0.5, 2), s("cardboardBoxClosed", 0.5, 1)] },
  shoes: { back: [LOW_SHELF], sides: [s("stoolBar", 0.4, 2)], centre: [s("bench", BENCH_M, 1)] },
  toys: { back: [LOW_SHELF], sides: [s("cardboardBoxClosed", 0.5, 2)], centre: [s("cardboardBoxClosed", 0.5, 3)] },
  beauty: { back: [LOW_SHELF], sides: [s("plantSmall1", 0.4, 2)], centre: [s("desk", 1.2, 1)] },
  "home and garden": { back: [s("pottedPlant", 0.5, 6)], sides: [s("plantSmall1", 0.4, 4)], centre: [s("pottedPlant", 0.5, 3)] },
  general: { back: [s("bookcaseOpen", 1.0, 5)], sides: [], centre: [s("bookcaseOpenLow", 0.9, 2)] },
};

/** The look of a box: its venue store's category for a shop, the place's name for a place; lifts, the desk and restrooms get none. */
export function themeFor(b: MallBox, venue: Venue | null): string {
  if (b.kind === "lift" || b.kind === "desk") return "none";
  if (b.kind === "place") {
    const name = b.label.toLowerCase();
    if (/coffee|caf[eé]/.test(name)) return "cafe";
    if (/restroom|toilet|wc/.test(name)) return "none";
    return "general";
  }
  const store = venue?.stores.find((x) => x.entranceNode === b.id);
  return store !== undefined && RECIPES[store.category] !== undefined ? store.category : "general";
}

/** Fill `count` slots of `size` across a span, centred. */
function across(span: number, size: number, max: number): number[] {
  const n = Math.max(0, Math.min(max, Math.floor((span + 1e-9) / size)));
  return Array.from({ length: n }, (_, i) => (i - (n - 1) / 2) * size);
}

/** Furniture for every box on the floor; `theme` names each box's recipe ("none" = empty). */
export function mallProps(f: MallFloor, theme: (b: MallBox) => string): MallProp[] {
  const out: MallProp[] = [];
  for (const b of f.boxes) {
    const recipe = RECIPES[theme(b)];
    if (recipe === undefined || b.depthM < MIN_DEPTH_M) continue;
    const inward = { x: -b.facing.x, y: -b.facing.y };
    const side = { x: -inward.y, y: inward.x };
    const W = b.widthM;
    const D = b.depthM;
    const mine: { u: number; v: number; slot: Slot }[] = [];
    const fits = (u: number, v: number, size: number) =>
      Math.abs(u) + size / 2 <= W / 2 + 1e-9 &&
      v - size / 2 >= -1e-9 &&
      v + size / 2 <= D + 1e-9 &&
      (Math.abs(u) > DOOR_CLEAR_M || v - size / 2 > DOOR_CLEAR_M) &&
      mine.every((m) => Math.hypot(m.u - u, m.v - v) + 1e-9 >= (m.slot.sizeM + size) / 2 - OVERLAP_M);
    const used = new Map<Slot, number>();
    const put = (u: number, v: number, slot: Slot) => {
      const n = used.get(slot) ?? 0;
      if (n >= slot.max || !fits(u, v, slot.sizeM)) return;
      mine.push({ u, v, slot });
      used.set(slot, n + 1);
    };

    // Back wall: the first slot fills it; the rest go in whatever room is left.
    for (const slot of recipe.back) {
      const v = D - slot.sizeM / 2 - WALL_GAP_M;
      for (const u of across(W - 2 * WALL_GAP_M, slot.sizeM, slot.max)) put(u, v, slot);
      const edge = W / 2 - slot.sizeM / 2 - WALL_GAP_M;
      for (const u of [edge, -edge]) put(u, v, slot);
    }
    // Side walls, from the front of the store back.
    for (const slot of recipe.sides) {
      const edge = W / 2 - slot.sizeM / 2 - WALL_GAP_M;
      for (let v = DOOR_CLEAR_M + slot.sizeM / 2 + 0.2; v + slot.sizeM / 2 <= D; v += slot.sizeM + 0.1) for (const u of [edge, -edge]) put(u, v, slot);
    }
    // The middle: one row, spread across.
    // Each centre slot object is one table / rack; repeats are spread along the row.
    const centre = recipe.centre.flatMap((slot) => Array.from({ length: slot.max }, () => ({ ...slot, max: 1 })));
    const vMid = Math.max(DOOR_CLEAR_M + 0.5, D * 0.45);
    const step = W / (centre.length + 1);
    centre.forEach((slot, i) => put(-W / 2 + step * (i + 1), vMid, slot));

    mine.forEach((m, i) =>
      out.push({
        id: `${b.id}#${i}`,
        boxId: b.id,
        model: m.slot.model,
        at: { x: b.door.x + side.x * m.u + inward.x * m.v, y: b.door.y + side.y * m.u + inward.y * m.v },
        facing: { x: b.facing.x, y: b.facing.y },
        sizeM: m.slot.sizeM,
      }),
    );
  }
  return out;
}

/** Corridor furniture stands this far from the corridor's middle line (m): clear of the route and Pip, inside the 3 m corridor. */
export const CORRIDOR_SIDE_M = 1.2;
/** First spot this far from each corridor end (the junctions), then one every step (m). */
const CORRIDOR_END_M = 2;
const CORRIDOR_STEP_M = 3.5;
/** No furniture this close to a door (m). */
const CORRIDOR_DOOR_CLEAR_M = 2;
const CORRIDOR_MIN_M = 6;
/** Nothing this close to a junction's centre (m): the entrance, where you start, stays open. */
const CORRIDOR_JUNCTION_CLEAR_M = 3;
const CORRIDOR_SET: Slot[] = [s("bench", BENCH_M), s("plantSmall1", 0.5), s("bench", BENCH_M), s("trashcan", 0.4)];

/** Benches, plants and bins along each walking corridor of the floor, alternating sides, facing the middle. */
export function corridorProps(f: MallFloor): MallProp[] {
  const out: MallProp[] = [];
  const mid = (p: PlanXY, q: PlanXY): PlanXY => ({ x: (p.x + q.x) / 2, y: (p.y + q.y) / 2 });
  const d = (p: PlanXY, q: PlanXY) => Math.hypot(q.x - p.x, q.y - p.y);
  const inside = (p: PlanXY, q: MallBox["corners"]) => {
    let sign = 0;
    for (let i = 0; i < 4; i++) {
      const a = q[i];
      const c = q[(i + 1) % 4];
      const k = Math.sign((c.x - a.x) * (p.y - a.y) - (c.y - a.y) * (p.x - a.x));
      if (k === 0) continue;
      if (sign === 0) sign = k;
      else if (k !== sign) return false;
    }
    return true;
  };
  const centreOf = (c: MallBox["corners"]): [PlanXY, PlanXY] => (d(c[0], c[1]) >= d(c[1], c[2]) ? [mid(c[3], c[0]), mid(c[1], c[2])] : [mid(c[0], c[1]), mid(c[2], c[3])]);
  const segDist = (p: PlanXY, a: PlanXY, b: PlanXY) => {
    const l2 = (b.x - a.x) ** 2 + (b.y - a.y) ** 2;
    const t = l2 === 0 ? 0 : Math.max(0, Math.min(1, ((p.x - a.x) * (b.x - a.x) + (p.y - a.y) * (b.y - a.y)) / l2));
    return Math.hypot(p.x - (a.x + (b.x - a.x) * t), p.y - (a.y + (b.y - a.y) * t));
  };
  const centres = f.strips.map((strip) => {
    const [a, b] = centreOf(strip.corners);
    return { strip, a, b };
  });
  for (const st of f.strips) {
    if (st.kind !== "walk") continue;
    const c = st.corners;
    const longFirst = d(c[0], c[1]) >= d(c[1], c[2]);
    const a = longFirst ? mid(c[3], c[0]) : mid(c[0], c[1]);
    const b = longFirst ? mid(c[1], c[2]) : mid(c[2], c[3]);
    const L = d(a, b);
    if (L < CORRIDOR_MIN_M) continue;
    const dir = { x: (b.x - a.x) / L, y: (b.y - a.y) / L };
    const n = { x: -dir.y, y: dir.x };
    let k = 0;
    for (let t = CORRIDOR_END_M, i = 0; t <= L - CORRIDOR_END_M + 1e-9; t += CORRIDOR_STEP_M, i++) {
      const side = i % 2 === 0 ? 1 : -1;
      const at = { x: a.x + dir.x * t + n.x * side * CORRIDOR_SIDE_M, y: a.y + dir.y * t + n.y * side * CORRIDOR_SIDE_M };
      if (f.boxes.some((bx) => d(at, bx.door) < CORRIDOR_DOOR_CLEAR_M || inside(at, bx.corners))) continue;
      // Not on another corridor's middle (where its route runs) or on a junction.
      if (centres.some((cl) => cl.strip !== st && segDist(at, cl.a, cl.b) < CORRIDOR_SIDE_M - 1e-9)) continue;
      if (f.pads.some((p) => inside(at, p.corners) || d(at, mid(p.corners[0], p.corners[2])) < CORRIDOR_JUNCTION_CLEAR_M)) continue;
      const slot = CORRIDOR_SET[k % CORRIDOR_SET.length];
      out.push({ id: `corridor:${st.from}-${st.to}#${k}`, boxId: "corridor", model: slot.model, at, facing: { x: -n.x * side, y: -n.y * side }, sizeM: slot.sizeM });
      k++;
    }
  }
  return out;
}
