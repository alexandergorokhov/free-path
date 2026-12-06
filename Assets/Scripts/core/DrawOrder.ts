// Owns: the fixed render order of the preview's layers (see-through mall floors, walls, ceiling lights, shop and lift glass, the route thread and chevrons; the mock-up label on top), and which layer each mall tone draws in.  Talks to: MallMesh (Tone type).  Must not: touch Lens types or globals.
import { Tone } from "./MallMesh";
/**
 * These layers are all transparent, and Lens sorts transparent visuals by distance unless they carry
 * a render order. The route thread runs the whole floor, so its centre is often farther than the floor
 * plate's and the floor was painted over it. Higher draws later (on top); all below 0, so panels, Pip and props (default 0) still draw after the route.
 */
export const DRAW = {
  mallFloor: -30,
  mallWalls: -20,
  mallLight: -15,
  mallGlass: -10,
  routeThread: -5,
  routeChevrons: -4,
  label: 1000,
} as const;

/** Mall tones drawn see-through without writing depth (floor-like faces, shop glass, light strips). */
const SEE_THROUGH: Tone[] = ["plate", "corridor", "stairs", "ramp", "flight", "glass", "light"];

/** The layer a mall face of `tone` draws in, and whether it is see-through (`flat`: no depth write); lift shafts are glass whatever their tone. */
export function mallLayer(tone: Tone, liftGlass: boolean): { order: number; flat: boolean } {
  const flat = liftGlass || SEE_THROUGH.includes(tone);
  const order = liftGlass || tone === "glass" ? DRAW.mallGlass : tone === "light" ? DRAW.mallLight : flat ? DRAW.mallFloor : DRAW.mallWalls;
  return { order, flat };
}
