// Owns: extra fictional shopfronts lining the outer walls of the preview mall mock-up wherever nothing else is (backs on the wall, facing in, clear of corridors, junctions, flights and shops), each with a made-up name and a colour theme, so every view reads as a mall.  Talks to: MallLayout (shapes, overlap tests), PlanFrame (PlanXY type).  Must not: touch Lens types or globals, change the map or routes (these shops are scenery: nothing routes to them), or be drawn on Specs.
import { MallBox, MallFloor, Quad4, quadsOverlap, segmentQuadDistance } from "./MallLayout";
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
  { name: "Pages & Co.", theme: "books" },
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
  { name: "Summit Sports", theme: "outdoor" },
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
/** Room kept clear around a front (m); search step along the wall (m); half a flight marker's width (m). */
const CLEAR_M = 0.25;
const STEP_M = 0.5;
const FLIGHT_HALF_M = 0.8;
/** Each floor starts this far into the name list, so floors differ. */
const FLOOR_OFFSET = 7;

/** The quad pushed out from its centre (enough to clear CLEAR_M on every side of a rectangle). */
function grow(q: Quad4, m: number): Quad4 {
  const cx = (q[0].x + q[1].x + q[2].x + q[3].x) / 4;
  const cy = (q[0].y + q[1].y + q[2].y + q[3].y) / 4;
  return q.map((p) => {
    const dx = p.x - cx;
    const dy = p.y - cy;
    const l = Math.hypot(dx, dy) || 1;
    return { x: p.x + (dx / l) * m * 1.5, y: p.y + (dy / l) * m * 1.5 };
  }) as Quad4;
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
        const c: PlanXY = { x: a.x + d.x * (t + FRONT_W / 2) + n.x * D, y: a.y + d.y * (t + FRONT_W / 2) + n.y * D };
        const fl = { x: c.x - (tt.x * FRONT_W) / 2, y: c.y - (tt.y * FRONT_W) / 2 };
        const fr = { x: c.x + (tt.x * FRONT_W) / 2, y: c.y + (tt.y * FRONT_W) / 2 };
        const q: Quad4 = [fl, fr, { x: fr.x - n.x * D, y: fr.y - n.y * D }, { x: fl.x - n.x * D, y: fl.y - n.y * D }];
        const g = grow(q, CLEAR_M);
        const clear =
          f.strips.every((s) => !quadsOverlap(g, s.corners)) &&
          f.pads.every((p) => !quadsOverlap(g, p.corners)) &&
          f.boxes.every((x) => !quadsOverlap(g, x.corners)) &&
          out.every((x) => !quadsOverlap(g, x.box.corners)) &&
          f.flights.every((fl2) => segmentQuadDistance(fl2.start, fl2.end, q) >= FLIGHT_HALF_M + CLEAR_M);
        if (!clear) continue;
        const pick = FRONT_NAMES[(k + (f.floor - 1) * FLOOR_OFFSET) % FRONT_NAMES.length];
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
