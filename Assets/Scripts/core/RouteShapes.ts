// Owns: plan-space shapes for drawing a route (thread ribbon edges, chevron spots, path length).  Talks to: nothing.  Must not: build meshes or touch Lens.

export interface P2 {
  x: number;
  y: number;
}
export interface RibbonPoint {
  left: P2;
  right: P2;
}
export interface Chevron {
  at: P2;
  dir: P2;
}

export function pathLength(points: P2[]): number {
  let total = 0;
  for (let i = 1; i < points.length; i++) total += Math.hypot(points[i].x - points[i - 1].x, points[i].y - points[i - 1].y);
  return total;
}

function distinct(points: P2[]): P2[] {
  const out: P2[] = [];
  for (const p of points) {
    const last = out[out.length - 1];
    if (!last || last.x !== p.x || last.y !== p.y) out.push(p);
  }
  return out;
}

/** Left normal (plan x right, y forward) of the unit direction a → b. */
function leftNormal(a: P2, b: P2): P2 {
  const len = Math.hypot(b.x - a.x, b.y - a.y);
  return { x: -(b.y - a.y) / len, y: (b.x - a.x) / len };
}

/** Left / right edges of a flat ribbon `widthM` wide; corners are mitred, capped at 2× half width. */
export function ribbon(points: P2[], widthM: number): RibbonPoint[] {
  const ps = distinct(points);
  if (ps.length < 2) return [];
  const half = widthM / 2;
  return ps.map((p, i) => {
    const n1 = leftNormal(ps[Math.max(0, i - 1)], ps[Math.max(1, i)]);
    const n2 = leftNormal(ps[Math.min(i, ps.length - 2)], ps[Math.min(i + 1, ps.length - 1)]);
    const sx = n1.x + n2.x;
    const sy = n1.y + n2.y;
    const sl = Math.hypot(sx, sy);
    // A full U-turn has no bisector: fall back to the incoming normal.
    const n = sl < 1e-9 ? n1 : { x: sx / sl, y: sy / sl };
    const k = Math.min(half / (n.x * n1.x + n.y * n1.y), half * 2);
    return { left: { x: p.x + n.x * k, y: p.y + n.y * k }, right: { x: p.x - n.x * k, y: p.y - n.y * k } };
  });
}

/** Chevron spots every `spacingM` along the path, the first half a spacing in, each pointing along its segment. */
export function chevronsAlong(points: P2[], spacingM: number): Chevron[] {
  const out: Chevron[] = [];
  if (!(spacingM > 0)) return out;
  let next = spacingM / 2;
  let walked = 0;
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1];
    const b = points[i];
    const len = Math.hypot(b.x - a.x, b.y - a.y);
    // A zero-length segment never satisfies the loop below, so it adds nothing.
    const dir = { x: (b.x - a.x) / len, y: (b.y - a.y) / len };
    while (next <= walked + len) {
      const t = next - walked;
      out.push({ at: { x: a.x + dir.x * t, y: a.y + dir.y * t }, dir });
      next += spacingM;
    }
    walked += len;
  }
  return out;
}
