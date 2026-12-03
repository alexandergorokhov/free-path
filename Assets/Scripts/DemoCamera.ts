// Owns: the preview-only "walking camera" wiring: while Demo walk runs, moves this object (the camera's parent rig) so the camera walks the route with the demo walker, turns with the path and looks down to the floor; draws a world-fixed faint 1 m floor grid (preview stand-in for the mall floor) so walking shows (no dark floor: Specs is an additive display, dark renders as see-through); puts the rig back on a new scan or when switched off (the trip panel is placed by TripPanelDock).  Talks to: core/WalkCam, core/PreviewGrid, core/DemoCamState (all maths and decisions), TripController (read only), the camera.  Must not: run on Specs (you really walk there), do pose maths or decide state itself, or change the route, the walker or any trip state.
import {Q, V3, WalkCam, cameraRig, easeToward, rigUsable, yawOfRotation} from "./core/WalkCam"
import {DemoCamState} from "./core/DemoCamState"
import {Quad, gridQuads} from "./core/PreviewGrid"
import {PlanFrame} from "./core/PlanFrame"
import {TripController} from "./TripController"

/** Path ahead used for the heading (metres). */
const LOOK_AHEAD_M = 2
/** How fast the tilt eases in (per second). */
const TILT_RATE = 2
/** Grid: half-size and spacing (metres), line width (m). */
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
  @hint("Walk the preview camera during Demo walk")
  walkCamera: boolean = true
  @input
  @hint("Look down this much while walking (degrees, negative = down) so the route and Pip are in view")
  tiltDeg: number = -13
  @input
  @allowUndefined
  @hint("Unlit material for the preview floor grid (none = no grid)")
  gridMaterial: Material

  private trip: TripController | null = null
  private cam = new WalkCam()
  private state = new DemoCamState()
  private rigHome: Home | null = null
  private tilt = 0
  private grid: RenderMeshVisual | null = null

  /** Read by LEAF: the camera follows the demo walker right now. */
  get active(): boolean {
    return this.state.walking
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
    if (!rigUsable(toQ(this.rigHome.rot), toV(this.rigHome.scale))) {
      print("[DemoCamera] CameraRig must have no rotation and scale 1; walking camera off")
      this.walkCamera = false
    }
    if (this.gridMaterial) {
      this.grid = this.makeVisual("PreviewFloorGrid", new vec4(0.75, 0.8, 0.85, 0.22))
    }
  }

  private makeVisual(name: string, color: vec4): RenderMeshVisual {
    const so = global.scene.createSceneObject(name)
    const v = so.createComponent("Component.RenderMeshVisual") as RenderMeshVisual
    const m = this.gridMaterial.clone()
    m.mainPass.baseColor = color
    m.mainPass.twoSided = true
    m.mainPass.blendMode = BlendMode.Normal
    m.mainPass.depthWrite = false
    v.mainMaterial = m
    so.enabled = false
    return v
  }

  private tick(): void {
    const trip = this.trip
    if (!trip || !global.deviceInfoSystem.isEditor()) return
    const frame = trip.planFrame
    const walker = trip.walkerPos
    const cursor = trip.cursor
    const act = this.state.step({
      enabled: this.walkCamera,
      frame,
      walking: trip.demoWalking && walker !== null && cursor !== null,
      floorY: trip.floorFound ? trip.floorY : null,
    })
    if (act.goHome) this.goHome()
    if (act.hideGrid && this.grid) this.grid.sceneObject.enabled = false
    if (act.rebuildGrid && this.grid && frame) this.buildGrid(frame)
    if (!act.follow) return
    const camT = this.camera.getTransform()
    if (act.startWalk) this.cam.startFrom(yawOfRotation(toQ(camT.getWorldRotation())))
    const dt = getDeltaTime()
    this.tilt = easeToward(this.tilt, this.tiltDeg, TILT_RATE, dt)
    const pose = this.cam.update(frame!, walker!, cursor!.sliceAhead(LOOK_AHEAD_M), dt)
    const local = {pos: toV(camT.getLocalPosition()), rot: toQ(camT.getLocalRotation())}
    const home = this.rigHome!
    // Eye height as tracking reports it now (the rig is unrotated and unscaled at home).
    const eyeY = home.pos.y + local.pos.y
    const r = cameraRig({x: pose.x, z: pose.z}, eyeY, pose.yawDeg, this.tilt, local)
    home.t.setWorldPosition(fromV(r.pos))
    home.t.setWorldRotation(fromQ(r.rot))
  }

  private goHome(): void {
    this.tilt = 0
    this.cam.reset()
    const h = this.rigHome
    if (!h) return
    h.t.setWorldPosition(h.pos)
    h.t.setWorldRotation(h.rot)
    h.t.setWorldScale(h.scale)
  }

  /** The grid on the found floor, aligned with the map. */
  private buildGrid(frame: PlanFrame): void {
    const centre = frame.toPlan(this.camera.getTransform().getWorldPosition())
    this.grid!.mesh = this.meshOf(frame, gridQuads(centre, GRID_HALF_M, GRID_STEP_M, GRID_LINE_M), 0.5)
    this.grid!.sceneObject.enabled = true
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
