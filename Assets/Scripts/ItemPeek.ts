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
  itemSizeCm: number = 18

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
  get hasModel(): boolean {
    return this.shown !== null
  }

  onAwake(): void {
    const so = global.scene.createSceneObject("DealChip")
    so.setParent(this.sceneObject)
    so.getTransform().setLocalPosition(new vec3(0, -9, 0))
    const t = so.createComponent("Component.Text") as Text
    t.size = 34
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
    const at = cam.getWorldPosition().add(flat.uniformScale(45)).add(right.uniformScale(-10)).add(new vec3(0, -9, 0))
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

  /** Scales the item so its largest side is itemSizeCm and centres it on the peek point. */
  private fitSize(obj: SceneObject): void {
    const t = obj.getTransform()
    t.setLocalScale(vec3.one())
    let min = new vec3(Infinity, Infinity, Infinity)
    let max = new vec3(-Infinity, -Infinity, -Infinity)
    const visit = (so: SceneObject) => {
      const v = so.getComponent("Component.RenderMeshVisual") as RenderMeshVisual
      if (v && v.mesh) {
        const m = so.getTransform().getWorldTransform()
        const a = v.mesh.aabbMin
        const b = v.mesh.aabbMax
        for (const x of [a.x, b.x]) for (const y of [a.y, b.y]) for (const z of [a.z, b.z]) {
          const p = m.multiplyPoint(new vec3(x, y, z))
          min = vec3.min(min, p)
          max = vec3.max(max, p)
        }
      }
      for (let i = 0; i < so.getChildrenCount(); i++) visit(so.getChild(i))
    }
    visit(obj)
    const size = max.sub(min)
    const biggest = Math.max(size.x, size.y, size.z)
    if (!isFinite(biggest) || biggest <= 0) return
    const k = this.itemSizeCm / biggest
    t.setLocalScale(vec3.one().uniformScale(k))
    // Move it so the box centre sits on the peek point.
    const centre = min.add(max).uniformScale(0.5)
    const here = this.sceneObject.getTransform().getWorldPosition()
    t.setWorldPosition(t.getWorldPosition().add(here.sub(centre).uniformScale(k)))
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
