import { describe, expect, it } from "vitest";
import {
  Q,
  V3,
  cameraRig,
  easeToward,
  followerPose,
  pulledHome,
  rigUsable,
  qAxisAngle,
  qInverse,
  qMul,
  qRotate,
  yawOfRotation,
} from "../Assets/Scripts/core/WalkCam";

const close = (a: number, b: number, eps = 1e-6) => expect(Math.abs(a - b)).toBeLessThan(eps);
const closeV = (a: V3, b: V3) => {
  close(a.x, b.x);
  close(a.y, b.y);
  close(a.z, b.z);
};
const UP = { x: 0, y: 1, z: 0 };
const RIGHT = { x: 1, y: 0, z: 0 };
const FWD = { x: 0, y: 0, z: -1 };
/** Same rotation (q and -q are the same rotation). */
const sameRot = (a: Q, b: Q) => {
  const d = Math.abs(a.w * b.w + a.x * b.x + a.y * b.y + a.z * b.z);
  close(d, 1);
};

describe("quaternion helpers", () => {
  it("90 deg about +y turns -z forward to -x", () => {
    closeV(qRotate(qAxisAngle(UP, 90), FWD), { x: -1, y: 0, z: 0 });
  });
  it("-30 deg about +x tilts -z forward down", () => {
    const f = qRotate(qAxisAngle(RIGHT, -30), FWD);
    close(f.y, -0.5);
    close(f.z, -Math.cos(Math.PI / 6));
  });
  it("multiply applies the right-hand rotation first", () => {
    const q = qMul(qAxisAngle(UP, 90), qAxisAngle(RIGHT, -30));
    const f = qRotate(q, FWD);
    close(f.y, -0.5);
    close(f.x, -Math.cos(Math.PI / 6));
    close(f.z, 0);
  });
  it("inverse undoes a rotation", () => {
    const q = qMul(qAxisAngle(UP, 37), qAxisAngle(RIGHT, 12));
    closeV(qRotate(qMul(qInverse(q), q), { x: 1, y: 2, z: 3 }), { x: 1, y: 2, z: 3 });
    sameRot(qMul(q, qInverse(q)), { w: 1, x: 0, y: 0, z: 0 });
  });
  it("yawOfRotation reads the heading of -z forward, ignoring tilt", () => {
    close(yawOfRotation(qAxisAngle(UP, 0)), 0);
    close(yawOfRotation(qAxisAngle(UP, 90)), 90);
    close(yawOfRotation(qMul(qAxisAngle(UP, -120), qAxisAngle(RIGHT, -20))), -120);
  });
});

describe("easeToward", () => {
  it("moves a fraction rate*dt of the way", () => {
    close(easeToward(0, -20, 2, 0.25), -10);
  });
  it("never overshoots (fraction capped at 1)", () => {
    expect(easeToward(0, -20, 2, 5)).toBe(-20);
  });
  it("stays put for a non-finite or negative dt", () => {
    expect(easeToward(-4, -20, 2, Number.NaN)).toBe(-4);
    expect(easeToward(-4, -20, 2, -1)).toBe(-4);
  });
});

describe("cameraRig (rig pose that puts a tracked camera on the walker)", () => {
  const want = (yaw: number, tilt: number) => qMul(qAxisAngle(UP, yaw), qAxisAngle(RIGHT, tilt));

  it("with the camera at the rig origin: rig = camera pose", () => {
    const r = cameraRig({ x: 100, z: -200 }, 0, 30, -22, { pos: { x: 0, y: 0, z: 0 }, rot: { w: 1, x: 0, y: 0, z: 0 } });
    closeV(r.pos, { x: 100, y: 0, z: -200 });
    sameRot(r.rot, want(30, -22));
    sameRot(r.camRot, want(30, -22));
  });

  it("a camera turned 90 deg inside the rig still looks down along the path (tilt is not roll)", () => {
    const cam = { pos: { x: 0, y: 0, z: 0 }, rot: qAxisAngle(UP, 90) };
    const r = cameraRig({ x: 0, z: 0 }, 0, 0, -22, cam);
    const world = qMul(r.rot, cam.rot);
    sameRot(world, want(0, -22));
    const f = qRotate(world, FWD);
    close(f.x, 0);
    expect(f.y).toBeLessThan(-0.3);
  });

  it("a camera with a local offset (height, side) lands exactly on the target at eye height", () => {
    const cam = { pos: { x: 12, y: 160, z: -5 }, rot: qMul(qAxisAngle(UP, 25), qAxisAngle(RIGHT, 8)) };
    const r = cameraRig({ x: 300, z: 400 }, 160, -70, -22, cam);
    const camWorld = qRotate(r.rot, cam.pos);
    closeV({ x: r.pos.x + camWorld.x, y: r.pos.y + camWorld.y, z: r.pos.z + camWorld.z }, { x: 300, y: 160, z: 400 });
    sameRot(qMul(r.rot, cam.rot), want(-70, -22));
  });
});

describe("followerPose (the panel while walking)", () => {
  it("sits at the offset in camera space, turned turnDeg about the camera's up", () => {
    const camRot = qAxisAngle(UP, 90);
    const p = followerPose({ x: 10, y: 150, z: 20 }, camRot, { x: 24, y: -6, z: -62 }, -18);
    // camera yaw 90: camera right (+x) becomes world -z, camera forward (-z) becomes world -x
    closeV(p.pos, { x: 10 - 62, y: 144, z: 20 - 24 });
    sameRot(p.rot, qMul(camRot, qAxisAngle(UP, -18)));
  });
});

describe("quaternion helpers (independent checks)", () => {
  it("120 deg about (1,1,1) permutes the axes x->y->z->x", () => {
    const k = 1 / Math.sqrt(3);
    const q = qAxisAngle({ x: k, y: k, z: k }, 120);
    closeV(qRotate(q, { x: 1, y: 2, z: 3 }), { x: 3, y: 1, z: 2 });
  });
  it("inverse works for a non-unit quaternion too", () => {
    const q = { w: 2, x: 0.4, y: -1.2, z: 0.6 };
    const i = qInverse(q);
    const p = qMul(q, i);
    close(p.w, 1);
    close(p.x, 0);
    close(p.y, 0);
    close(p.z, 0);
  });
  it("easeToward from a non-zero start", () => {
    close(easeToward(-4, -20, 2, 0.25), -12);
  });
});

describe("pulledHome (followers start closer to the camera for the video)", () => {
  it("moves a point to fraction k of its distance from the camera", () => {
    closeV(pulledHome({ x: 10, y: 160, z: 0 }, { x: 30, y: 140, z: -80 }, 0.75), { x: 25, y: 145, z: -60 });
  });
  it("k = 1 keeps it", () => {
    closeV(pulledHome({ x: 1, y: 2, z: 3 }, { x: 4, y: 5, z: 6 }, 1), { x: 4, y: 5, z: 6 });
  });
});

describe("rigUsable (the rig maths assume an unrotated, unscaled rig)", () => {
  const ONE = { x: 1, y: 1, z: 1 };
  it("identity rotation and scale 1 is usable (either quaternion sign)", () => {
    expect(rigUsable({ w: 1, x: 0, y: 0, z: 0 }, ONE)).toBe(true);
    expect(rigUsable({ w: -1, x: 0, y: 0, z: 0 }, ONE)).toBe(true);
  });
  it("a rotated rig is not", () => {
    expect(rigUsable(qAxisAngle(UP, 10), ONE)).toBe(false);
  });
  it("a scaled rig is not (any axis)", () => {
    const I = { w: 1, x: 0, y: 0, z: 0 };
    expect(rigUsable(I, { x: 2, y: 1, z: 1 })).toBe(false);
    expect(rigUsable(I, { x: 1, y: 0.5, z: 1 })).toBe(false);
    expect(rigUsable(I, { x: 1, y: 1, z: 1.01 })).toBe(false);
  });
  it("tolerates float noise", () => {
    expect(rigUsable({ w: 0.99999999, x: 0, y: 0.00001, z: 0 }, { x: 1.000001, y: 1, z: 1 })).toBe(true);
  });
});
