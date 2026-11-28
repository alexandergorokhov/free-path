// Owns: the mapping between map plan metres (x right, y forward) and Lens world centimetres (x right, y up, forward = -z), set by the scanned sign.  Talks to: nothing.  Must not: touch Lens types or globals.

export interface PlanXY {
  x: number;
  y: number;
}
export interface WorldXYZ {
  x: number;
  y: number;
  z: number;
}

export class PlanFrame {
  private readonly anchorWorld: { x: number; z: number };
  private readonly anchorPlan: PlanXY;
  private readonly cos: number;
  private readonly sin: number;
  /** World height of the floor in cm (set once the floor is found). */
  floorY: number;

  /** `yawDeg` + turns plan forward to the left (around world +y). */
  constructor(opts: { anchorWorld: { x: number; z: number }; anchorPlan: PlanXY; yawDeg: number; floorY: number }) {
    this.anchorWorld = opts.anchorWorld;
    this.anchorPlan = opts.anchorPlan;
    const r = (opts.yawDeg * Math.PI) / 180;
    this.cos = Math.cos(r);
    this.sin = Math.sin(r);
    this.floorY = opts.floorY;
  }

  /** Plan point → world point on the floor, `liftCm` above it. */
  toWorld(p: PlanXY, liftCm = 0): WorldXYZ {
    const dx = p.x - this.anchorPlan.x;
    const dy = p.y - this.anchorPlan.y;
    const rx = dx * this.cos - dy * this.sin;
    const ry = dx * this.sin + dy * this.cos;
    return { x: this.anchorWorld.x + rx * 100, y: this.floorY + liftCm, z: this.anchorWorld.z - ry * 100 };
  }

  /** World point → plan point (height ignored). */
  toPlan(w: { x: number; z: number }): PlanXY {
    const d = this.dirToPlan({ x: (w.x - this.anchorWorld.x) / 100, y: 0, z: (w.z - this.anchorWorld.z) / 100 });
    return { x: this.anchorPlan.x + d.x, y: this.anchorPlan.y + d.y };
  }

  /** World direction → plan direction (height ignored, length kept). */
  dirToPlan(d: WorldXYZ): PlanXY {
    const rx = d.x;
    const ry = -d.z;
    return { x: rx * this.cos + ry * this.sin, y: -rx * this.sin + ry * this.cos };
  }
}
