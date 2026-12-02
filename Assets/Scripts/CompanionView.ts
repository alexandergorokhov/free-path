// Owns: drawing the companion dog (Pip): place it on the floor at the pacer's pose, turn it (travel direction or toward you), play one Shiba clip at a time, a caption bubble above it (square glass box, GlassStyle).  Talks to: core CompanionPacer pose + CompanionAnim (read), PlanFrame, the model's AnimationPlayer, the camera.  Must not: decide where the dog goes, what it says, or which anim (core does).
import {CompanionPose} from "./core/CompanionPacer"
import {ChatState, LogicalAnim, SHIBA_CLIPS, chooseAnim} from "./core/CompanionAnim"
import {PlanFrame} from "./core/PlanFrame"
import {glassText} from "./GlassStyle"

/** Position smoothing (per second) so the dog glides instead of snapping each frame. */
const FOLLOW_RATE = 8
const TURN_RATE = 6
/** Longest one-shot clip we use (Jump_ToIdle is about 1.33 s). */
const ONE_SHOT_S = 1.4
/** The caption reads like the panel text at this distance (cm) at scale 1; it grows beyond it, up to the max scale. */
const CAPTION_READ_CM = 65
const CAPTION_MAX_SCALE = 7

@component
export class CompanionView extends BaseScriptComponent {
  @input
  @hint("Camera (your head): the dog turns toward you when it waits or talks")
  camera: SceneObject
  @input
  @hint("Uniform scale of the dog model (the GLB's units)")
  modelScale: number = 1
  @input
  @hint("Caption text above the dog (optional)")
  @allowUndefined
  caption: Text

  private player: AnimationPlayer | null = null
  private model: SceneObject | null = null
  private _anim: LogicalAnim | "" = ""
  private _visible = false
  private placed = false
  /** A one-shot clip (trick, happy) plays to the end before another anim may start. */
  private holdUntil = 0

  /** Read by LEAF. */
  get anim(): string {
    return this._anim
  }
  get visible(): boolean {
    return this._visible
  }
  /** Clip names on the model, read by LEAF. */
  get clipNames(): string[] {
    if (!this.player) return []
    return this.player.getActiveClips().concat(this.player.getInactiveClips())
  }
  /** World y of the dog's feet, read by LEAF (cm). */
  get feetY(): number {
    return this.sceneObject.getTransform().getWorldPosition().y
  }
  get captionText(): string {
    return this.caption ? this.caption.text : ""
  }

  onAwake(): void {
    if (!this.caption) this.caption = this.makeCaption()
    this.model = this.sceneObject.getChildrenCount() > 0 ? this.sceneObject.getChild(0) : null
    if (this.model) this.model.getTransform().setLocalScale(vec3.one().uniformScale(this.modelScale))
    this.player = this.findPlayer(this.sceneObject)
    if (this.player) this.player.stopAll()
    this.hide()
  }

  /** A small text bubble 55 cm above the dog's feet. */
  private makeCaption(): Text {
    const so = global.scene.createSceneObject("Caption")
    so.setParent(this.sceneObject)
    so.getTransform().setLocalPosition(new vec3(0, 60, 0))
    const t = so.createComponent("Component.Text") as Text
    t.size = 36
    t.horizontalAlignment = HorizontalAlignment.Center
    t.verticalAlignment = VerticalAlignment.Bottom
    t.horizontalOverflow = HorizontalOverflow.Wrap
    t.layoutRect = Rect.create(-14, 14, 0, 10)
    t.textFill.color = new vec4(1, 0.9, 0.65, 1)
    glassText(t, 1.2)
    t.text = ""
    return t
  }

  private findPlayer(so: SceneObject): AnimationPlayer | null {
    const p = so.getComponent("Component.AnimationPlayer") as AnimationPlayer
    if (p) return p
    for (let i = 0; i < so.getChildrenCount(); i++) {
      const r = this.findPlayer(so.getChild(i))
      if (r) return r
    }
    return null
  }

  hide(): void {
    this._visible = false
    this.placed = false
    this._anim = ""
    this.holdUntil = 0
    if (this.model) this.model.enabled = false
    if (this.caption) this.caption.sceneObject.enabled = false
  }

  /** One frame: place the dog at the pose (on the floor at frame.floorY) and play the right clip. */
  render(frame: PlanFrame, pose: CompanionPose, chat: ChatState): void {
    if (this.model && !this.model.enabled) this.model.enabled = true
    this._visible = true
    const t = this.sceneObject.getTransform()
    const w = frame.toWorld(pose.point)
    const target = new vec3(w.x, w.y, w.z)
    const dt = getDeltaTime()
    if (!this.placed || pose.jumped) {
      t.setWorldPosition(target)
      this.placed = true
    } else {
      t.setWorldPosition(vec3.lerp(t.getWorldPosition(), target, Math.min(1, FOLLOW_RATE * dt)))
    }

    let dir: vec3
    if (pose.facePerson) {
      const cam = this.camera.getTransform().getWorldPosition()
      dir = new vec3(cam.x - target.x, 0, cam.z - target.z)
    } else {
      const ahead = frame.toWorld({x: pose.point.x + pose.heading.x, y: pose.point.y + pose.heading.y})
      dir = new vec3(ahead.x - w.x, 0, ahead.z - w.z)
    }
    if (dir.length > 1e-3) {
      const want = quat.lookAt(dir.normalize(), vec3.up())
      t.setWorldRotation(quat.slerp(t.getWorldRotation(), want, Math.min(1, TURN_RATE * dt)))
    }

    this.play(chooseAnim(pose.state, chat))

    // Caption faces you.
    if (this.caption && this.caption.sceneObject.enabled) {
      const ct = this.caption.sceneObject.getTransform()
      const cam = this.camera.getTransform().getWorldPosition()
      const at = ct.getWorldPosition()
      const back = new vec3(cam.x - at.x, 0, cam.z - at.z)
      if (back.length > 1e-3) ct.setWorldRotation(quat.lookAt(back.normalize(), vec3.up()))
      // Same reading size as the panel text wherever Pip is: grow with distance.
      const k = Math.min(CAPTION_MAX_SCALE, Math.max(1, cam.distance(at) / CAPTION_READ_CM))
      ct.setWorldScale(vec3.one().uniformScale(k))
    }
  }

  /** Caption bubble (one sentence at a time); empty hides it. */
  say(text: string): void {
    if (!this.caption) return
    if (this.caption.text === text && this.caption.sceneObject.enabled === (text !== "" && this._visible)) return
    this.caption.text = text
    this.caption.sceneObject.enabled = text !== "" && this._visible
  }

  private play(anim: LogicalAnim): void {
    if (anim === this._anim || !this.player) return
    if (getTime() < this.holdUntil) return
    this._anim = anim
    const {clip, loop} = SHIBA_CLIPS[anim]
    const c = this.player.getClip(clip)
    if (!c) return
    this.player.stopAll()
    c.playbackMode = loop ? PlaybackMode.Loop : PlaybackMode.Single
    this.player.setClipEnabled(clip, true)
    this.player.playClipAt(clip, 0)
    if (!loop) this.holdUntil = getTime() + ONE_SHOT_S
  }
}

