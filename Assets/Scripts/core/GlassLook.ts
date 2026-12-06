// Owns: how see-through the panels are (glass fill alpha, button opacity).  Talks to: nothing (constants).  Must not: touch Lens types or globals.
/** More see-through than before (0.68 / 0.8): the menu must not hide what is ahead (Alex, Dec 5). */
export const GLASS = {
  fillAlpha: 0.42,
  buttonOpacity: 0.6,
} as const;
