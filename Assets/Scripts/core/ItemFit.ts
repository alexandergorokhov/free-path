// Owns: the item peek's fit: from the model's own bounds (model space), its import scale and rotation, the local scale that makes its largest side a set size and the local position that puts its box centre on the spin pivot (so it spins in place).  Talks to: WalkCam (V3, Q, qRotate).  Must not: touch Lens types or globals, load or move models.
import { Q, V3, qRotate } from "./WalkCam";

export interface ItemFit {
  /** Local scale for the model root (its import scale, multiplied). */
  scale: V3;
  /** Local position for the model root under the pivot. */
  pos: V3;
}

/**
 * `min` / `max`: the model's bounds in its own space; `scale` / `rot`: the root's import (local) scale and rotation;
 * `sizeCm`: the largest side wanted. A model with no size is left as it is.
 */
export function fitItem(min: V3, max: V3, scale: V3, rot: Q, sizeCm: number): ItemFit {
  const sx = (max.x - min.x) * scale.x;
  const sy = (max.y - min.y) * scale.y;
  const sz = (max.z - min.z) * scale.z;
  const biggest = Math.max(sx, sy, sz);
  if (!(biggest > 0)) return { scale: { ...scale }, pos: { x: 0, y: 0, z: 0 } };
  const k = sizeCm / biggest;
  const s = { x: scale.x * k, y: scale.y * k, z: scale.z * k };
  const c = qRotate(rot, { x: ((min.x + max.x) / 2) * s.x, y: ((min.y + max.y) / 2) * s.y, z: ((min.z + max.z) / 2) * s.z });
  return { scale: s, pos: { x: -c.x, y: -c.y, z: -c.z } };
}
