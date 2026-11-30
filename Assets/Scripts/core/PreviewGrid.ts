// Owns: the layout (plan metres) of the preview-only 1 m floor grid, which make the walking preview camera read as walking.  Talks to: nothing (PlanFrame turns the points into world space in the Lens layer).  Must not: touch Lens types or globals, or be drawn on Specs (the real floor is there).
import { PlanXY } from "./PlanFrame";

export type Quad = [PlanXY, PlanXY, PlanXY, PlanXY];

/** Thin quads for grid lines every `stepM` within `halfM` of the rounded `center`, `lineM` wide; both directions, interleaved. */
export function gridQuads(center: PlanXY, halfM: number, stepM: number, lineM: number): Quad[] {
  if (!(stepM > 0)) return [];
  const cx = Math.round(center.x);
  const cy = Math.round(center.y);
  const h = lineM / 2;
  const out: Quad[] = [];
  // Integer count, so a fractional step does not drift and drop the last line.
  const n = Math.floor((2 * halfM) / stepM + 1e-9);
  for (let i = 0; i <= n; i++) {
    const k = -halfM + i * stepM;
    const x = cx + k;
    const y = cy + k;
    out.push([
      { x: x - h, y: cy - halfM },
      { x: x + h, y: cy - halfM },
      { x: x + h, y: cy + halfM },
      { x: x - h, y: cy + halfM },
    ]);
    out.push([
      { x: cx - halfM, y: y - h },
      { x: cx + halfM, y: y - h },
      { x: cx + halfM, y: y + h },
      { x: cx - halfM, y: y + h },
    ]);
  }
  return out;
}
