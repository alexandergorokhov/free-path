// Owns: deciding when the preview's "You are here" sign stand-in is on screen (there to be scanned; out of the way while the menu is open in front of it or a route is running).  Talks to: nothing.  Must not: touch Lens types or globals.

/** Whether the sign shows: always before the scan; after it, only with no route running and the menu closed. */
export function signShown(s: { scanned: boolean; menuOpen: boolean; routing: boolean }): boolean {
  return !s.scanned || (!s.menuOpen && !s.routing);
}
