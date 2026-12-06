// Owns: the fixed render order of the preview's layers (see-through mall floors, walls, ceiling lights, shop and lift glass, the route thread and chevrons; the mock-up label on top), and which layer each mall tone draws in.  Talks to: nothing (constants).  Must not: touch Lens types or globals.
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

/** The layer a mall face of tone `key` draws in (`flat`: a floor-like face). */
export function mallDrawOrder(key: string, flat: boolean): number {
  if (key === "glass" || key === "lift glass") return DRAW.mallGlass;
  if (key === "light") return DRAW.mallLight;
  return flat ? DRAW.mallFloor : DRAW.mallWalls;
}
