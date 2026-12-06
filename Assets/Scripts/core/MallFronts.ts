// Owns: extra fictional shopfronts lining the outer walls of the preview mall mock-up wherever nothing else is (backs on the wall, facing in, clear of corridors, junctions, flights and shops), each with a made-up name and a colour theme, so every view reads as a mall.  Talks to: MallLayout (shapes, overlap tests), MallMesh (awning depth), PlanFrame (PlanXY type).  Must not: touch Lens types or globals, change the map or routes (these shops are scenery: nothing routes to them), or be drawn on Specs.
import { MallBox, MallFloor, Quad4, quadsOverlap, segmentQuadDistance } from "./MallLayout";
import { AWNING_M } from "./MallMesh";
import { PlanXY } from "./PlanFrame";

/** Made-up shop names (no real brands), with the colour theme each is painted in. */
export const FRONT_NAMES: { name: string; theme: string }[] = [
  { name: "Paper Moon Stationery", theme: "books" },
  { name: "Tea Leaf House", theme: "cafe" },
  { name: "Pixel Arcade", theme: "electronics" },
  { name: "Sole Mates Shoes", theme: "shoes" },
  { name: "Little Sprouts Toys", theme: "toys" },
  { name: "Green Thumb Garden", theme: "home and garden" },
  { name: "Velvet Rose Beauty", theme: "beauty" },
  { name: "Urban Thread", theme: "clothing" },
  { name: "Sweet Spot Candy", theme: "food" },
  { name: "Byte Corner", theme: "electronics" },
  { name: "Wander Travel Goods", theme: "outdoor" },
  { name: "Daily Fresh Juice", theme: "convenience" },
  { name: "Hearth & Home", theme: "home and garden" },
  { name: "Dog-Ear Books", theme: "books" },
  { name: "Glow Studio", theme: "beauty" },
  { name: "Snack Shack", theme: "food" },
  { name: "Cosy Knits", theme: "clothing" },
  { name: "Gadget Garage", theme: "electronics" },
  { name: "Trail Mix Outfitters", theme: "outdoor" },
  { name: "Bubble Tea Bar", theme: "cafe" },
  { name: "Lantern Lane Lighting", theme: "home and garden" },
  { name: "Crumb & Co. Bakery", theme: "food" },
  { name: "Puzzle Box", theme: "toys" },
  { name: "Silver Spoon Kitchen", theme: "convenience" },
  { name: "Ink & Quill", theme: "books" },
  { name: "Pinecone Sports", theme: "outdoor" },
  { name: "Petal Perfumes", theme: "beauty" },
  { name: "Tiny Threads Kids", theme: "clothing" },
  { name: "Sound Wave Audio", theme: "electronics" },
  { name: "Step Up Sneakers", theme: "shoes" },
  { name: "Corner Bean Coffee", theme: "cafe" },
  { name: "Fresh Fold Laundry", theme: "convenience" },
  { name: "Maple Toy Works", theme: "toys" },
  { name: "Golden Hour Gifts", theme: "home and garden" },
  { name: "Noodle Nook", theme: "food" },
  { name: "Raincoat Republic", theme: "clothing" },
  { name: "Starlight Cards", theme: "books" },
  { name: "Pocket Phones", theme: "electronics" },
  { name: "Cloud Nine Pillows", theme: "home and garden" },
  { name: "Cocoa Corner", theme: "food" },
];

/** Front width, gap between fronts, depths tried (a shallow shop, then a wall front), height (m). */
const FRONT_W = 4;
const FRONT_GAP_M = 0.4;
const DEPTHS = [1.2, 0.4];
const FRONT_H = 3.2;
/** Room kept clear around a front and its awning (m); search step along the wall (m); half a flight marker's width (m). */
const CLEAR_M = 0.25;
/** The back stands this far in from the outer wall, so the two never z-fight (m). */
const BACK_GAP_M = 0.02;
const STEP_M = 0.5;
const FLIGHT_HALF_M = 0.8;
/** Each floor starts this far into the name list, so floors differ. */
const FLOOR_OFFSET = 7;

/** A rectangle pushed out by m on every side (each corner moves out along both of its edges). */
function grow(q: Quad4, m: number): Quad4 {
  return q.map((p, i) => {
    const u = q[(i + 3) % 4];
    const v = q[(i + 1) % 4];
    const lu = Math.hypot(p.x - u.x, p.y - u.y) || 1;
    const lv = Math.hypot(p.x - v.x, p.y - v.y) || 1;
    return { x: p.x + ((p.x - u.x) / lu) * m + ((p.x - v.x) / lv) * m, y: p.y + ((p.y - u.y) / lu) * m + ((p.y - v.y) / lv) * m };
  }) as Quad4;
}

/** The front's footprint with its awning (front edge moved out by the awning). */
function withAwning(q: Quad4, n: PlanXY): Quad4 {
  const o = (p: PlanXY) => ({ x: p.x + n.x * AWNING_M, y: p.y + n.y * AWNING_M });
  return [o(q[0]), o(q[1]), q[2], q[3]];
}

/** Shopfronts along the plate's walls, in wall order; the same floor always gives the same fronts. */
export function wallFronts(f: MallFloor): { box: MallBox; theme: string }[] {
  const [lo, , hi] = f.plate;
  if (!(hi.x > lo.x && hi.y > lo.y)) return [];
  const out: { box: MallBox; theme: string }[] = [];
  const P = f.plate;
  let k = 0;
  for (let i = 0; i < 4 && k < FRONT_NAMES.length; i++) {
    const a = P[i];
    const b = P[(i + 1) % 4];
    const L = Math.hypot(b.x - a.x, b.y - a.y);
    const d = { x: (b.x - a.x) / L, y: (b.y - a.y) / L };
    // The plate runs counter-clockwise: inward is the edge turned left.
    const n = { x: -d.y, y: d.x };
    const tt = { x: n.y, y: -n.x };
    for (let t = CLEAR_M; t + FRONT_W <= L - CLEAR_M + 1e-9 && k < FRONT_NAMES.length; ) {
      let placed: MallBox | null = null;
      for (const D of DEPTHS) {
        const c: PlanXY = { x: a.x + d.x * (t + FRONT_W / 2) + n.x * (D + BACK_GAP_M), y: a.y + d.y * (t + FRONT_W / 2) + n.y * (D + BACK_GAP_M) };
        const fl = { x: c.x - (tt.x * FRONT_W) / 2, y: c.y - (tt.y * FRONT_W) / 2 };
        const fr = { x: c.x + (tt.x * FRONT_W) / 2, y: c.y + (tt.y * FRONT_W) / 2 };
        const q: Quad4 = [fl, fr, { x: fr.x - n.x * D, y: fr.y - n.y * D }, { x: fl.x - n.x * D, y: fl.y - n.y * D }];
        const g = grow(q, CLEAR_M);
        const ga = grow(withAwning(q, n), CLEAR_M);
        const clear =
          f.strips.every((s) => !quadsOverlap(g, s.corners)) &&
          f.pads.every((p) => !quadsOverlap(g, p.corners)) &&
          // Stores and places carry awnings too; lifts and the desk do not.
          f.boxes.every((x) => !quadsOverlap(g, x.corners) && !quadsOverlap(ga, x.kind === "store" || x.kind === "place" ? withAwning(x.corners, x.facing) : x.corners)) &&
          out.every((x) => !quadsOverlap(ga, withAwning(x.box.corners, x.box.facing))) &&
          f.flights.every((fl2) => segmentQuadDistance(fl2.start, fl2.end, q) >= FLIGHT_HALF_M + CLEAR_M);
        if (!clear) continue;
        const N = FRONT_NAMES.length;
        const pick = FRONT_NAMES[((((k + (f.floor - 1) * FLOOR_OFFSET) % N) + N) % N)];
        placed = { id: `front:${f.floor}:${k}`, kind: "store", label: pick.name, corners: q, widthM: FRONT_W, depthM: D, heightM: FRONT_H, door: c, facing: { x: n.x + 0, y: n.y + 0 } };
        out.push({ box: placed, theme: pick.theme });
        k++;
        break;
      }
      t += placed ? FRONT_W + FRONT_GAP_M : STEP_M;
    }
  }
  return out;
}
