// Owns: the fixed render order of the preview's see-through layers (mall floors, walls, ceiling lights, shop and lift glass, route thread, chevrons, label).  Talks to: nothing (constants).  Must not: touch Lens types or globals.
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
