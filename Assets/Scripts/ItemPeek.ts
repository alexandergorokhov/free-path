// Owns: the item peek: a small 3D model of the item a store answer is about, slowly turning, plus its deal chip ("Sponsored" when paid); it floats in the open menu's answer space when that is there, else in front of you.  Talks to: core/ItemFit (size and centring), item ObjectPrefabs (asset name = venue model key), the camera, the anchor object (read its position).  Must not: pick the item or the deal (core StoreQuery does), or do fit maths.
import {glassText} from "./GlassStyle"
import {fitItem} from "./core/ItemFit"

const SHOW_S = 20
const SPIN_DEG_S = 40
/** In the menu's answer space: this far in front of the panel (toward you) and above the space's centre (cm). */
const ANCHOR_FRONT_CM = 6
const ANCHOR_UP_CM = 1.5

@component
export class ItemPeek extends BaseScriptComponent {
  @input
  @hint("Camera (your head)")
  camera: SceneObject
  @input
  @hint("Item models; each prefab's name is the venue model key (mug, umbrella, …)")
  itemPrefabs: ObjectPrefab[]
  @input
  @hint("Largest side of an item peek, in cm (models come in at very different sizes)")
  itemSizeCm: number = 10
  @input
  @allowUndefined
  @hint("Optional: the open menu's empty space under a store answer; the item floats just in front of it while it is shown")
  anchor: SceneObject

  private shown: SceneObject | null = null
  /** The model hangs under this pivot, centred on it; the pivot spins, so the model turns in place. */
  private spin: SceneObject | null = null
  private chip: Text | null = null
  private hideAt = 0
  private _model = ""
  private _chipText = ""

  /** Read by LEAF. */
  get model(): string {
    return this._model
  }
  get chipText(): string {
    return this._chipText
  }
  /** Read by LEAF: the shown model's largest side now (cm), 0 when none. */
  get modelSizeCm(): number {
    if (!this.shown) return 0
    const b = this.localBoundsOf(this.shown)
    if (b === null) return 0
    const s = b.max.sub(b.min)
    const k = this.shown.getTransform().getLocalScale()
    return Math.max(s.x * k.x, s.y * k.y, s.z * k.z)
  }
  get hasModel(): boolean {
    return this.shown !== null
  }

  onAwake(): void {
    const so = global.scene.createSceneObject("DealChip")
    so.setParent(this.sceneObject)
    so.getTransform().setLocalPosition(new vec3(0, -6.5, 0))
    const t = so.createComponent("Component.Text") as Text
    t.size = 22
    t.horizontalAlignment = HorizontalAlignment.Center
    t.textFill.color = new vec4(1, 0.8, 0.35, 1)
    glassText(t, 1)
    this.chip = t
    so.enabled = false
    this.spin = global.scene.createSceneObject("Spin")
    this.spin.setParent(this.sceneObject)
    this.createEvent("UpdateEvent").bind(() => this.tick())
  }

  /** Shows the model (if we have it) and, under it, the deal chip; empty key / text hides that part. */
  show(modelKey: string | null, deal: {text: string; sponsored: boolean} | null): void {
    this.clear()
    const cam = this.camera.getTransform()
    const fwd = cam.getWorldRotation().multiplyVec3(new vec3(0, 0, -1))
    const flat = new vec3(fwd.x, 0, fwd.z).normalize()
    const right = new vec3(-flat.z, 0, flat.x)
    // In front of the open menu's left side, over the place buttons, clear of the answer above and "Take me there"
    // below (the Specs view is only about 34° wide: there is no room beside the menu).
    const at = cam.getWorldPosition().add(flat.uniformScale(45)).add(right.uniformScale(-6)).add(new vec3(0, -1.5, 0))
    this.sceneObject.getTransform().setWorldPosition(at)
    this.sceneObject.getTransform().setWorldRotation(quat.lookAt(flat.uniformScale(-1), vec3.up()))
    if (modelKey) {
      const prefab = (this.itemPrefabs ?? []).find((p) => p && p.name === modelKey)
      if (prefab) {
        this.spin!.getTransform().setLocalRotation(quat.quatIdentity())
        const obj = prefab.instantiate(this.spin!)
        this.fitSize(obj)
        this.shown = obj
        this._model = modelKey
      } else {
        print(`[Peek] no model "${modelKey}"`)
      }
    }
    // The chip labels the item: with no model the deal (and "Sponsored") is in the answer text only, so nothing floats loose over the menu.
    if (deal && this.chip && this.shown) {
      this._chipText = deal.sponsored ? `${deal.text} · Sponsored` : deal.text
      this.chip.text = this._chipText
      this.chip.sceneObject.enabled = true
    }
    this.hideAt = getTime() + SHOW_S
  }

  /**
   * Sizes the item and centres it on the spin pivot (core/ItemFit), all in local space: world transforms of a
   * just-made child read back stale here, so a fit from world bounds came out far too big or too small.
   */
  private fitSize(obj: SceneObject): void {
    const t = obj.getTransform()
    const b = this.localBoundsOf(obj)
    if (b === null) return
    const r = t.getLocalRotation()
    const f = fitItem(b.min, b.max, t.getLocalScale(), {w: r.w, x: r.x, y: r.y, z: r.z}, this.itemSizeCm)
    t.setLocalScale(new vec3(f.scale.x, f.scale.y, f.scale.z))
    t.setLocalPosition(new vec3(f.pos.x, f.pos.y, f.pos.z))
  }

  /** Bounds of every mesh under obj, in obj's own space (its local transforms chained, the root's own left out). */
  private localBoundsOf(obj: SceneObject): {min: vec3; max: vec3} | null {
    let min = new vec3(Infinity, Infinity, Infinity)
    let max = new vec3(-Infinity, -Infinity, -Infinity)
    const visit = (so: SceneObject, m: mat4) => {
      const v = so.getComponent("Component.RenderMeshVisual") as RenderMeshVisual
      if (v && v.mesh) {
        const a = v.mesh.aabbMin
        const b = v.mesh.aabbMax
        for (const x of [a.x, b.x]) for (const y of [a.y, b.y]) for (const z of [a.z, b.z]) {
          const p = m.multiplyPoint(new vec3(x, y, z))
          min = vec3.min(min, p)
          max = vec3.max(max, p)
        }
      }
      for (let i = 0; i < so.getChildrenCount(); i++) {
        const c = so.getChild(i)
        const ct = c.getTransform()
        visit(c, m.mult(mat4.compose(ct.getLocalPosition(), ct.getLocalRotation(), ct.getLocalScale())))
      }
    }
    visit(obj, mat4.identity())
    return isFinite(min.x) ? {min, max} : null
  }

  clear(): void {
    if (this.shown) this.shown.destroy()
    this.shown = null
    this._model = ""
    this._chipText = ""
    if (this.chip) this.chip.sceneObject.enabled = false
  }

  private tick(): void {
    if (this.shown && this.spin) {
      const t = this.spin.getTransform()
      t.setLocalRotation(t.getLocalRotation().multiply(quat.angleAxis((SPIN_DEG_S * getDeltaTime() * Math.PI) / 180, vec3.up())))
    }
    if ((this.shown || this._chipText) && getTime() > this.hideAt) this.clear()
    if (this.shown || this._chipText) this.followAnchor()
  }

  /** In the menu's answer space (when it is there): a little in front of the panel, facing you, model above its chip. */
  private followAnchor(): void {
    const a = this.anchor
    if (!a || !a.isEnabledInHierarchy) return
    const at = a.getTransform().getWorldPosition()
    const eye = this.camera.getTransform().getWorldPosition()
    const toEye = eye.sub(at)
    const flat = new vec3(toEye.x, 0, toEye.z).normalize()
    const pos = at.add(flat.uniformScale(ANCHOR_FRONT_CM)).add(new vec3(0, ANCHOR_UP_CM, 0))
    const t = this.sceneObject.getTransform()
    t.setWorldPosition(pos)
    t.setWorldRotation(quat.lookAt(flat, vec3.up()))
  }
}
