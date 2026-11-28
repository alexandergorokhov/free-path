// Owns: checking a raw map file and turning it into a typed VenueMap.  Talks to: MapTypes.  Must not: route, throw, or touch Lens.
import { EdgeKind, MapEdge, MapNode, NodeKind, VenueMap } from "./MapTypes";

export type ValidateResult = { ok: true; map: VenueMap } | { ok: false; errors: string[] };

const NODE_KINDS: NodeKind[] = ["sign", "junction", "place", "lift", "staff", "shop"];
const EDGE_KINDS: EdgeKind[] = ["walk", "stairs", "escalator", "lift", "ramp"];

function isObject(v: unknown): v is Record<string, any> {
  return typeof v === "object" && v !== null;
}
function isText(v: unknown): v is string {
  return typeof v === "string" && v.length > 0;
}
function isFiniteNumber(v: unknown): v is number {
  return Number.isFinite(v); // no coercion: "3" is not finite
}

export function validateMap(raw: unknown): ValidateResult {
  if (!isObject(raw)) return { ok: false, errors: ["map must be an object"] };

  const errors: string[] = [];
  const venue = raw.venue;
  if (!isObject(venue) || !isText(venue.id) || !isText(venue.name)) errors.push("venue.id and venue.name must be text");
  if (!Array.isArray(raw.nodes) || raw.nodes.length === 0) errors.push("nodes must be a non-empty list");
  if (!Array.isArray(raw.edges)) errors.push("edges must be a list");
  if (errors.length > 0) return { ok: false, errors };

  const nodes: MapNode[] = [];
  const byId = new Map<string, MapNode>();
  const signCodes = new Set<string>();
  // A node with a bad field is still kept so its edges don't add follow-on errors; any error rejects the map.
  raw.nodes.forEach((n: unknown, i: number) => {
    if (!isObject(n)) return errors.push(`node #${i} must be an object`);
    if (!isText(n.id)) return errors.push(`node #${i} needs an id`);
    const id = n.id;
    if (byId.has(id)) return errors.push(`duplicate node id ${id}`);
    const fail = (msg: string) => errors.push(`node ${id}: ${msg}`);
    if (!Number.isInteger(n.floor)) fail("floor must be a whole number");
    if (!isFiniteNumber(n.x) || !isFiniteNumber(n.y)) fail("x and y must be finite numbers");
    if (!NODE_KINDS.includes(n.kind)) fail(`unknown kind ${n.kind}`);
    else if ((n.kind === "place" || n.kind === "shop") && !isText(n.label)) fail(`a ${n.kind} needs a label`);
    const aliases = n.aliases;
    const aliasesOk = aliases === undefined || (Array.isArray(aliases) && aliases.every(isText));
    if (!aliasesOk) fail("aliases must be a list of names");
    if (isText(n.signCode)) {
      if (signCodes.has(n.signCode)) errors.push(`duplicate sign code ${n.signCode}`);
      signCodes.add(n.signCode);
    }
    const node: MapNode = { id, floor: n.floor, x: n.x, y: n.y, kind: n.kind };
    if (isText(n.label)) node.label = n.label;
    if (isText(n.signCode)) node.signCode = n.signCode;
    if (aliasesOk && aliases !== undefined && aliases.length > 0) node.aliases = [...aliases];
    nodes.push(node);
    byId.set(id, node);
  });

  const edges: MapEdge[] = [];
  raw.edges.forEach((e: unknown, i: number) => {
    if (!isObject(e)) return errors.push(`edge #${i} must be an object`);
    const where = `edge #${i} ${e.from}-${e.to}`;
    const a = byId.get(e.from);
    const b = byId.get(e.to);
    if (!a) return errors.push(`${where}: unknown node ${e.from}`);
    if (!b) return errors.push(`${where}: unknown node ${e.to}`);
    if (a === b) return errors.push(`${where}: connects a node to itself`);
    if (!EDGE_KINDS.includes(e.kind)) return errors.push(`${where}: unknown kind ${e.kind}`);
    if (e.lengthM !== undefined && !(isFiniteNumber(e.lengthM) && e.lengthM > 0)) {
      return errors.push(`${where}: lengthM must be a positive number`);
    }
    const changesFloor = a.floor !== b.floor;
    if (e.kind === "walk" && changesFloor) return errors.push(`${where}: walk must stay on one floor`);
    if (e.kind === "lift" && !changesFloor) return errors.push(`${where}: lift must change floor`);
    if (changesFloor && e.lengthM === undefined) return errors.push(`${where}: needs lengthM between floors`);
    const edge: MapEdge = { from: a.id, to: b.id, kind: e.kind, oneWay: e.oneWay === true };
    if (e.lengthM !== undefined) edge.lengthM = e.lengthM;
    edges.push(edge);
  });

  if (raw.staffNode !== undefined && !byId.has(raw.staffNode)) errors.push(`staffNode ${raw.staffNode} is not a node`);

  if (errors.length > 0) return { ok: false, errors };
  const map: VenueMap = { venue: { id: venue.id, name: venue.name }, nodes, edges };
  if (raw.staffNode !== undefined) map.staffNode = raw.staffNode;
  return { ok: true, map };
}
