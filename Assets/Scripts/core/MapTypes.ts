// Owns: the venue map shapes (graph of nodes and edges, metres, plan coords).  Talks to: nothing.  Must not: hold logic or Lens types.

/** How you get along an edge. Stairs and escalators are never used in step-free mode. */
export type EdgeKind = "walk" | "stairs" | "escalator" | "lift" | "ramp";
/** "place" = in the place panel; "shop" = a store entrance (routed to from a store answer, never in the panel). */
export type NodeKind = "sign" | "junction" | "place" | "lift" | "staff" | "shop";
export type Mode = "walk" | "stepFree";

/** A point on the map. x/y are plan metres; y grows forward from the entrance sign. */
export interface MapNode {
  id: string;
  floor: number;
  x: number;
  y: number;
  kind: NodeKind;
  label?: string;
  /** Other names people say for it ("cafe", "toilet"); used by the voice / typed matcher. */
  aliases?: string[];
  /** QR payload printed on a "You are here" sign at this node. */
  signCode?: string;
}

export interface MapEdge {
  from: string;
  to: string;
  kind: EdgeKind;
  /** Cost in metres. Required between floors; else the plan distance is used. */
  lengthM?: number;
  oneWay: boolean;
}

export interface VenueMap {
  venue: { id: string; name: string };
  nodes: MapNode[];
  edges: MapEdge[];
  /** Where to send people when there is no route ("ask staff"). */
  staffNode?: string;
}
