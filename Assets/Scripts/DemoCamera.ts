// Owns: the preview-only "walking camera": while Demo walk runs, moves this object (the camera's parent rig) so the camera walks the route with the demo walker and turns with the path; carries the trip panel along; puts everything back on a new scan.  Talks to: core/WalkCam, TripController (read only), the camera and follower objects.  Must not: run on Specs (you really walk there), change the route, the walker or any trip state.
import {WalkCam, rigPose} from "./core/WalkCam"
import {TripController} from "./TripController"

/** Path ahead used for the heading (metres). */
const LOOK_AHEAD_M = 2

interface Start {
  t: Transform
  pos: vec3
  rot: quat
}

function yawOf(rot: quat): number {
  const f = rot.multiplyVec3(new vec3(0, 0, -1))
  return (Math.atan2(-f.x, -f.z) * 180) / Math.PI
}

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

  private trip: TripController | null = null
  private cam = new WalkCam()
  private walking = false
  private moved = false
  private starts: Start[] = []
  private rigY = 0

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
    this.rigY = this.sceneObject.getTransform().getWorldPosition().y
    for (const so of this.followers ?? []) {
      const t = so.getTransform()
      this.starts.push({t, pos: t.getWorldPosition(), rot: t.getWorldRotation()})
    }
  }

  private tick(): void {
    const trip = this.trip
    if (!trip || !this.walkCamera || !global.deviceInfoSystem.isEditor()) return
    const frame = trip.planFrame
    if (frame === null) {
      // New scan (or none yet): back where you started.
      if (this.moved) this.place(0, 0, 0)
      this.walking = false
      return
    }
    const walker = trip.walkerPos
    const cursor = trip.cursor
    const on = trip.demoWalking && walker !== null && cursor !== null
    if (!on) {
      this.walking = false
      return
    }
    const camT = this.camera.getTransform()
    if (!this.walking) {
      this.walking = true
      this.cam.startFrom(yawOf(camT.getWorldRotation()))
    }
    const pose = this.cam.update(frame, walker!, cursor!.sliceAhead(LOOK_AHEAD_M), getDeltaTime())
    const local = camT.getLocalPosition()
    const r = rigPose({x: pose.x, z: pose.z}, pose.yawDeg, {x: local.x, z: local.z, yawDeg: yawOf(camT.getLocalRotation())})
    this.place(r.x, r.z, r.yawDeg)
  }

  /** Rig at (x, z) turned by yawDeg; followers keep their start pose relative to it. */
  private place(x: number, z: number, yawDeg: number): void {
    const rot = quat.angleAxis((yawDeg * Math.PI) / 180, vec3.up())
    const pos = new vec3(x, this.rigY, z)
    const t = this.sceneObject.getTransform()
    t.setWorldPosition(pos)
    t.setWorldRotation(rot)
    for (const s of this.starts) {
      s.t.setWorldPosition(pos.add(rot.multiplyVec3(s.pos.sub(new vec3(0, this.rigY, 0)))))
      s.t.setWorldRotation(rot.multiply(s.rot))
    }
    this.moved = x !== 0 || z !== 0 || yawDeg !== 0
  }
}
