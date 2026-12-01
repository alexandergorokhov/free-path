// Owns: showing, hiding and moving the trip panel each frame as core/PanelDock says: in front while the menu is open; once a destination is picked it goes away on Specs (say "menu" to bring it back) and becomes a small stand-in strip low-right in the preview (typed box and demo controls, since the preview has no voice).  Talks to: core/PanelDock (all placement and visibility), TripController (read only: scanned, menuOpen), TripPanelUI (compact form), the camera.  Must not: decide placement or when the menu is open, change the panel's contents, or change trip state.
import {PanelDock} from "./core/PanelDock"
import {Q, V3} from "./core/WalkCam"
import {TripController} from "./TripController"
import {TripPanelUI} from "./TripPanelUI"

const toQ = (q: quat): Q => ({w: q.w, x: q.x, y: q.y, z: q.z})
const toV = (v: vec3): V3 => ({x: v.x, y: v.y, z: v.z})

@component
export class TripPanelDock extends BaseScriptComponent {
  @ui.label("Trip panel: in front while the menu is open; away (Specs) or a small strip (preview) once you walk")
  @input
  @hint("Object with the TripController")
  tripObject: SceneObject
  @input
  @hint("The trip panel object (with TripPanelUI)")
  panelObject: SceneObject
  @input
  @hint("The camera the panel stays with")
  camera: SceneObject

  private trip: TripController | null = null
  private ui: TripPanelUI | null = null
  private dock = new PanelDock()
  private baseScale = vec3.one()

  /** Read by LEAF: "front", "dock" or "hidden" ("off" before a scan). */
  get mode(): string {
    return this.trip?.scanned ? this.dock.mode : "off"
  }

  onAwake(): void {
    this.baseScale = this.panelObject.getTransform().getWorldScale()
    this.createEvent("OnStartEvent").bind(() => {
      this.trip = this.tripObject.getComponent(TripController.getTypeName()) as TripController
      this.ui = this.panelObject.getComponent(TripPanelUI.getTypeName()) as TripPanelUI
    })
    this.createEvent("LateUpdateEvent").bind(() => this.tick())
  }

  private tick(): void {
    const trip = this.trip
    if (!trip || !this.ui) return
    // Before a scan TripController keeps the panel off; start fresh so it appears right in front.
    if (!trip.scanned) {
      this.dock = new PanelDock()
      return
    }
    const preview = global.deviceInfoSystem.isEditor()
    const camT = this.camera.getTransform()
    const p = this.dock.update({
      menuOpen: trip.menuOpen,
      preview,
      camPos: toV(camT.getWorldPosition()),
      camRot: toQ(camT.getWorldRotation()),
      dt: getDeltaTime(),
    })
    this.ui.setCompact(this.dock.mode === "dock")
    if (this.panelObject.enabled !== p.visible) this.panelObject.enabled = p.visible
    if (!p.visible) return
    const t = this.panelObject.getTransform()
    t.setWorldPosition(new vec3(p.pos.x, p.pos.y, p.pos.z))
    t.setWorldRotation(new quat(p.rot.w, p.rot.x, p.rot.y, p.rot.z))
    t.setWorldScale(this.baseScale.uniformScale(p.scale))
  }
}
