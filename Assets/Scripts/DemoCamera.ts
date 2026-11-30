// Owns: the preview-only "walking camera" wiring: while Demo walk runs, moves this object (the camera's parent rig) so the camera walks the route with the demo walker, turns with the path and looks down to the floor; moves the trip panel to the lower right while walking (pulled closer for the video); draws a world-fixed dark floor with a faint 1 m grid (preview stand-in for the mall floor) so walking shows; puts rig and panel back on a new scan or when switched off.  Talks to: core/WalkCam, core/PreviewGrid (all maths), TripController (read only), the camera and follower objects.  Must not: run on Specs (you really walk there), do pose maths itself, or change the route, the walker or any trip state.
import {Q, V3, WalkCam, cameraRig, easeToward, followerPose, yawOfRotation} from "./core/WalkCam"
import {Quad, floorQuad, gridQuads} from "./core/PreviewGrid"
import {PlanFrame} from "./core/PlanFrame"
import {TripController} from "./TripController"

/** Path ahead used for the heading (metres). */
const LOOK_AHEAD_M = 2
/** How fast the tilt eases in (per second). */
const TILT_RATE = 2
/** Followers turn this much toward you while walking (degrees). */
const FOLLOWER_TURN_DEG = -18
/** Floor and grid: half-size and spacing (metres), line width (m). */
const GRID_HALF_M = 40
const GRID_STEP_M = 1
const GRID_LINE_M = 0.02

interface Home {
  t: Transform
  pos: vec3
  rot: quat
  scale: vec3
}

const toQ = (q: quat): Q => ({w: q.w, x: q.x, y: q.y, z: q.z})
const fromQ = (q: Q): quat => new quat(q.w, q.x, q.y, q.z)
const toV = (v: vec3): V3 => ({x: v.x, y: v.y, z: v.z})
const fromV = (v: V3): vec3 => new vec3(v.x, v.y, v.z)

@component
export class DemoCamera extends BaseScriptComponent {
  @input
  @hint("Object with the TripController")
  tripObject: SceneObject
  @input
  @hint("The camera (a child of this rig)")
  camera: SceneObject
  @input
  @allowUndefined
  @hint("Objects that walk with you (the trip panel)")
  followers: SceneObject[]
  @input
  @hint("Walk the preview camera during Demo walk")
  walkCamera: boolean = true
  @input
  @hint("Look down this much while walking (degrees, negative = down) so the route and Pip are in view")
  tiltDeg: number = -22
  @input
  @hint("Followers sit this fraction of their distance from the camera (closer = bigger text in the video)")
  followerPull: number = 0.75
  @input
  @allowUndefined
  @hint("Unlit material for the preview floor and grid (none = neither)")
  gridMaterial: Material
  @input
  @hint("While walking, followers sit here in camera space (cm): lower right, out of the route's way")
  walkOffset: vec3 = new vec3(11, -9, -70)
  @input
  @hint("While walking, followers shrink to this scale")
  walkScale: number = 0.42

  private trip: TripController | null = null
  private cam = new WalkCam()
  private walking = false
  private atHome = true
  private rigHome: Home | null = null
  private homes: Home[] = []
  private tilt = 0
  private floor: RenderMeshVisual | null = null
  private grid: RenderMeshVisual | null = null
  private gridFor: PlanFrame | null = null
  private gridY = Number.NaN

  /** Read by LEAF: the camera follows the demo walker right now. */
  get active(): boolean {
    return this.walking
  }

  onAwake(): void {
    this.createEvent("OnStartEvent").bind(() => this.onStart())
    this.createEvent("LateUpdateEvent").bind(() => this.tick())
  }

  private onStart(): void {
    this.trip = this.tripObject.getComponent(TripController.getTypeName()) as TripController
    if (!global.deviceInfoSystem.isEditor()) return
    const rt = this.sceneObject.getTransform()
    this.rigHome = {t: rt, pos: rt.getWorldPosition(), rot: rt.getWorldRotation(), scale: rt.getWorldScale()}
    const camAt = this.camera.getTransform().getWorldPosition()
    for (const so of this.followers ?? []) {
      const t = so.getTransform()
      const pos = camAt.add(t.getWorldPosition().sub(camAt).uniformScale(this.followerPull))
      t.setWorldPosition(pos)
      this.homes.push({t, pos, rot: t.getWorldRotation(), scale: t.getWorldScale()})
    }
    if (this.gridMaterial) {
      // Opaque dark floor first (renders first), then the grid on it.
      this.floor = this.makeVisual("PreviewFloor", new vec4(0.12, 0.13, 0.15, 1), true)
      this.grid = this.makeVisual("PreviewFloorGrid", new vec4(0.75, 0.8, 0.85, 0.22), false)
    }
  }

  private makeVisual(name: string, color: vec4, opaque: boolean): RenderMeshVisual {
    const so = global.scene.createSceneObject(name)
    const v = so.createComponent("Component.RenderMeshVisual") as RenderMeshVisual
    const m = this.gridMaterial.clone()
    m.mainPass.baseColor = color
    m.mainPass.twoSided = true
    if (!opaque) {
      m.mainPass.blendMode = BlendMode.Normal
      m.mainPass.depthWrite = false
    }
    v.mainMaterial = m
    so.enabled = false
    return v
  }

  private tick(): void {
    const trip = this.trip
    if (!trip || !global.deviceInfoSystem.isEditor()) return
    const frame = trip.planFrame
    if (!this.walkCamera || frame === null) {
      // Switched off, or a new scan: rig and panel back home, no floor.
      this.goHome()
      this.updateFloor(null, null)
      return
    }
    this.updateFloor(frame, trip.floorFound ? trip.floorY : null)
    const walker = trip.walkerPos
    const cursor = trip.cursor
    if (!trip.demoWalking || walker === null || cursor === null) {
      this.walking = false
      return
    }
    const camT = this.camera.getTransform()
    if (!this.walking) {
      this.walking = true
      this.cam.startFrom(yawOfRotation(toQ(camT.getWorldRotation())))
    }
    const dt = getDeltaTime()
    this.tilt = easeToward(this.tilt, this.tiltDeg, TILT_RATE, dt)
    const pose = this.cam.update(frame, walker, cursor.sliceAhead(LOOK_AHEAD_M), dt)
    const home = this.rigHome!
    const local = {pos: toV(camT.getLocalPosition()), rot: toQ(camT.getLocalRotation())}
    const eyeY = home.pos.y + local.pos.y
    const r = cameraRig({x: pose.x, z: pose.z}, eyeY, pose.yawDeg, this.tilt, local)
    home.t.setWorldPosition(fromV(r.pos))
    home.t.setWorldRotation(fromQ(r.rot))
    const camPos = {x: pose.x, y: eyeY, z: pose.z}
    for (const h of this.homes) {
      const f = followerPose(camPos, r.camRot, toV(this.walkOffset), FOLLOWER_TURN_DEG)
      h.t.setWorldPosition(fromV(f.pos))
      h.t.setWorldRotation(fromQ(f.rot))
      h.t.setWorldScale(h.scale.uniformScale(this.walkScale))
    }
    this.atHome = false
  }

  private goHome(): void {
    this.walking = false
    this.tilt = 0
    this.cam.reset()
    if (this.atHome) return
    this.atHome = true
    for (const h of this.rigHome ? [this.rigHome, ...this.homes] : this.homes) {
      h.t.setWorldPosition(h.pos)
      h.t.setWorldRotation(h.rot)
      h.t.setWorldScale(h.scale)
    }
  }

  /** The dark floor and its grid on the found floor, aligned with the map (built once per scan / floor). */
  private updateFloor(frame: PlanFrame | null, floorY: number | null): void {
    if (this.grid === null || this.floor === null) return
    if (frame === null || floorY === null) {
      this.grid.sceneObject.enabled = false
      this.floor.sceneObject.enabled = false
      this.gridFor = null
      return
    }
    if (frame === this.gridFor && floorY === this.gridY) return
    this.gridFor = frame
    this.gridY = floorY
    const centre = frame.toPlan(this.camera.getTransform().getWorldPosition())
    this.grid.mesh = this.meshOf(frame, gridQuads(centre, GRID_HALF_M, GRID_STEP_M, GRID_LINE_M), 0.5)
    this.floor.mesh = this.meshOf(frame, [floorQuad(centre, GRID_HALF_M)], 0)
    this.grid.sceneObject.enabled = true
    this.floor.sceneObject.enabled = true
  }

  private meshOf(frame: PlanFrame, quads: Quad[], liftCm: number): RenderMesh {
    const mb = new MeshBuilder([
      {name: "position", components: 3},
      {name: "normal", components: 3},
      {name: "texture0", components: 2},
    ])
    mb.topology = MeshTopology.Triangles
    mb.indexType = MeshIndexType.UInt16
    const verts: number[] = []
    const idx: number[] = []
    for (const q of quads) {
      const n = verts.length / 8
      for (const p of q) {
        const w = frame.toWorld(p, liftCm)
        verts.push(w.x, w.y, w.z, 0, 1, 0, 0, 0)
      }
      idx.push(n, n + 1, n + 2, n, n + 2, n + 3)
    }
    mb.appendVerticesInterleaved(verts)
    mb.appendIndices(idx)
    mb.updateMesh()
    return mb.getMesh()
  }
}
