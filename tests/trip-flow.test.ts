// Owns: tests for TripFlow (scan → mode → place → route).  Talks to: TripFlow, MapValidator, demo map.  Must not: touch Lens.
import { describe, expect, it } from "vitest";
import { validateMap } from "../Assets/Scripts/core/MapValidator";
import { TripFlow } from "../Assets/Scripts/core/TripFlow";
import { DEMO_MALL } from "../Assets/Scripts/core/maps/demoMall";
import { base, lShape } from "./fixtures/maps";

function mall() {
  const r = validateMap(DEMO_MALL);
  if (!r.ok) throw new Error("bad map");
  return r.map;
}

describe("TripFlow", () => {
  it("starts waiting for a scan", () => {
    const t = new TripFlow(mall());
    expect(t.step).toBe("awaitScan");
    expect(t.start).toBe(null);
    expect(t.route).toBe(null);
    expect(t.mode).toBe(null);
    expect(t.destination).toBe(null);
  });

  it("an unknown sign keeps waiting", () => {
    const t = new TripFlow(mall());
    expect(t.scan("random-qr")).toEqual({ ok: false, error: "unknown-sign" });
    expect(t.step).toBe("awaitScan");
    expect(t.start).toBe(null);
  });

  it("scan → mode → place gives a route", () => {
    const t = new TripFlow(mall());
    expect(t.scan("fywi:demo-mall:entrance")).toEqual({ ok: true });
    expect(t.step).toBe("pickMode");
    expect(t.start?.id).toBe("entrance");
    expect(t.choosePlace("coffee")).toEqual({ ok: false, error: "wrong-step" });
    expect(t.chooseMode("stepFree")).toEqual({ ok: true });
    expect(t.step).toBe("pickPlace");
    expect(t.mode).toBe("stepFree");
    expect(t.places.map((p) => p.id)).toEqual(["coffee", "restroom", "store"]);
    expect(t.choosePlace("coffee")).toEqual({ ok: true });
    expect(t.step).toBe("routing");
    expect(t.destination?.id).toBe("coffee");
    expect(t.route?.ok && t.route.legs.some((l) => l.kind === "lift")).toBe(true);
  });

  it("mode before scan is a wrong step, and places stay hidden until a mode is picked", () => {
    const t = new TripFlow(mall());
    expect(t.chooseMode("walk")).toEqual({ ok: false, error: "wrong-step" });
    expect(t.mode).toBe(null);
    expect(t.places).toEqual([]);
    t.scan("fywi:demo-mall:entrance");
    expect(t.places).toEqual([]);
  });

  it("a node that is not a place is refused", () => {
    const t = new TripFlow(mall());
    t.scan("fywi:demo-mall:entrance");
    t.chooseMode("walk");
    expect(t.choosePlace("entrance")).toEqual({ ok: false, error: "unknown-place" });
    expect(t.choosePlace("nope")).toEqual({ ok: false, error: "unknown-place" });
    expect(t.step).toBe("pickPlace");
    expect(t.destination).toBe(null);
  });

  it("no step-free way → askStaff step with the staff point", () => {
    const m = base() as any;
    m.edges.splice(4, 1);
    const r = validateMap(m);
    if (!r.ok) throw new Error("bad");
    const t = new TripFlow(r.map);
    t.scan("t:a");
    t.chooseMode("stepFree");
    expect(t.choosePlace("c")).toEqual({ ok: true });
    expect(t.step).toBe("askStaff");
    expect(t.route).toMatchObject({ ok: false, reason: "unreachable", askStaff: { id: "info" } });
  });

  it("can pick another place, or change mode, after routing", () => {
    const t = new TripFlow(mall());
    t.scan("fywi:demo-mall:entrance");
    t.chooseMode("walk");
    t.choosePlace("coffee");
    expect(t.choosePlace("store")).toEqual({ ok: true });
    expect(t.destination?.id).toBe("store");
    expect(t.route?.ok && t.route.legs.some((l) => l.kind === "stairs")).toBe(true);
    expect(t.chooseMode("stepFree")).toEqual({ ok: true });
    expect(t.step).toBe("routing");
    expect(t.route?.ok && t.route.legs.some((l) => l.kind === "ramp")).toBe(true);
  });

  it("changing mode before a place is picked stays on pickPlace", () => {
    const t = new TripFlow(mall());
    t.scan("fywi:demo-mall:entrance");
    t.chooseMode("walk");
    expect(t.chooseMode("stepFree")).toEqual({ ok: true });
    expect(t.step).toBe("pickPlace");
    expect(t.route).toBe(null);
  });

  it("re-scanning resets to pick mode at the new start", () => {
    const t = new TripFlow(mall());
    t.scan("fywi:demo-mall:entrance");
    t.chooseMode("walk");
    t.choosePlace("coffee");
    expect(t.scan("fywi:demo-mall:entrance")).toEqual({ ok: true });
    expect(t.step).toBe("pickMode");
    expect(t.route).toBe(null);
    expect(t.destination).toBe(null);
    expect(t.mode).toBe(null);
  });

  it("an unknown sign mid-trip changes nothing", () => {
    const t = new TripFlow(mall());
    t.scan("fywi:demo-mall:entrance");
    t.chooseMode("walk");
    t.choosePlace("coffee");
    expect(t.scan("junk")).toEqual({ ok: false, error: "unknown-sign" });
    expect(t.step).toBe("routing");
    expect(t.destination?.id).toBe("coffee");
  });
});

describe("TripFlow re-route (B4)", () => {
  function lFlow() {
    const r = validateMap(lShape());
    if (!r.ok) throw new Error("bad");
    const t = new TripFlow(r.map);
    t.scan("l:s");
    t.chooseMode("stepFree");
    t.choosePlace("q");
    return t;
  }
  const ids = (t: TripFlow) => (t.route?.ok ? t.route.nodes.map((n) => n.id) : t.route?.ok);

  it("a lift going out of service re-plans from where you are to the other lift", () => {
    const t = lFlow();
    expect(ids(t)).toEqual(["s", "j", "k", "l1", "l2", "q"]);
    expect(t.setOutOfService("l1", true, "j")).toEqual({ ok: true });
    expect(t.outOfService).toEqual(["l1"]);
    expect(ids(t)).toEqual(["j", "m1", "m2", "q"]);
    expect(t.step).toBe("routing");
    expect(t.destination?.id).toBe("q");
  });

  it("all lifts out → askStaff; one back in service → routing again", () => {
    const t = lFlow();
    t.setOutOfService("l1", true, "s");
    t.setOutOfService("m1", true, "s");
    expect(t.step).toBe("askStaff");
    expect(t.route).toMatchObject({ ok: false, askStaff: { id: "info" } });
    t.setOutOfService("m1", false, "s");
    expect(t.outOfService).toEqual(["l1"]);
    expect(t.step).toBe("routing");
    expect(ids(t)).toEqual(["s", "j", "m1", "m2", "q"]);
  });

  it("closures stay for later trips and new places", () => {
    const t = lFlow();
    t.setOutOfService("l1", true, "s");
    t.scan("l:s");
    t.chooseMode("stepFree");
    t.choosePlace("q");
    expect(ids(t)).toEqual(["s", "j", "m1", "m2", "q"]);
  });

  it("closing before a trip only records it", () => {
    const r = validateMap(lShape());
    if (!r.ok) throw new Error("bad");
    const t = new TripFlow(r.map);
    expect(t.setOutOfService("l1", true, "s")).toEqual({ ok: true });
    expect(t.step).toBe("awaitScan");
    expect(t.route).toBe(null);
  });

  it("unknown nodes are refused", () => {
    const t = lFlow();
    expect(t.setOutOfService("zz", true, "s")).toEqual({ ok: false, error: "unknown-node" });
    expect(t.setOutOfService("l1", true, "zz")).toEqual({ ok: false, error: "unknown-node" });
    expect(t.outOfService).toEqual([]);
    expect(t.replanFrom("zz")).toEqual({ ok: false, error: "unknown-node" });
  });

  it("closing twice is listed once", () => {
    const t = lFlow();
    t.setOutOfService("l1", true, "s");
    t.setOutOfService("l1", true, "s");
    expect(t.outOfService).toEqual(["l1"]);
  });

  it("replanFrom (off route) keeps the place and mode and starts from that node", () => {
    const t = lFlow();
    expect(t.replanFrom("m1")).toEqual({ ok: true });
    expect(ids(t)).toEqual(["m1", "m2", "q"]);
    expect(t.mode).toBe("stepFree");
    expect(t.destination?.id).toBe("q");
  });

  it("replanFrom with no trip yet is a wrong step", () => {
    const r = validateMap(lShape());
    if (!r.ok) throw new Error("bad");
    const t = new TripFlow(r.map);
    t.scan("l:s");
    expect(t.replanFrom("j")).toEqual({ ok: false, error: "wrong-step" });
    t.chooseMode("walk");
    expect(t.replanFrom("j")).toEqual({ ok: false, error: "wrong-step" });
  });
});

describe("TripFlow: a place asked for by voice or typing", () => {
  it("before a mode is picked, remembers the place and still asks how you get around", () => {
    const t = new TripFlow(mall());
    t.scan("fywi:demo-mall:entrance");
    expect(t.wantPlace("coffee")).toEqual({ ok: true });
    expect(t.step).toBe("pickMode");
    expect(t.destination?.id).toBe("coffee");
    expect(t.route).toBe(null);
    t.chooseMode("stepFree");
    expect(t.step).toBe("routing");
    expect(t.route?.ok).toBe(true);
  });

  it("after a mode is picked, routes straight away (also mid-trip)", () => {
    const t = new TripFlow(mall());
    t.scan("fywi:demo-mall:entrance");
    t.chooseMode("walk");
    expect(t.wantPlace("store")).toEqual({ ok: true });
    expect(t.step).toBe("routing");
    expect(t.wantPlace("restroom")).toEqual({ ok: true });
    expect(t.destination?.id).toBe("restroom");
    expect(t.route?.ok && t.route.nodes[t.route.nodes.length - 1].id).toBe("restroom");
  });

  it("needs a scan first and a real place", () => {
    const t = new TripFlow(mall());
    expect(t.wantPlace("coffee")).toEqual({ ok: false, error: "wrong-step" });
    expect(t.destination).toBe(null);
    t.scan("fywi:demo-mall:entrance");
    expect(t.wantPlace("hall")).toEqual({ ok: false, error: "unknown-place" });
    expect(t.wantPlace("nowhere")).toEqual({ ok: false, error: "unknown-place" });
    expect(t.destination).toBe(null);
    expect(t.step).toBe("pickMode");
  });
});

describe("TripFlow: a shop asked for (\"Take me there\" after a store answer)", () => {
  it("wantPlace also takes a shop entrance and routes there step-free", () => {
    const t = new TripFlow(mall());
    t.scan("fywi:demo-mall:entrance");
    t.chooseMode("stepFree");
    expect(t.wantPlace("northwindDoor")).toEqual({ ok: true });
    expect(t.step).toBe("routing");
    expect(t.destination?.id).toBe("northwindDoor");
    expect(t.route?.ok && t.route.nodes[t.route.nodes.length - 1].id).toBe("northwindDoor");
  });

  it("a shop on floor 2 goes by lift in step-free mode", () => {
    const t = new TripFlow(mall());
    t.scan("fywi:demo-mall:entrance");
    t.chooseMode("stepFree");
    t.wantPlace("goldenCrustDoor");
    expect(t.route?.ok && t.route.legs.some((l) => l.kind === "lift")).toBe(true);
  });

  it("the place panel (choosePlace, places) still has no shops; junctions are still refused", () => {
    const t = new TripFlow(mall());
    t.scan("fywi:demo-mall:entrance");
    t.chooseMode("walk");
    expect(t.places.map((p) => p.id)).toEqual(["coffee", "restroom", "store"]);
    expect(t.choosePlace("northwindDoor")).toEqual({ ok: false, error: "unknown-place" });
    expect(t.wantPlace("westF1")).toEqual({ ok: false, error: "unknown-place" });
  });
});

describe("TripFlow: cancel", () => {
  it("stops a trip and goes back to picking a place, keeping lifts out of service", () => {
    const t = new TripFlow(mall());
    t.scan("fywi:demo-mall:entrance");
    t.chooseMode("stepFree");
    t.choosePlace("coffee");
    t.setOutOfService("liftF1", true, "entrance");
    expect(t.cancel()).toEqual({ ok: true });
    expect(t.step).toBe("pickPlace");
    expect(t.destination).toBe(null);
    expect(t.route).toBe(null);
    expect(t.mode).toBe("stepFree");
    expect(t.outOfService).toEqual(["liftF1"]);
  });

  it("from ask staff, also back to picking a place", () => {
    const t = new TripFlow(mall());
    t.scan("fywi:demo-mall:entrance");
    t.chooseMode("stepFree");
    t.choosePlace("coffee");
    t.setOutOfService("liftF1", true, "entrance");
    t.setOutOfService("liftEastF1", true, "entrance");
    expect(t.step).toBe("askStaff");
    t.cancel();
    expect(t.step).toBe("pickPlace");
  });

  it("before a mode, forgets a wanted place and keeps asking for the mode", () => {
    const t = new TripFlow(mall());
    t.scan("fywi:demo-mall:entrance");
    t.wantPlace("coffee");
    expect(t.cancel()).toEqual({ ok: true });
    expect(t.step).toBe("pickMode");
    expect(t.destination).toBe(null);
    t.chooseMode("walk");
    expect(t.step).toBe("pickPlace");
  });

  it("before a scan there is nothing to cancel", () => {
    const t = new TripFlow(mall());
    expect(t.cancel()).toEqual({ ok: false, error: "wrong-step" });
    expect(t.step).toBe("awaitScan");
  });
});
