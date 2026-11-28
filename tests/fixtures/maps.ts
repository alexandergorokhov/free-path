// Owns: small hand-made maps for route tests.  Talks to: tests only.  Must not: be imported by Lens code.
export function base() {
  return {
    venue: { id: "t", name: "Test" },
    staffNode: "info",
    nodes: [
      { id: "a", floor: 1, x: 0, y: 0, kind: "sign", signCode: "t:a" },
      { id: "b", floor: 1, x: 10, y: 0, kind: "junction" },
      { id: "info", floor: 1, x: 0, y: 5, kind: "staff", label: "Information desk" },
      { id: "c", floor: 2, x: 10, y: 0, kind: "place", label: "Cafe" },
      { id: "liftDown", floor: 1, x: 0, y: 20, kind: "lift" },
      { id: "liftUp", floor: 2, x: 0, y: 20, kind: "lift" },
    ],
    edges: [
      { from: "a", to: "b", kind: "walk" },
      { from: "a", to: "info", kind: "walk" },
      { from: "b", to: "c", kind: "stairs", lengthM: 6 },
      { from: "a", to: "liftDown", kind: "walk" },
      { from: "liftDown", to: "liftUp", kind: "lift", lengthM: 5 },
      { from: "liftUp", to: "c", kind: "walk" },
    ],
  };
}

/**
 * L-shaped floor-1 walk, then a lift up to the Cafe on floor 2, plus a second (longer) lift.
 * s(0,0) → j(0,10) right → k(10,10) left → l1(10,14) lift → l2 → q(10,20).
 * Other way: j → m1(-10,10) lift → m2 → q.
 */
export function lShape() {
  return {
    venue: { id: "l", name: "L" },
    staffNode: "info",
    nodes: [
      { id: "s", floor: 1, x: 0, y: 0, kind: "sign", signCode: "l:s" },
      { id: "info", floor: 1, x: 0, y: -3, kind: "staff", label: "Information desk" },
      { id: "j", floor: 1, x: 0, y: 10, kind: "junction" },
      { id: "k", floor: 1, x: 10, y: 10, kind: "junction" },
      { id: "l1", floor: 1, x: 10, y: 14, kind: "lift", label: "Lift A" },
      { id: "l2", floor: 2, x: 10, y: 14, kind: "lift", label: "Lift A" },
      { id: "m1", floor: 1, x: -10, y: 10, kind: "lift", label: "Lift B" },
      { id: "m2", floor: 2, x: -10, y: 10, kind: "lift", label: "Lift B" },
      { id: "q", floor: 2, x: 10, y: 20, kind: "place", label: "Cafe" },
    ],
    edges: [
      { from: "s", to: "info", kind: "walk" },
      { from: "s", to: "j", kind: "walk" },
      { from: "j", to: "k", kind: "walk" },
      { from: "k", to: "l1", kind: "walk" },
      { from: "l1", to: "l2", kind: "lift", lengthM: 6 },
      { from: "l2", to: "q", kind: "walk" },
      { from: "j", to: "m1", kind: "walk" },
      { from: "m1", to: "m2", kind: "lift", lengthM: 6 },
      { from: "m2", to: "q", kind: "walk" },
    ],
  };
}
