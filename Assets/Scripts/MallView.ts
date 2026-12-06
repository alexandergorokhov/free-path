// Owns: the preview-only mall mock-up wiring: draws the floor you are on (plate, corridors with ceiling lights and benches, storefronts with glass windows, awnings and goods, glass lift shafts (the one you stand in or wait at loses its glass, which tinted the whole view), the desk, stair / escalator markers), a name sign over each door and the furniture inside each shop (CC0 models, fitted to size), each shop's sign band in its own light colour by store type, walls shaded by the way they face, in light colours only (Specs is an additive display: dark renders see-through), with a "Mall mock-up (preview only)" label.  Talks to: core/MallLayout, core/MallMesh, core/MallProps, core/MallViewState, core/LiftGlass (all shapes, placements and decisions), prop ObjectPrefabs (asset name = model key), TripController (read only), the camera.  Must not: run on Specs (the real mall is there), do layout maths or decide when to show itself, or change the map, the route or any trip state.
import {mallLayout} from "./core/MallLayout"
import {Face, MallSign, Tone, mallMesh} from "./core/MallMesh"
import {MallViewState} from "./core/MallViewState"
import {MallProp, corridorProps, mallProps, themeFor} from "./core/MallProps"
import {wallFronts} from "./core/MallFronts"
import {MallBox, MallFloor} from "./core/MallLayout"
import {DRAW, mallLayer} from "./core/DrawOrder"
import {liftAround} from "./core/LiftGlass"
import {PlanFrame} from "./core/PlanFrame"
import {TripController} from "./TripController"

/**
 * Light tones (rgb, alpha). The floor is solid (a warm stone plate, lighter walkways) so it reads as a mall, not the
 * preview's grid; the route thread still draws on top of it (flat layers write no depth).
 */
const TONES: Record<Tone, [number, number, number, number]> = {
  plate: [0.74, 0.7, 0.64, 1],
  outer: [0.8, 0.84, 0.9, 1],
  ceiling: [0.78, 0.8, 0.86, 1],
  light: [1, 0.98, 0.9, 0.95],
  corridor: [0.88, 0.86, 0.82, 1],
  stairs: [1, 0.86, 0.6, 0.6],
  ramp: [0.7, 0.95, 0.75, 0.6],
  flight: [1, 0.8, 0.5, 0.7],
  wall: [0.9, 0.91, 0.94, 1],
  backwall: [0.9, 0.9, 0.9, 1],
  glass: [0.75, 0.9, 1, 0.22],
  trim: [0.55, 0.58, 0.64, 1],
  awning: [0.6, 0.7, 0.9, 1],
  goods: [0.8, 0.8, 0.8, 1],
  door: [0.45, 0.62, 0.85, 1],
  roof: [0.85, 0.86, 0.9, 1],
  fascia: [0.3, 0.55, 0.9, 1],
  lift: [0.8, 0.85, 0.9, 1],
  desk: [0.95, 0.85, 0.65, 1],
}
/** See-through layers that write no depth (floors, flights, shop glass, ceiling lights). */
/** Tones painted in the shop's theme colour: the sign band, the awning, the back wall (lighter) and the goods (stronger). */
const THEMED: Partial<Record<Tone, (c: [number, number, number]) => [number, number, number]>> = {
  fascia: (c) => c,
  awning: (c) => c,
  backwall: (c) => [0.55 + c[0] * 0.45, 0.55 + c[1] * 0.45, 0.55 + c[2] * 0.45],
  goods: (c) => [c[0] * 0.85, c[1] * 0.85, c[2] * 0.85],
}
/** Sign band colour per shop theme (core/MallProps.themeFor): light pastels, so each shop reads apart. */
const THEME_FASCIA: Record<string, [number, number, number]> = {
  books: [0.5, 0.7, 1],
  outdoor: [0.5, 0.85, 0.6],
  convenience: [1, 0.78, 0.4],
  electronics: [0.68, 0.58, 1],
  toys: [1, 0.62, 0.72],
  cafe: [0.95, 0.62, 0.42],
  food: [0.98, 0.72, 0.4],
  beauty: [1, 0.68, 0.88],
  "home and garden": [0.55, 0.88, 0.55],
  clothing: [0.55, 0.8, 0.95],
  shoes: [0.9, 0.72, 0.5],
  general: [0.55, 0.72, 0.92],
  none: [0.75, 0.8, 0.88],
}
/** Lift shafts: a light blue glass you can see through (no depth write, like the floors). */
const LIFT_GLASS: [number, number, number, number] = [0.7, 0.85, 1, 0.28]
/** Walls get one of three shades by which way they face (a fixed light from one side), so corners read. */
const LIGHT = {x: 0.6, y: 0.8}
const SHADES = [0.78, 0.88, 1]
/** Sign text: size and object scale (world cm). */
const SIGN_SIZE = 48
// Big enough to read the shop names in a recording of the preview (at 6 they were a few pixels tall).
const SIGN_SCALE = 16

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
  /** One visual per colour group (tone, shop colour or wall shade), made on first use. */
  private visuals = new Map<string, RenderMeshVisual>()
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
    this.signRoot = global.scene.createSceneObject("MallSigns")
    this.signRoot.setParent(this.sceneObject)
    this.propRoot = global.scene.createSceneObject("MallProps")
    this.propRoot.setParent(this.sceneObject)
    this.label = global.scene.createSceneObject("MallMockupLabel")
    this.label.setParent(this.camera)
    // Low on the left, out of the way of the menu, Pip and the path (the strip docks low right).
    this.label.getTransform().setLocalPosition(new vec3(-11, -19, -70))
    const lt = this.label.createComponent("Component.Text") as Text
    lt.text = "Mall mock-up (preview only)"
    lt.size = 20
    lt.depthTest = false
    // Drawn last so shop furniture in front of the camera never hides it.
    lt.renderOrder = DRAW.label
    lt.textFill.color = new vec4(1, 0.85, 0.4, 0.9)
    lt.horizontalAlignment = HorizontalAlignment.Center
    lt.horizontalOverflow = HorizontalOverflow.Overflow
    this.outline(lt)
    this.hide()
  }

  /** Lift id -> its glass visual's key, on the floor shown; empty while hidden. */
  private liftGlass = new Map<string, string>()
  private liftBoxes: MallBox[] = []

  private tick(): void {
    const trip = this.trip
    if (!trip) return
    const map = trip.venueMap
    const a = this.state.step({
      preview: global.deviceInfoSystem.isEditor() && map !== null,
      frame: trip.mallFrame,
      floor: trip.mallFloor,
      floorY: trip.mallFloorY,
    })
    if (a.hide) this.hide()
    if (a.build !== null) {
      const layout = mallLayout(map!, a.build)
      const fronts = wallFronts(layout)
      this.build(trip.mallFrame!, mallMesh(layout, fronts.map((x) => x.box)), layout, fronts)
      this.buildProps(trip.mallFrame!, layout)
    }
    // The shaft you stand in or wait at loses its glass: from inside, the glass tinted the whole view.
    if (this.liftGlass.size > 0) {
      const at = liftAround(trip.you, this.liftBoxes)
      for (const [id, key] of this.liftGlass) {
        const v = this.visuals.get(key)
        if (v && v.sceneObject.enabled !== (id !== at)) v.sceneObject.enabled = id !== at
      }
    }
  }

  private hide(): void {
    this.liftGlass.clear()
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
    for (const p of [...mallProps(layout, (b) => themeFor(b, venue)), ...corridorProps(layout)]) {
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
    // Bottom-centre of the model as instantiated (root at the origin, with its import rotation and scale).
    const base = new vec3((box.min.x + box.max.x) / 2, box.min.y, (box.min.z + box.max.z) / 2).sub(t.getWorldPosition())
    const off = rot.multiplyVec3(base.uniformScale(k))
    // Turn on top of the import rotation, so a model authored lying down stays upright.
    t.setWorldRotation(rot.multiply(t.getWorldRotation()))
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

  private build(frame: PlanFrame, m: {faces: Face[]; signs: MallSign[]}, layout: MallFloor, fronts: {box: MallBox; theme: string}[]): void {
    const venue = this.trip!.venueData
    const theme = new Map(layout.boxes.map((b) => [b.id, themeFor(b, venue)]))
    for (const f of fronts) theme.set(f.box.id, f.theme)
    const lifts = new Set(layout.boxes.filter((b) => b.kind === "lift").map((b) => b.id))
    this.liftGlass.clear()
    this.liftBoxes = layout.boxes.filter((b) => b.kind === "lift")
    const groups = new Map<string, {rgba: [number, number, number, number]; layer: {order: number; flat: boolean}; faces: Face[]}>()
    for (const f of m.faces) {
      // No roofs: the shops are open-topped so the furniture shows in overhead shots (from inside they are above eye level anyway).
      if (f.tone === "roof") continue
      // Lift shafts are glass: you walk right up to them (and ride them), and an opaque shaft filled the whole view.
      const glass = f.boxId !== undefined && lifts.has(f.boxId)
      const [key, rgba]: [string, [number, number, number, number]] = glass ? [`lift glass ${f.boxId}`, LIFT_GLASS] : this.colourOf(f, theme)
      if (glass) this.liftGlass.set(f.boxId!, key)
      const g = groups.get(key) ?? {rgba, layer: mallLayer(f.tone, glass), faces: []}
      g.faces.push(f)
      groups.set(key, g)
    }
    for (const v of this.visuals.values()) v.sceneObject.enabled = false
    for (const [key, g] of groups) {
      const v = this.visuals.get(key) ?? this.makeVisual(key, g.rgba, g.layer)
      this.visuals.set(key, v)
      v.mesh = this.meshOf(frame, g.faces)
      v.sceneObject.enabled = true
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

  /** Colour group of a face: sign bands by shop theme, walls by the way they face, the rest by tone. */
  private colourOf(f: Face, theme: Map<string, string>): [string, [number, number, number, number]] {
    const paint = THEMED[f.tone]
    if (paint) {
      const t = theme.get(f.boxId ?? "") ?? "none"
      const [r, g, b] = paint(THEME_FASCIA[t] ?? THEME_FASCIA.none)
      return [`${f.tone} ${t}`, [r, g, b, 1]]
    }
    if (f.tone === "wall" || f.tone === "outer") {
      const dx = f.pts[1].x - f.pts[0].x
      const dy = f.pts[1].y - f.pts[0].y
      const l = Math.hypot(dx, dy) || 1
      const lit = Math.abs((-dy / l) * LIGHT.x + (dx / l) * LIGHT.y)
      const i = Math.min(SHADES.length - 1, Math.floor(lit * SHADES.length))
      const [r, g, b, a] = TONES[f.tone]
      return [`${f.tone} ${i}`, [r * SHADES[i], g * SHADES[i], b * SHADES[i], a]]
    }
    return [f.tone, TONES[f.tone]]
  }

  private makeVisual(key: string, [r, g, b, al]: [number, number, number, number], {order, flat}: {order: number; flat: boolean}): RenderMeshVisual {
    const so = global.scene.createSceneObject(`Mall ${key}`)
    so.setParent(this.sceneObject)
    const v = so.createComponent("Component.RenderMeshVisual") as RenderMeshVisual
    const m = this.material.clone()
    m.mainPass.baseColor = new vec4(r, g, b, al)
    // The ceiling shows from below only, so overhead shots still look in.
    m.mainPass.twoSided = key !== "ceiling" && key !== "light"
    m.mainPass.blendMode = BlendMode.Normal
    m.mainPass.depthWrite = !flat
    v.mainMaterial = m
    v.setRenderOrder(order)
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
