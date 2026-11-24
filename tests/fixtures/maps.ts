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
