// Owns: drawing the route on the floor (thread at 50% with a slow pulse, bright chevrons for the next 3 m, off-view arrow in front of you).  Talks to: core/RouteCursor, core/PlanFrame, core/RouteShapes, core/ViewMath (all pure); TripController calls render().  Must not: route, decide progress or arrival, or read the map.
import {DRAW} from "./core/DrawOrder"
import {PlanFrame} from "./core/PlanFrame"
import {RouteCursor} from "./core/RouteCursor"
import {chevronsAlong, pathLength, ribbon, P2} from "./core/RouteShapes"
import {offViewSide} from "./core/ViewMath"

const THREAD_WIDTH_M = 0.25
const THREAD_LIFT_CM = 2
const CHEVRON_LIFT_CM = 3
const CHEVRON_SPACING_M = 0.5
const CHEVRON_HALF_WIDTH_M = 0.16
const CHEVRON_LENGTH_M = 0.22

@component
export class RouteView extends BaseScriptComponent {
  @ui.label("Route on the floor: thread, chevrons, off-view arrow")
  @input
  @hint("Unlit material; cloned for thread and chevrons")
  material: Material
  @input
  @hint("Camera the off-view arrow sits in front of")
  camera: SceneObject
  @input
  @hint("Thread colour (alpha pulses around 0.5)")
  @widget(new ColorWidget())
  threadColor: vec4 = new vec4(0.35, 0.85, 1, 0.5)
  @input
  @hint("Chevron colour")
  @widget(new ColorWidget())
  chevronColor: vec4 = new vec4(0.6, 1, 1, 1)

  private thread!: RenderMeshVisual
  private chevrons!: RenderMeshVisual
  private threadMat!: Material
  private arrowObj!: SceneObject
  private arrowText!: Text
  private threadKey = ""
  private chevronKey = ""

  /** Read by LEAF. */
  threadVisible = false
  chevronSpanM = 0
  /** Voice-guide mode: thread only (no chevrons, no arrow). */
  threadOnly = false
  chevronCount = 0
  arrowSide: "left" | "right" | null = null

  onAwake(): void {
    const t = this.sceneObject.getTransform()
    t.setWorldPosition(vec3.zero())
    t.setWorldRotation(quat.quatIdentity())
    t.setWorldScale(vec3.one())

    this.threadMat = this.material.clone()
    this.threadMat.mainPass.baseColor = this.threadColor
    const chevMat = this.material.clone()
    chevMat.mainPass.baseColor = this.chevronColor
    for (const m of [this.threadMat, chevMat]) {
      m.mainPass.blendMode = BlendMode.Normal
      m.mainPass.twoSided = true
      m.mainPass.depthWrite = false
    }
    this.thread = this.addVisual("Thread", this.threadMat)
    this.chevrons = this.addVisual("Chevrons", chevMat)
    // Fixed order: left to distance sorting, the floor plate was painted over the long thread.
    this.thread.setRenderOrder(DRAW.routeThread)
    this.chevrons.setRenderOrder(DRAW.routeChevrons)

    this.arrowObj = global.scene.createSceneObject("OffViewArrow")
    this.arrowObj.setParent(this.camera)
    this.arrowObj.getTransform().setLocalPosition(new vec3(0, -8, -70))
    this.arrowText = this.arrowObj.createComponent("Component.Text") as Text
    this.arrowText.size = 60
    this.arrowText.depthTest = false
    this.arrowText.textFill.color = new vec4(0.6, 1, 1, 1)
    this.arrowText.horizontalAlignment = HorizontalAlignment.Center
    this.arrowText.verticalAlignment = VerticalAlignment.Center
    this.hide()

    this.createEvent("UpdateEvent").bind(() => {
      if (!this.threadVisible) return
      const c = this.threadColor
      this.threadMat.mainPass.baseColor = new vec4(c.r, c.g, c.b, 0.5 + 0.12 * Math.sin(getTime() * 2))
    })
  }

  hide(): void {
    this.thread.sceneObject.enabled = false
    this.chevrons.sceneObject.enabled = false
    this.arrowObj.enabled = false
    this.threadVisible = false
    this.chevronSpanM = 0
    this.chevronCount = 0
    this.arrowSide = null
    this.threadKey = ""
    this.chevronKey = ""
  }

  /** Draw the cursor's route. `you` and `fwd` are your plan position and plan forward. */
  render(frame: PlanFrame, cursor: RouteCursor, you: P2, fwd: P2): void {
    const line = cursor.floorLine()
    const tKey = `${cursor.floor}|${frame.floorY}|${line.map((p) => `${p.x},${p.y}`).join(";")}`
    if (tKey !== this.threadKey) {
      this.threadKey = tKey
      this.thread.sceneObject.enabled = this.buildRibbon(this.thread, frame, line)
    }
    this.threadVisible = this.thread.sceneObject.enabled

    if (this.threadOnly) {
      this.chevrons.sceneObject.enabled = false
      this.chevronCount = 0
      this.chevronSpanM = 0
      this.chevronKey = ""
      this.arrowSide = null
      this.arrowObj.enabled = false
      return
    }
    const ahead = cursor.status === "arrived" ? [] : cursor.sliceAhead()
    const cKey = `${tKey}|${ahead.map((p) => `${p.x.toFixed(2)},${p.y.toFixed(2)}`).join(";")}`
    if (cKey !== this.chevronKey) {
      this.chevronKey = cKey
      const spots = chevronsAlong(ahead, CHEVRON_SPACING_M)
      this.chevronSpanM = pathLength(ahead)
      this.chevronCount = spots.length
      this.chevrons.sceneObject.enabled = this.buildChevrons(frame, spots)
    }

    const next = cursor.next()
    const side = next.kind === "arrive" && next.distanceM === 0 ? null : offViewSide(fwd, {x: next.at.x - you.x, y: next.at.y - you.y})
    this.arrowSide = side
    this.arrowObj.enabled = side !== null
    if (side !== null) this.arrowText.text = side === "left" ? "◀  look left" : "look right  ▶"
  }

  private addVisual(name: string, mat: Material): RenderMeshVisual {
    const so = global.scene.createSceneObject(name)
    so.setParent(this.sceneObject)
    const v = so.createComponent("Component.RenderMeshVisual") as RenderMeshVisual
    v.mainMaterial = mat
    return v
  }

  private newBuilder(): MeshBuilder {
    const mb = new MeshBuilder([
      {name: "position", components: 3},
      {name: "normal", components: 3},
      {name: "texture0", components: 2},
    ])
    mb.topology = MeshTopology.Triangles
    mb.indexType = MeshIndexType.UInt16
    return mb
  }

  private vert(out: number[], frame: PlanFrame, p: P2, liftCm: number, u: number, v: number): void {
    const w = frame.toWorld(p, liftCm)
    out.push(w.x, w.y, w.z, 0, 1, 0, u, v)
  }

  private buildRibbon(visual: RenderMeshVisual, frame: PlanFrame, line: P2[]): boolean {
    const edges = ribbon(line, THREAD_WIDTH_M)
    if (edges.length < 2) return false
    const mb = this.newBuilder()
    const verts: number[] = []
    const idx: number[] = []
    edges.forEach((e, i) => {
      this.vert(verts, frame, e.left, THREAD_LIFT_CM, 0, i)
      this.vert(verts, frame, e.right, THREAD_LIFT_CM, 1, i)
      if (i > 0) {
        const b = i * 2
        idx.push(b - 2, b - 1, b, b - 1, b + 1, b)
      }
    })
    mb.appendVerticesInterleaved(verts)
    mb.appendIndices(idx)
    mb.updateMesh()
    visual.mesh = mb.getMesh()
    return true
  }

  private buildChevrons(frame: PlanFrame, spots: {at: P2; dir: P2}[]): boolean {
    if (spots.length === 0) return false
    const mb = this.newBuilder()
    const verts: number[] = []
    const idx: number[] = []
    spots.forEach((s, i) => {
      const n = {x: -s.dir.y, y: s.dir.x}
      const tip = {x: s.at.x + s.dir.x * CHEVRON_LENGTH_M * 0.5, y: s.at.y + s.dir.y * CHEVRON_LENGTH_M * 0.5}
      const back = {x: s.at.x - s.dir.x * CHEVRON_LENGTH_M * 0.5, y: s.at.y - s.dir.y * CHEVRON_LENGTH_M * 0.5}
      const notch = {x: s.at.x - s.dir.x * CHEVRON_LENGTH_M * 0.1, y: s.at.y - s.dir.y * CHEVRON_LENGTH_M * 0.1}
      const l = {x: back.x + n.x * CHEVRON_HALF_WIDTH_M, y: back.y + n.y * CHEVRON_HALF_WIDTH_M}
      const r = {x: back.x - n.x * CHEVRON_HALF_WIDTH_M, y: back.y - n.y * CHEVRON_HALF_WIDTH_M}
      for (const p of [tip, l, notch, r]) this.vert(verts, frame, p, CHEVRON_LIFT_CM, 0, 0)
      const b = i * 4
      idx.push(b, b + 1, b + 2, b, b + 2, b + 3)
    })
    mb.appendVerticesInterleaved(verts)
    mb.appendIndices(idx)
    mb.updateMesh()
    this.chevrons.mesh = mb.getMesh()
    return true
  }
}
