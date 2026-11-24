// Owns: wiring the sign and the trip panel to the core TripFlow (demo mall).  Talks to: core/TripFlow, core/MapValidator, YouAreHereSign, TripPanelUI (children).  Must not: route or decide anything itself; all trip logic lives in core.
import {validateMap} from "./core/MapValidator"
import {DEMO_MALL} from "./core/maps/demoMall"
import {TripFlow} from "./core/TripFlow"
import {Mode} from "./core/MapTypes"
import {TripPanelUI} from "./TripPanelUI"
import {YouAreHereSign} from "./YouAreHereSign"

@component
export class TripController extends BaseScriptComponent {
  private _flow: TripFlow | null = null
  private sign: YouAreHereSign | null = null
  private panel: TripPanelUI | null = null

  /** Read by LEAF scenarios; null if the map failed validation. */
  get flow(): TripFlow | null {
    return this._flow
  }

  onAwake(): void {
    const checked = validateMap(DEMO_MALL)
    if (!checked.ok) {
      print(`[Trip] map rejected: ${(checked as {errors: string[]}).errors.join("; ")}`)
      return
    }
    this._flow = new TripFlow(checked.map)
    this.createEvent("OnStartEvent").bind(() => this.wire())
  }

  private findChild<T>(typeName: string): T | null {
    for (let i = 0; i < this.sceneObject.getChildrenCount(); i++) {
      const c = this.sceneObject.getChild(i).getComponent(typeName as any)
      if (c) return c as unknown as T
    }
    return null
  }

  private wire(): void {
    this.sign = this.findChild<YouAreHereSign>(YouAreHereSign.getTypeName() as unknown as string)
    this.panel = this.findChild<TripPanelUI>(TripPanelUI.getTypeName() as unknown as string)
    if (!this.sign || !this.panel) {
      print("[Trip] missing YouAreHereSign or TripPanelUI child")
      return
    }
    this.sign.onScan.add((code) => this.onScan(code))
    this.panel.onMode.add((mode) => this.onMode(mode))
    this.panel.onPlace.add((id) => this.onPlace(id))
    // Hide the panel one frame later, after every UI Kit element has run its OnStart init.
    const once = this.createEvent("UpdateEvent")
    once.bind(() => {
      once.enabled = false
      this.panel!.sceneObject.enabled = false
    })
  }

  private onScan(code: string): void {
    const flow = this._flow!
    const r = flow.scan(code)
    print(`[Trip] scan ${code}: ${r.ok ? "ok" : (r as {error: string}).error}`)
    if (!r.ok) return
    const panel = this.panel!
    panel.sceneObject.enabled = true
    panel.setStatus(`You're at ${flow.start!.label ?? flow.start!.id}. How do you get around?`)
    panel.showSection("mode")
  }

  private onMode(mode: Mode): void {
    const flow = this._flow!
    const r = flow.chooseMode(mode)
    print(`[Trip] mode ${mode}: ${r.ok ? flow.step : (r as {error: string}).error}`)
    if (!r.ok) return
    const panel = this.panel!
    panel.setPlaces(flow.places.map((p) => ({id: p.id, label: p.label ?? p.id})))
    if (flow.step === "pickPlace") {
      panel.setStatus(mode === "stepFree" ? "Step-free: lifts and ramps only. Pick a place." : "Pick a place.")
      panel.showSection("places")
    } else {
      this.showRoute()
    }
  }

  private onPlace(id: string): void {
    const flow = this._flow!
    const r = flow.choosePlace(id)
    print(`[Trip] place ${id}: ${r.ok ? flow.step : (r as {error: string}).error}`)
    if (r.ok) this.showRoute()
  }

  private showRoute(): void {
    const flow = this._flow!
    const route = flow.route!
    const panel = this.panel!
    if (route.ok) {
      const via = route.legs.find((l) => l.kind !== "walk")?.kind
      const floors = route.floorsChanged === 0 ? "same floor" : `${route.floorsChanged} floor change`
      panel.setStatus(`${flow.destination!.label}: ${Math.round(route.lengthM)} m · ${floors}${via ? ` · via ${via}` : ""}`)
      print(`[Trip] route ${route.nodes.map((n) => n.id).join(" > ")} (${route.lengthM.toFixed(1)} m)`)
    } else {
      const none = route as {reason: string; askStaff: {label?: string} | null}
      panel.setStatus(`No ${flow.mode === "stepFree" ? "step-free " : ""}way found. Please ask staff at the ${none.askStaff?.label ?? "information desk"}.`)
      print(`[Trip] no route: ${none.reason}`)
    }
  }
}
