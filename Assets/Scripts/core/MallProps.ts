// Owns: which furniture models dress each storefront of the preview mall mock-up and where (plan metres): a theme per box (its venue store's category, or the place's name), then rows along the back wall, the side walls and the middle, kept inside the box, apart from each other and clear of the doorway.  Talks to: MallLayout, PlanFrame (PlanXY type), VenueTypes (Venue type).  Must not: touch Lens types or globals, load models, or be drawn on Specs.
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
const LOW_SHELF = s("bookcaseOpenLow", 0.9, 5);
const SIDE_SHELF = s("bookcaseOpenLow", 0.9, 2);
const RECIPES: Record<string, Recipe> = {
  books: { back: [s("bookcaseOpen", 1.0, 5)], sides: [SIDE_SHELF], centre: [s("bookcaseOpenLow", 0.9, 1)] },
  convenience: { back: [s("kitchenFridgeLarge", 0.9, 5)], sides: [SIDE_SHELF], centre: [s("bookcaseOpenLow", 0.9, 2)] },
  electronics: { back: [s("bookcaseClosedWide", 1.4, 3)], sides: [s("speaker", 0.4, 2)], centre: [s("televisionModern", 0.9, 2), s("desk", 1.2, 1)] },
  food: { back: [s("kitchenBar", 1.0, 3), s("kitchenFridgeSmall", 0.6, 1)], sides: [s("chair", 0.45, 2)], centre: [s("tableRound", 0.8, 2)] },
  cafe: { back: [s("kitchenBar", 1.0, 3), s("kitchenFridgeSmall", 0.6, 1)], sides: [s("stoolBar", 0.4, 2)], centre: [s("tableRound", 0.8, 1), s("chair", 0.45, 1), s("tableRound", 0.8, 1), s("chair", 0.45, 1)] },
  clothing: { back: [LOW_SHELF], sides: [s("coatRackStanding", 0.5, 2)], centre: [s("coatRackStanding", 0.5, 3)] },
  outdoor: { back: [LOW_SHELF], sides: [s("coatRackStanding", 0.5, 2)], centre: [s("coatRackStanding", 0.5, 2), s("cardboardBoxClosed", 0.5, 1)] },
  shoes: { back: [LOW_SHELF], sides: [s("stoolBar", 0.4, 2)], centre: [s("bench", 1.2, 1)] },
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
