// Owns: the layout (plan metres) of the preview-only floor and its 1 m grid, which make the walking preview camera read as walking.  Talks to: nothing (PlanFrame turns the points into world space in the Lens layer).  Must not: touch Lens types or globals, or be drawn on Specs (the real floor is there).
import { PlanXY } from "./PlanFrame";

export type Quad = [PlanXY, PlanXY, PlanXY, PlanXY];

/** Thin quads for grid lines every `stepM` within `halfM` of the rounded `center`, `lineM` wide; both directions, interleaved. */
export function gridQuads(center: PlanXY, halfM: number, stepM: number, lineM: number): Quad[] {
  if (!(stepM > 0)) return [];
  const cx = Math.round(center.x);
  const cy = Math.round(center.y);
  const h = lineM / 2;
  const out: Quad[] = [];
  for (let k = -halfM; k <= halfM; k += stepM) {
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

/** The floor square of half-size `halfM` around the rounded `center`. */
export function floorQuad(center: PlanXY, halfM: number): Quad {
  const cx = Math.round(center.x);
  const cy = Math.round(center.y);
  return [
    { x: cx - halfM, y: cy - halfM },
    { x: cx + halfM, y: cy - halfM },
    { x: cx + halfM, y: cy + halfM },
    { x: cx - halfM, y: cy + halfM },
  ];
}
