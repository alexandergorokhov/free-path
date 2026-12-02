// Owns: the item peek: a small 3D model of the item a store answer is about, floating in front of you and slowly turning, plus its deal chip ("Sponsored" when paid).  Talks to: item ObjectPrefabs (asset name = venue model key), the camera.  Must not: pick the item or the deal (core StoreQuery does).
import {glassText} from "./GlassStyle"

const SHOW_S = 12
const SPIN_DEG_S = 40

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

  private shown: SceneObject | null = null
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
    const k = this.shown.getTransform().getWorldScale()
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
    this.createEvent("UpdateEvent").bind(() => this.tick())
  }

  /** Shows the model (if we have it) and the deal chip; empty key / text hides that part. */
  show(modelKey: string | null, deal: {text: string; sponsored: boolean} | null): void {
    this.clear()
    const cam = this.camera.getTransform()
    const fwd = cam.getWorldRotation().multiplyVec3(new vec3(0, 0, -1))
    const flat = new vec3(fwd.x, 0, fwd.z).normalize()
    const right = new vec3(-flat.z, 0, flat.x)
    // In front of the open menu, over its lower part (the Specs view is only about 34° wide: there is no room beside it).
    const at = cam.getWorldPosition().add(flat.uniformScale(45)).add(right.uniformScale(-5)).add(new vec3(0, -2, 0))
    this.sceneObject.getTransform().setWorldPosition(at)
    this.sceneObject.getTransform().setWorldRotation(quat.lookAt(flat.uniformScale(-1), vec3.up()))
    if (modelKey) {
      const prefab = (this.itemPrefabs ?? []).find((p) => p && p.name === modelKey)
      if (prefab) {
        const obj = prefab.instantiate(this.sceneObject)
        this.fitSize(obj)
        this.shown = obj
        this._model = modelKey
      } else {
        print(`[Peek] no model "${modelKey}"`)
      }
    }
    if (deal && this.chip) {
      this._chipText = deal.sponsored ? `${deal.text} · Sponsored` : deal.text
      this.chip.text = this._chipText
      this.chip.sceneObject.enabled = true
    }
    this.hideAt = getTime() + SHOW_S
  }

  /**
   * Scales the item so its largest side is itemSizeCm and centres it on the peek point. Measured in the model's own
   * space (its local transforms chained): world transforms of a just-made or just-scaled child read back stale here,
   * so a fit from world bounds came out far too big or too small. Keeps the prefab root's import scale (GLB roots
   * come in at x100) and multiplies it.
   */
  private fitSize(obj: SceneObject): void {
    const t = obj.getTransform()
    const b = this.localBoundsOf(obj)
    if (b === null) return
    const size = b.max.sub(b.min)
    const rootScale = t.getWorldScale()
    const biggest = Math.max(size.x * rootScale.x, size.y * rootScale.y, size.z * rootScale.z)
    if (!isFinite(biggest) || biggest <= 0) return
    const scale = rootScale.uniformScale(this.itemSizeCm / biggest)
    t.setWorldScale(scale)
    // Put the box centre on the peek point: root = here - rotation * (centre * scale).
    const c = b.min.add(b.max).uniformScale(0.5)
    const off = t.getWorldRotation().multiplyVec3(new vec3(c.x * scale.x, c.y * scale.y, c.z * scale.z))
    t.setWorldPosition(this.sceneObject.getTransform().getWorldPosition().sub(off))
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
    if (this.shown) {
      const t = this.shown.getTransform()
      t.setLocalRotation(t.getLocalRotation().multiply(quat.angleAxis((SPIN_DEG_S * getDeltaTime() * Math.PI) / 180, vec3.up())))
    }
    if ((this.shown || this._chipText) && getTime() > this.hideAt) this.clear()
  }
}
