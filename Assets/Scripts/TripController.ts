// Owns: wiring the sign, trip panel and route view to core (TripFlow, RouteCursor, PlanFrame, FloorLevel, IntentRouter, KeepAlive); feeding your position each frame; voice in (Specs) and the typed box (preview); preview stand-ins (floor height, demo walk, ride button, lift-out control).  Talks to: core/*, YouAreHereSign, TripPanelUI, RouteView (children), VoiceListener, the camera.  Must not: route, match phrases, measure progress or decide arrival itself; all of that lives in core.
import {validateMap} from "./core/MapValidator"
import {DEMO_MALL} from "./core/maps/demoMall"
import {TripFlow} from "./core/TripFlow"
import {MapNode, Mode, VenueMap} from "./core/MapTypes"
import {nearestNode, placesOf} from "./core/RouteModel"
import {Command, IntentRouter} from "./core/IntentRouter"
import {KeepAlive} from "./core/KeepAlive"
import {VoiceListener} from "./VoiceListener"
import {Ahead, OkRoute, RouteCursor} from "./core/RouteCursor"
import {PlanFrame} from "./core/PlanFrame"
import {FloorLevel} from "./core/FloorLevel"
import {P2} from "./core/RouteShapes"
import {TripPanelUI} from "./TripPanelUI"
import {YouAreHereSign} from "./YouAreHereSign"
import {RouteView} from "./RouteView"

/** Preview stand-in until World Query is checked (NOTES day-1 #6): floor = eyes − 1.5 m. */
const EYE_HEIGHT_CM = 150
const FLOOR_SAMPLE_S = 0.2
const DEMO_WALK_MPS = 2
/** Ride notice + chime when the next ride is this close. */
const RIDE_NOTICE_M = 5
/** Wait before restarting a dropped speech-to-text stream. */
const VOICE_RETRY_S = 1

@component
export class TripController extends BaseScriptComponent {
  @input
  @hint("Camera (your head): position and gaze feed the route")
  camera: SceneObject
  @input
  @allowUndefined
  @hint("Chime for ride notices and arrival")
  chime: AudioTrackAsset

  private map: VenueMap | null = null
  private _flow: TripFlow | null = null
  private sign: YouAreHereSign | null = null
  private panel: TripPanelUI | null = null
  private view: RouteView | null = null
  private frame: PlanFrame | null = null
  private _cursor: RouteCursor | null = null
  private floor = new FloorLevel()
  private lastFloorSample = -1
  private _demoWalk = false
  private simPos: P2 | null = null
  private chimedFor = ""
  private audio: AudioComponent | null = null
  private router = new IntentRouter()
  private keepAlive = new KeepAlive()
  private listener: VoiceListener | null = null
  private _muted = false
  private _lastIntent = ""

  /** Read by LEAF scenarios; null if the map failed validation. */
  get flow(): TripFlow | null {
    return this._flow
  }
  get cursor(): RouteCursor | null {
    return this._cursor
  }
  get floorFound(): boolean {
    return this.floor.found
  }
  get demoWalking(): boolean {
    return this._demoWalk
  }
  /** Kind of the last phrase heard or typed ("route", "store", "command", …). Read by LEAF. */
  get lastIntent(): string {
    return this._lastIntent
  }
  get muted(): boolean {
    return this._muted
  }
  /** Where the trip thinks you are (plan metres), or null. */
  get you(): P2 | null {
    return this.frame === null ? null : this.position()
  }

  onAwake(): void {
    const checked = validateMap(DEMO_MALL)
    if (!checked.ok) {
      print(`[Trip] map rejected: ${(checked as {errors: string[]}).errors.join("; ")}`)
      return
    }
    this.map = checked.map
    this._flow = new TripFlow(checked.map)
    if (this.chime) {
      this.audio = this.sceneObject.createComponent("Component.AudioComponent") as AudioComponent
      this.audio.audioTrack = this.chime
    }
    this.createEvent("OnStartEvent").bind(() => this.wire())
    this.createEvent("UpdateEvent").bind(() => this.tick())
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
    this.view = this.findChild<RouteView>(RouteView.getTypeName() as unknown as string)
    if (!this.sign || !this.panel || !this.view) {
      print("[Trip] missing YouAreHereSign, TripPanelUI or RouteView child")
      return
    }
    this.sign.onScan.add((code) => this.onScan(code))
    this.panel.onMode.add((mode) => this.onMode(mode))
    this.panel.onPlace.add((id) => this.onPlace(id))
    this.panel.onRide.add(() => this.onRide())
    this.panel.onDemoWalk.add(() => this.onDemoWalk())
    this.panel.onLiftOut.add(() => this.onLiftOut())
    this.panel.onTyped.add((text) => this.onHeard(text, "typed"))
    this.startVoice()
    // Hide the panel one frame later, after every UI Kit element has run its OnStart init.
    const once = this.createEvent("UpdateEvent")
    once.bind(() => {
      once.enabled = false
      this.panel!.sceneObject.enabled = false
    })
  }

  // ---- steps -------------------------------------------------------------

  private onScan(code: string): void {
    const flow = this._flow!
    const r = flow.scan(code)
    print(`[Trip] scan ${code}: ${r.ok ? "ok" : (r as {error: string}).error}`)
    if (!r.ok) return
    this.endTrip()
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
      this.startRoute()
    }
  }

  private onPlace(id: string): void {
    const flow = this._flow!
    const r = flow.choosePlace(id)
    print(`[Trip] place ${id}: ${r.ok ? flow.step : (r as {error: string}).error}`)
    if (r.ok) this.startRoute()
  }

  /** A new route from the scanned sign: you stand at its node, facing your gaze. */
  private startRoute(): void {
    const flow = this._flow!
    const cam = this.camera.getTransform()
    const p = cam.getWorldPosition()
    const look = cam.getWorldRotation().multiplyVec3(new vec3(0, 0, -1))
    const yawDeg = (Math.atan2(-look.x, -look.z) * 180) / Math.PI
    this.frame = new PlanFrame({anchorWorld: {x: p.x, z: p.z}, anchorPlan: {x: flow.start!.x, y: flow.start!.y}, yawDeg, floorY: p.y - EYE_HEIGHT_CM})
    this.floor.reset()
    this.lastFloorSample = -1
    this._demoWalk = false
    this.simPos = null
    this.useRoute("")
  }

  /** Take the flow's current route (after start, lift out, or off route). */
  private useRoute(reason: string): void {
    const flow = this._flow!
    const route = flow.route!
    const panel = this.panel!
    this.chimedFor = ""
    if (route.ok) {
      this._cursor = new RouteCursor(route as OkRoute)
      if (this.simPos !== null) this.simPos = {x: flow.start!.x, y: flow.start!.y}
      const via = route.legs.find((l) => l.kind !== "walk")?.kind
      panel.setStatus(`${reason}${flow.destination!.label}${via ? ` · via ${via}` : ""}`)
      panel.showSection("trip")
      print(`[Trip] route ${route.nodes.map((n) => n.id).join(" > ")} (${route.lengthM.toFixed(1)} m)`)
    } else {
      this._cursor = null
      this.view!.hide()
      const none = route as {reason: string; askStaff: {label?: string} | null}
      panel.setStatus(`${reason}No ${flow.mode === "stepFree" ? "step-free " : ""}way found. Please ask staff at the ${none.askStaff?.label ?? "information desk"}.`)
      panel.setTrip("", "", "", this.liftLabel(), "")
      panel.showSection("trip")
      print(`[Trip] no route: ${none.reason}`)
    }
  }

  private endTrip(): void {
    this._cursor = null
    this.frame = null
    this._demoWalk = false
    this.simPos = null
    this.view?.hide()
  }

  // ---- voice and typed box ------------------------------------------------

  /** ASR runs on Specs only; the preview gets the labelled typed box (NOTES day-1 #2). */
  private startVoice(): void {
    if (global.deviceInfoSystem.isEditor()) {
      this.panel!.setVoiceNote("Voice is Specs-only. Preview stand-in: type here")
      return
    }
    this.listener = new VoiceListener(
      (text) => this.onHeard(text, "voice"),
      () => this.onVoiceDropped(),
    )
    this.panel!.setVoiceNote(`Say "Take me to …", or type`)
    this.listener.start()
  }

  private onVoiceDropped(): void {
    if (this.keepAlive.fail(getTime()) === "giveUp") {
      this.panel!.setVoiceNote("Voice off (3 drops in a minute). Typing and pinch still work")
      print("[Trip] voice: giving up after 3 drops in 60 s")
      return
    }
    const later = this.createEvent("DelayedCallbackEvent")
    later.bind(() => this.listener?.start())
    later.reset(VOICE_RETRY_S)
  }

  /** One phrase from voice or the typed box. Core decides what it means; this only acts on it. */
  private onHeard(text: string, source: "voice" | "typed"): void {
    const flow = this._flow
    const panel = this.panel
    if (!flow || !panel || !this.map) return
    const intent = this.router.handle(text, placesOf(this.map), {source, nowS: getTime()})
    this._lastIntent = intent.kind
    print(`[Trip] heard (${source}) "${text}" → ${intent.kind}`)
    switch (intent.kind) {
      case "ignored":
        return
      case "route":
        this.goTo(intent.place)
        return
      case "route-unknown":
        panel.setStatus(`No "${intent.heard}" here. Try ${placesOf(this.map).map((p) => p.label).join(", ")}.`)
        return
      case "store":
        panel.setStatus(`Store questions are not ready yet ("${intent.query}").`)
        return
      case "chat":
        panel.setStatus(`Chat is not ready yet. Try "Take me to the cafe".`)
        return
      case "command":
        this.onCommand(intent.command)
        return
    }
  }

  /** A place asked for by name: before a mode, ask for the mode; mid-trip, re-plan from where you are. */
  private goTo(place: MapNode): void {
    const flow = this._flow!
    const panel = this.panel!
    const here = this.frame !== null ? this.hereNode() : null
    const r = flow.wantPlace(place.id)
    if (!r.ok) {
      panel.setStatus("Scan the sign first, then say where to.")
      return
    }
    if (flow.step === "pickMode") {
      panel.setStatus(`${place.label}: how do you get around?`)
      panel.showSection("mode")
      return
    }
    if (here !== null && flow.replanFrom(here.id).ok) this.useRoute("Now to ")
    else this.startRoute()
  }

  private onCommand(command: Command): void {
    const flow = this._flow!
    const panel = this.panel!
    if (command === "stop") {
      if (!flow.cancel().ok) return
      this.endTrip()
      if (flow.step === "pickPlace") {
        panel.setStatus("Stopped. Pick a place, or say where to.")
        panel.showSection("places")
      } else {
        panel.setStatus("Stopped. How do you get around?")
        panel.showSection("mode")
      }
    } else if (command === "repeat") {
      if (panel.nextStep !== "") panel.setStatus(`Next: ${panel.nextStep}`)
    } else {
      this._muted = !this._muted
      panel.setStatus(this._muted ? `Sounds off. Say "mute" again to turn them on.` : "Sounds on.")
    }
  }

  // ---- buttons -----------------------------------------------------------

  /** Preview stand-in: you rode the next lift / escalator / stairs / ramp. */
  private onRide(): void {
    const cursor = this._cursor
    if (!cursor) return
    const before = cursor.floor
    if (!cursor.ride()) return
    if (this.simPos !== null) this.simPos = cursor.sliceAhead(0)[0]
    print(`[Trip] ride: floor ${before} → ${cursor.floor}`)
  }

  private onDemoWalk(): void {
    if (!this._cursor || !this.floor.found) return
    this._demoWalk = !this._demoWalk
    if (this._demoWalk && this.simPos === null) this.simPos = this.cursor!.sliceAhead(0)[0]
    print(`[Trip] demo walk ${this._demoWalk ? "on" : "off"}`)
  }

  /** Demo control: the next lift on the route goes out of service; if none, all lifts come back. */
  private onLiftOut(): void {
    const flow = this._flow!
    const here = this.hereNode()
    if (here === null) return
    const lift = this.nextLift()
    if (lift !== null) {
      flow.setOutOfService(lift.id, true, here.id)
      print(`[Trip] ${lift.id} out of service, re-plan from ${here.id}`)
      this.useRoute(`${lift.label ?? "Lift"} out of service. `)
    } else if (flow.outOfService.length > 0) {
      for (const id of flow.outOfService) flow.setOutOfService(id, false, here.id)
      print(`[Trip] all lifts back in service`)
      this.useRoute("Lifts working again. ")
    }
  }

  // ---- per frame ---------------------------------------------------------

  private tick(): void {
    const flow = this._flow
    const frame = this.frame
    if (!flow || !frame || !this.panel || !this.view) return
    const cursor = this._cursor
    if (flow.step !== "routing" || !cursor) {
      this.panel.setTrip("", "", "", this.liftLabel(), "")
      return
    }

    const cam = this.camera.getTransform()
    const camPos = cam.getWorldPosition()
    const now = getTime()
    if (!this.floor.found) {
      if (now - this.lastFloorSample >= FLOOR_SAMPLE_S) {
        this.lastFloorSample = now
        if (this.floor.add(camPos.y - EYE_HEIGHT_CM)) frame.floorY = this.floor.y!
      }
      this.view.hide()
      this.panel.setTrip("Finding the floor…", "Preview stand-in: floor = 1.5 m below your eyes", "", this.liftLabel(), "")
      return
    }

    if (this._demoWalk && this.simPos !== null && cursor.status !== "arrived") {
      const ahead = cursor.sliceAhead(DEMO_WALK_MPS * getDeltaTime())
      this.simPos = ahead[ahead.length - 1]
    }
    const you = this.position()
    const status = cursor.update(you, now)

    if (status === "offRoute") {
      const from = nearestNode(this.map!, cursor.floor, you, new Set(flow.outOfService))
      if (from !== null && flow.replanFrom(from.id).ok) {
        print(`[Trip] off route, re-plan from ${from.id}`)
        this.useRoute("Re-routed. ")
        return
      }
    }

    const look = cam.getWorldRotation().multiplyVec3(new vec3(0, 0, -1))
    this.view.render(frame, cursor, you, frame.dirToPlan({x: look.x, y: look.y, z: look.z}))
    this.updateCard(cursor)
  }

  private updateCard(cursor: RouteCursor): void {
    const panel = this.panel!
    const dest = cursor.destination
    if (cursor.status === "arrived") {
      if (this.chimedFor !== "arrived") {
        this.chimedFor = "arrived"
        this._demoWalk = false
        this.playChime()
        panel.setStatus(`You've arrived: ${dest.label ?? dest.id}`)
        print(`[Trip] arrived at ${dest.id}`)
      }
      panel.setTrip("Arrived", `${dest.label ?? dest.id} is within 3 m`, "", this.liftLabel(), "")
      return
    }
    const pill = cursor.pill()
    const floors = pill.floors === 0 ? "" : ` · ${pill.floors} floor${pill.floors > 1 ? "s" : ""}`
    const next = cursor.next()
    let ride = ""
    if (next.kind === "ride") {
      ride = `Ride ${next.ride}${next.toFloor !== cursor.floor ? ` ↑${next.toFloor}` : ""}`
      const key = `ride:${next.at.id}`
      if (next.distanceM <= RIDE_NOTICE_M && this.chimedFor !== key) {
        this.chimedFor = key
        this.playChime()
      }
    }
    panel.setTrip(`${pill.metres} m${floors} · ${pill.minutes} min`, describeAhead(next), ride, this.liftLabel(), this._demoWalk ? "Stop walk" : "Demo walk")
  }

  // ---- helpers -----------------------------------------------------------

  private position(): P2 {
    if (this.simPos !== null) return this.simPos
    const p = this.camera.getTransform().getWorldPosition()
    return this.frame!.toPlan({x: p.x, z: p.z})
  }

  /** The map node nearest to you on your current floor. */
  private hereNode(): MapNode | null {
    if (!this.map || !this.frame) return null
    const floor = this._cursor?.floor ?? this._flow!.start!.floor
    return nearestNode(this.map, floor, this.position(), new Set(this._flow!.outOfService))
  }

  private nextLift(): MapNode | null {
    const route = this._flow!.route
    if (!route || !route.ok) return null
    const leg = route.legs.find((l) => l.kind === "lift")
    return leg ? route.nodes.find((n) => n.id === leg.from) ?? null : null
  }

  private liftLabel(): string {
    if (this.nextLift() !== null) return "Lift out"
    return this._flow!.outOfService.length > 0 ? "Lifts back" : ""
  }

  /** Plays the chime; voice heard while it plays is dropped as echo. */
  private playChime(): void {
    if (!this.audio || this._muted) return
    this.audio.play(1)
    this.router.clipStarted(getTime(), this.audio.duration > 0 ? this.audio.duration : 2)
  }
}

function describeAhead(next: Ahead): string {
  const m = Math.max(0, Math.round(next.distanceM))
  if (next.kind === "turn") return m === 0 ? `Turn ${next.side} now` : `In ${m} m, turn ${next.side}`
  if (next.kind === "ride") return `${next.ride === "lift" ? "Lift" : next.ride[0].toUpperCase() + next.ride.slice(1)} ahead in ${m} m${next.toFloor !== next.at.floor ? ` · to floor ${next.toFloor}` : ""}`
  return m === 0 ? `${next.at.label ?? "Place"} is here` : `${next.at.label ?? "Place"} in ${m} m`
}
