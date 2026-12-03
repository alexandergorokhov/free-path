// Owns: the preview-only "Auto tour" wiring: the sign's Auto tour button starts or stops core AutoTour; each frame it hands AutoTour what the trip reports and does the act it returns by pressing the same buttons a person would (sign QR, mode, typed box + Go, panel buttons).  Talks to: core/AutoTour (all story and timing), TripController (read only), YouAreHereSign, TripPanelUI (press / typeAndGo).  Must not: run on Specs, call TripController methods, or decide what happens next (core does).
import {AutoTour, TourAct, TourObs} from "./core/AutoTour"
import {TripController} from "./TripController"
import {TripPanelUI} from "./TripPanelUI"
import {YouAreHereSign} from "./YouAreHereSign"

@component
export class AutoTourDriver extends BaseScriptComponent {
  private tour = new AutoTour()
  private trip: TripController | null = null
  private sign: YouAreHereSign | null = null
  private panel: TripPanelUI | null = null
  private wasRunning = false
  private wired = false
  private _result: string | null = null
  private _acts = 0

  get running(): boolean {
    return this.tour.running
  }

  /** How the last tour ended: "done", or "timed out waiting for: …"; null while none has ended. */
  get result(): string | null {
    return this._result
  }

  /** Presses done by the last (or current) tour. */
  get acts(): number {
    return this._acts
  }

  onAwake(): void {
    if (!global.deviceInfoSystem.isEditor()) return
    this.createEvent("UpdateEvent").bind(() => this.tick())
  }

  private wire(): void {
    this.trip = this.sceneObject.getComponent(TripController.getTypeName()) as TripController
    for (let i = 0; i < this.sceneObject.getChildrenCount(); i++) {
      const c = this.sceneObject.getChild(i)
      this.sign = this.sign ?? (c.getComponent(YouAreHereSign.getTypeName()) as YouAreHereSign)
      this.panel = this.panel ?? (c.getComponent(TripPanelUI.getTypeName()) as TripPanelUI)
    }
    if (!this.trip || !this.sign || !this.panel) {
      print("[AutoTour] missing TripController, sign or panel: off")
      return
    }
    this.sign.onAutoTour.add(() => {
      if (this.tour.running) this.tour.stop()
      else this.tour.start(getTime())
      print(`[AutoTour] ${this.tour.running ? "started" : "stopped"}`)
    })
  }

  private tick(): void {
    // Wired on the first frame, once the trip's children (sign, panel) exist.
    if (!this.wired) {
      this.wired = true
      this.wire()
    }
    if (!this.trip || !this.sign || !this.panel) return
    if (this.tour.running !== this.wasRunning) {
      this.wasRunning = this.tour.running
      this.sign.setTourLabel(this.tour.running ? "■ Stop tour" : "▶ Auto tour (preview)")
      if (this.tour.running) {
        this._result = null
        this._acts = 0
      } else {
        this._result = this.tour.failed ?? "done"
        print(`[AutoTour] ${this._result}`)
      }
    }
    if (!this.tour.running) return
    const act = this.tour.tick(this.observe())
    if (act) this.act(act)
  }

  private observe(): TourObs {
    const t = this.trip!
    const c = t.cursor
    const next = c ? c.next() : null
    return {
      nowS: getTime(),
      floorFound: t.floorFound,
      arrived: c !== null && c.status === "arrived",
      atRide: next !== null && next.kind === "ride" && next.distanceM < 0.05,
      walking: t.demoWalking,
      guideOn: t.guideOn,
      answers: t.answers,
      cue: t.lastCue,
      headsUps: t.headsUps,
    }
  }

  private act(a: TourAct): void {
    this._acts += 1
    print(`[AutoTour] ${a.kind === "type" ? `type "${a.text}"` : a.kind === "press" ? a.button : a.kind}`)
    if (a.kind === "scan") this.sign!.scan()
    else if (a.kind === "mode") this.panel!.press(`Mode-${a.mode}`)
    else if (a.kind === "type") this.panel!.typeAndGo(a.text)
    else if (!this.panel!.press(a.button)) print(`[AutoTour] ${a.button} is not showing`)
  }
}
