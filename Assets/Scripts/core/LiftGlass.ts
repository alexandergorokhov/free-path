// Owns: finding the glass lift shaft you stand in or wait at (plan metres), so the preview can take that shaft's glass away while you are in it.  Talks to: MallLayout (MallBox type), PlanFrame (PlanXY type).  Must not: touch Lens types or globals, or change the layout.
import { MallBox } from "./MallLayout";
import { PlanXY } from "./PlanFrame";

/** How far outside a shaft still counts as at it (m): you wait right at the doors. */
export const LIFT_NEAR_M = 0.6;

/** The id of the lift whose footprint (grown by `near`) holds `p`, or null. */
export function liftAround(p: PlanXY | null, boxes: readonly MallBox[], near = LIFT_NEAR_M): string | null {
  if (p === null) return null;
  for (const b of boxes) {
    if (b.kind !== "lift") continue;
    const [o, x, , y] = b.corners;
    const ux = x.x - o.x, uy = x.y - o.y, vx = y.x - o.x, vy = y.y - o.y;
    const lu = Math.hypot(ux, uy), lv = Math.hypot(vx, vy);
    if (lu === 0 || lv === 0) continue;
    const s = ((p.x - o.x) * ux + (p.y - o.y) * uy) / lu;
    const t = ((p.x - o.x) * vx + (p.y - o.y) * vy) / lv;
    if (s >= -near && s <= lu + near && t >= -near && t <= lv + near) return b.id;
  }
  return null;
}
