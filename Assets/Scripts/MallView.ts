// Owns: the preview-only mall mock-up wiring: draws the floor you are on (plate, corridors, open storefronts, lift shafts, the desk, stair / escalator markers), a name sign over each door and the furniture inside each shop (CC0 models, fitted to size), in light colours only (Specs is an additive display: dark renders see-through), with a "Mall mock-up (preview only)" label.  Talks to: core/MallLayout, core/MallMesh, core/MallProps, core/MallViewState (all shapes, placements and decisions), prop ObjectPrefabs (asset name = model key), TripController (read only), the camera.  Must not: run on Specs (the real mall is there), do layout maths or decide when to show itself, or change the map, the route or any trip state.
import {mallLayout} from "./core/MallLayout"
import {Face, MallSign, Tone, mallMesh} from "./core/MallMesh"
import {MallViewState} from "./core/MallViewState"
import {MallProp, mallProps, themeFor} from "./core/MallProps"
import {MallFloor} from "./core/MallLayout"
import {PlanFrame} from "./core/PlanFrame"
import {TripController} from "./TripController"

/** Light tones only (rgb, alpha). Floors are see-through so the route thread and the grid read on top. */
const TONES: Record<Tone, [number, number, number, number]> = {
  plate: [0.82, 0.84, 0.86, 0.35],
  corridor: [0.93, 0.92, 0.88, 0.55],
  stairs: [1, 0.86, 0.6, 0.6],
  ramp: [0.7, 0.95, 0.75, 0.6],
  flight: [1, 0.8, 0.5, 0.7],
  wall: [0.9, 0.91, 0.94, 1],
  roof: [0.85, 0.86, 0.9, 1],
  fascia: [0.3, 0.55, 0.9, 1],
  lift: [0.8, 0.85, 0.9, 1],
  desk: [0.95, 0.85, 0.65, 1],
}
const FLAT: Tone[] = ["plate", "corridor", "stairs", "ramp", "flight"]
/** Sign text: size and object scale (world cm). */
const SIGN_SIZE = 48
const SIGN_SCALE = 6

@component
export class MallView extends BaseScriptComponent {
  @ui.label("Mall mock-up (preview only): built from the map, current floor")
  @input
  @hint("Object with the TripController")
  tripObject: SceneObject
  @input
  @hint("Unlit material; cloned per tone")
  material: Material
  @input
  @hint("Camera the 'preview only' label sits in front of")
  camera: SceneObject
  @input
  @allowUndefined
  @hint("Shop furniture models; each prefab's name is the MallProps model key (bookcaseOpen, tableRound, …)")
  propPrefabs: ObjectPrefab[]

  private trip: TripController | null = null
  private state = new MallViewState()
  private visuals = new Map<Tone, RenderMeshVisual>()
  private signRoot: SceneObject | null = null
  private label: SceneObject | null = null
  private propRoot: SceneObject | null = null

  /** Read by LEAF: how many furniture models stand in the shops now. */
  propCount = 0

  /** Read by LEAF: the floor drawn now, or null. */
  get shownFloor(): number | null {
    return this.state.shownFloor
  }
  /** Read by LEAF: the sign texts drawn now. */
  signTexts: string[] = []

  onAwake(): void {
    this.createEvent("OnStartEvent").bind(() => this.onStart())
    this.createEvent("LateUpdateEvent").bind(() => this.tick())
  }

  private onStart(): void {
    this.trip = this.tripObject.getComponent(TripController.getTypeName()) as TripController
    if (!global.deviceInfoSystem.isEditor()) return
    const t = this.sceneObject.getTransform()
    t.setWorldPosition(vec3.zero())
    t.setWorldRotation(quat.quatIdentity())
    t.setWorldScale(vec3.one())
    for (const tone of Object.keys(TONES) as Tone[]) this.visuals.set(tone, this.makeVisual(tone))
    this.signRoot = global.scene.createSceneObject("MallSigns")
    this.signRoot.setParent(this.sceneObject)
    this.propRoot = global.scene.createSceneObject("MallProps")
    this.propRoot.setParent(this.sceneObject)
    this.label = global.scene.createSceneObject("MallMockupLabel")
    this.label.setParent(this.camera)
    this.label.getTransform().setLocalPosition(new vec3(0, 13, -70))
    const lt = this.label.createComponent("Component.Text") as Text
    lt.text = "Mall mock-up (preview only)"
    lt.size = 28
    lt.depthTest = false
    // Drawn last so shop furniture in front of the camera never hides it.
    lt.renderOrder = 1000
    lt.textFill.color = new vec4(1, 0.85, 0.4, 0.9)
    lt.horizontalAlignment = HorizontalAlignment.Center
    lt.horizontalOverflow = HorizontalOverflow.Overflow
    this.outline(lt)
    this.hide()
  }

  private tick(): void {
    const trip = this.trip
    if (!trip) return
    const map = trip.venueMap
    const a = this.state.step({
      preview: global.deviceInfoSystem.isEditor() && map !== null,
      frame: trip.planFrame,
      floor: trip.currentFloor,
      floorY: trip.floorY,
    })
    if (a.hide) this.hide()
    if (a.build !== null) {
      const layout = mallLayout(map!, a.build)
      this.build(trip.planFrame!, mallMesh(layout))
      this.buildProps(trip.planFrame!, layout)
    }
  }

  private hide(): void {
    for (const v of this.visuals.values()) v.sceneObject.enabled = false
    this.clearSigns()
    this.clearProps()
    if (this.label) this.label.enabled = false
  }

  private clearProps(): void {
    if (!this.propRoot) return
    for (let i = this.propRoot.getChildrenCount() - 1; i >= 0; i--) this.propRoot.getChild(i).destroy()
    this.propCount = 0
  }

  private buildProps(frame: PlanFrame, layout: MallFloor): void {
    this.clearProps()
    const venue = this.trip!.venueData
    const missing = new Set<string>()
    for (const p of mallProps(layout, (b) => themeFor(b, venue))) {
      const prefab = (this.propPrefabs ?? []).find((x) => x && x.name === p.model)
      if (!prefab) {
        missing.add(p.model)
        continue
      }
      this.placeProp(frame, prefab.instantiate(this.propRoot!), p)
      this.propCount++
    }
    if (missing.size > 0) print(`[MallView] no prefab for: ${[...missing].join(", ")}`)
  }

  /**
   * Turns the model's front (+z) to the door, scales its longest horizontal side to the prop size, and stands its
   * footprint centre on the spot. Bounds are measured once, right after instantiating at the (unmoved) origin:
   * child transforms read after moving the root were stale in testing.
   */
  private placeProp(frame: PlanFrame, obj: SceneObject, p: MallProp): void {
    const t = obj.getTransform()
    const box = this.boundsOf(obj)
    if (box === null) return
    const size = box.max.sub(box.min)
    const k = (p.sizeM * 100) / Math.max(size.x, size.z, 1e-6)
    const at = frame.toWorld(p.at, 0)
    const ahead = frame.toWorld({x: p.at.x + p.facing.x, y: p.at.y + p.facing.y}, 0)
    const rot = quat.lookAt(new vec3(ahead.x - at.x, 0, ahead.z - at.z).normalize(), vec3.up())
    // Bottom-centre of the model in its own (unrotated, unscaled) space.
    const base = new vec3((box.min.x + box.max.x) / 2, box.min.y, (box.min.z + box.max.z) / 2)
    const off = rot.multiplyVec3(base.uniformScale(k))
    t.setWorldRotation(rot)
    // k is relative to the size measured now, which includes the prefab root's import scale (GLB roots come in at x100).
    t.setWorldScale(t.getWorldScale().uniformScale(k))
    t.setWorldPosition(new vec3(at.x - off.x, at.y + 0.5 - off.y, at.z - off.z))
  }

  private boundsOf(obj: SceneObject): {min: vec3; max: vec3} | null {
    let min = new vec3(Infinity, Infinity, Infinity)
    let max = new vec3(-Infinity, -Infinity, -Infinity)
    const visit = (so: SceneObject) => {
      const v = so.getComponent("Component.RenderMeshVisual") as RenderMeshVisual
      if (v && v.mesh) {
        const m = so.getTransform().getWorldTransform()
        const a = v.mesh.aabbMin
        const b = v.mesh.aabbMax
        for (const x of [a.x, b.x]) for (const y of [a.y, b.y]) for (const z of [a.z, b.z]) {
          const w = m.multiplyPoint(new vec3(x, y, z))
          min = vec3.min(min, w)
          max = vec3.max(max, w)
        }
      }
      for (let i = 0; i < so.getChildrenCount(); i++) visit(so.getChild(i))
    }
    visit(obj)
    return isFinite(min.x) ? {min, max} : null
  }

  private build(frame: PlanFrame, m: {faces: Face[]; signs: MallSign[]}): void {
    for (const [tone, v] of this.visuals) {
      // No roofs: the shops are open-topped so the furniture shows in overhead shots (from inside they are above eye level anyway).
      const faces = tone === "roof" ? [] : m.faces.filter((f) => f.tone === tone)
      v.sceneObject.enabled = faces.length > 0
      if (faces.length > 0) v.mesh = this.meshOf(frame, faces)
    }
    this.clearSigns()
    for (const s of m.signs) this.addSign(frame, s)
    this.signTexts = m.signs.map((s) => s.label)
    if (this.label) this.label.enabled = true
  }

  private clearSigns(): void {
    if (!this.signRoot) return
    for (let i = this.signRoot.getChildrenCount() - 1; i >= 0; i--) this.signRoot.getChild(i).destroy()
    this.signTexts = []
  }

  private addSign(frame: PlanFrame, s: MallSign): void {
    const so = global.scene.createSceneObject(`Sign ${s.label}`)
    so.setParent(this.signRoot!)
    const p = frame.toWorld(s.at, s.at.h * 100)
    const q = frame.toWorld({x: s.at.x + s.facing.x, y: s.at.y + s.facing.y}, s.at.h * 100)
    const t = so.getTransform()
    t.setWorldPosition(new vec3(p.x, p.y, p.z))
    t.setWorldRotation(quat.lookAt(new vec3(q.x - p.x, 0, q.z - p.z).normalize(), vec3.up()))
    t.setWorldScale(vec3.one().uniformScale(SIGN_SCALE))
    const text = so.createComponent("Component.Text") as Text
    text.text = s.label
    text.size = SIGN_SIZE
    text.depthTest = true
    text.textFill.color = new vec4(1, 1, 1, 1)
    this.outline(text)
    text.horizontalAlignment = HorizontalAlignment.Center
    text.verticalAlignment = VerticalAlignment.Center
    text.horizontalOverflow = HorizontalOverflow.Overflow
  }

  /** Dark outline so light text reads on the light mock-up (preview only). */
  private outline(t: Text): void {
    t.outlineSettings.enabled = true
    t.outlineSettings.size = 0.25
    t.outlineSettings.fill.color = new vec4(0.1, 0.15, 0.25, 1)
  }

  private makeVisual(tone: Tone): RenderMeshVisual {
    const so = global.scene.createSceneObject(`Mall ${tone}`)
    so.setParent(this.sceneObject)
    const v = so.createComponent("Component.RenderMeshVisual") as RenderMeshVisual
    const m = this.material.clone()
    const [r, g, b, al] = TONES[tone]
    m.mainPass.baseColor = new vec4(r, g, b, al)
    m.mainPass.twoSided = true
    m.mainPass.blendMode = BlendMode.Normal
    m.mainPass.depthWrite = !FLAT.includes(tone)
    v.mainMaterial = m
    so.enabled = false
    return v
  }

  private meshOf(frame: PlanFrame, faces: Face[]): RenderMesh {
    const mb = new MeshBuilder([
      {name: "position", components: 3},
      {name: "normal", components: 3},
      {name: "texture0", components: 2},
    ])
    mb.topology = MeshTopology.Triangles
    mb.indexType = MeshIndexType.UInt16
    const verts: number[] = []
    const idx: number[] = []
    for (const f of faces) {
      const n = verts.length / 8
      for (const p of f.pts) {
        const w = frame.toWorld(p, p.h * 100)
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
