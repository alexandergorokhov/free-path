// Owns: wiring the sign, trip panel and route view to core (TripFlow, RouteCursor, PlanFrame, FloorLevel, IntentRouter, KeepAlive); feeding your position each frame; voice in (Specs) and the typed box (preview); preview stand-ins (floor height, demo walk, ride button, lift-out control).  Talks to: core/*, YouAreHereSign, TripPanelUI, RouteView (children), VoiceListener, the camera.  Must not: route, match phrases, measure progress or decide arrival itself; all of that lives in core.
import {validateMap} from "./core/MapValidator"
import {DEMO_MALL} from "./core/maps/demoMall"
import {TripFlow} from "./core/TripFlow"
import {MapNode, Mode, VenueMap} from "./core/MapTypes"
import {nearestNode, nodeForSign, placesOf} from "./core/RouteModel"
import {Command, IntentRouter} from "./core/IntentRouter"
import {KeepAlive} from "./core/KeepAlive"
import {VoiceListener} from "./VoiceListener"
import {CompanionPacer, personOf} from "./core/CompanionPacer"
import {ChatState} from "./core/CompanionAnim"
import {CompanionView} from "./CompanionView"
import {ChatAnswer, CompanionChat} from "./core/CompanionChat"
import {PipState} from "./core/PipPrompt"
import {NO_LLM, lensTimer} from "./ChatPorts"
import {CueScheduler} from "./core/CueScheduler"
import {Cue, GuideEvent, NEW_DESTINATION, eventCue, lineCue, routeStart} from "./core/CuePhrases"
import {HEADS_UP_LABEL, ObstacleDecider, SimulatedHitSource} from "./core/ObstacleDecider"
import {signedAngleDeg} from "./core/ViewMath"
import {VoiceOut} from "./VoiceOut"
import {validateVenue} from "./core/VenueValidator"
import {DEMO_VENUE} from "./core/maps/demoVenue"
import {ITEM_MODEL_KEYS, Venue} from "./core/VenueTypes"
import {askStore, storeTargets} from "./core/StoreQuery"
import {factLines, replyGuard} from "./core/FactGuard"
import {StoreAsk} from "./core/IntentRouter"
import {ItemPeek} from "./ItemPeek"
import {Ahead, OkRoute, RouteCursor} from "./core/RouteCursor"
import {PlanFrame} from "./core/PlanFrame"
import {FloorLevel} from "./core/FloorLevel"
import {MenuState} from "./core/MenuState"
import {P2} from "./core/RouteShapes"
import {TripPanelUI} from "./TripPanelUI"
import {YouAreHereSign} from "./YouAreHereSign"
import {signShown} from "./core/SignShown"
import {RouteView} from "./RouteView"

/** Preview stand-in until World Query is checked (NOTES day-1 #6): floor = eyes − 1.5 m. */
const EYE_HEIGHT_CM = 150
/** Preview: build the mall mock-up this long after start (s), once the camera has settled. */
const PRE_SCAN_MALL_S = 0.3
const FLOOR_SAMPLE_S = 0.2
const DEMO_WALK_MPS = 2
/** Ride notice + chime when the next ride is this close. */
const RIDE_NOTICE_M = 5
/** At most one off-route re-plan this often (seconds). */
const REPLAN_MIN_S = 8
/** Seconds each caption sentence stays up. */
const CAPTION_S = 2.6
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
  @input
  @allowUndefined
  @hint("Pre-made voice clips (Assets/Audio/voice); asset name = clip key")
  voiceClips: AudioTrackAsset[]

  private map: VenueMap | null = null
  private _flow: TripFlow | null = null
  private sign: YouAreHereSign | null = null
  private panel: TripPanelUI | null = null
  private view: RouteView | null = null
  private frame: PlanFrame | null = null
  private _cursor: RouteCursor | null = null
  private floor = new FloorLevel()
  private menu = new MenuState()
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
  private pacer = new CompanionPacer()
  private dog: CompanionView | null = null
  private chatState: ChatState = "idle"
  private chat: CompanionChat | null = null
  private _lastAnswer: ChatAnswer | null = null
  private _answers = 0
  private captionStop: (() => void) | null = null
  private voice: VoiceOut | null = null
  private guide = new CueScheduler()
  private _guideOn = false
  private guideEvents: GuideEvent[] = []
  private repeatAsked = false
  private _lastCue = ""
  private obstacle = new ObstacleDecider()
  /** Demo control "Fake obstacle" (labelled). World Query hits on Specs: not wired yet (NOTES day-1 #6). */
  private fakeHits = new SimulatedHitSource()
  private _headsUps = 0
  private fakeObstacleUntil = 0
  /** The floor you were last on (kept through "stop"). */
  private youFloor: number | null = null
  private lastReplanS = -1e9
  private cardFloor: number | null = null
  private venue: Venue | null = null
  private peek: ItemPeek | null = null
  /** Frame from the last scan, before any route (preview mall only). */
  private scanFrame: PlanFrame | null = null
  private scanFloor: number | null = null
  private lastStoreId: string | null = null
  private offerNode: string | null = null
  private _lastStoreText = ""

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
  /** Plan ↔ world frame from the last scan; null before a route starts (read by DemoCamera). */
  get planFrame(): PlanFrame | null {
    return this.frame
  }
  /** The trip menu is up (MenuState; read by TripPanelDock and LEAF). */
  get menuOpen(): boolean {
    return this.menu.open
  }
  /** A sign has been scanned (the panel is in use; read by TripPanelDock). */
  get scanned(): boolean {
    return this._flow?.start != null
  }
  /** The checked store data, or null (read by MallView for each shop's look). */
  get venueData(): Venue | null {
    return this.venue
  }
  /** The checked venue map, or null if it failed validation (read by MallView). */
  get venueMap(): VenueMap | null {
    return this.map
  }
  /** The floor you are on (route floor, else last floor, else the scanned sign's), or null before a scan (read by MallView). */
  get currentFloor(): number | null {
    if (this.frame === null) return null
    return this._cursor?.floor ?? this.youFloor ?? this._flow?.start?.floor ?? null
  }
  /**
   * Preview mall mock-up only (read by MallView): the route's frame, floor and floor height once a route runs; between a
   * scan and the first route, the frame from the scan (you at the sign, floor 1.5 m below your eyes); before any scan,
   * the sign's node with you facing it (preview stand-in: you already stand in the mall), so the mall shows from the start.
   */
  get mallFrame(): PlanFrame | null {
    return this.frame ?? this.scanFrame
  }
  get mallFloor(): number | null {
    if (this.frame !== null) return this.currentFloor
    return this.scanFrame !== null ? this.scanFloor : null
  }
  get mallFloorY(): number | null {
    // A new frame starts with the floor 1.5 m below your eyes; finding it only ever refines that (no blink while it looks).
    return (this.frame ?? this.scanFrame)?.floorY ?? null
  }
  /** The demo walker's plan point, or null when you walk for real (read by DemoCamera). */
  get walkerPos(): P2 | null {
    return this.simPos
  }
  /** Kind of the last phrase heard or typed ("route", "store", "command", …). Read by LEAF. */
  get lastIntent(): string {
    return this._lastIntent
  }
  get muted(): boolean {
    return this._muted
  }
  /** Floor height in world cm once found (read by LEAF). */
  get floorY(): number | null {
    return this.frame === null || !this.floor.found ? null : this.frame.floorY
  }
  /** Last store answer text and the node "Take me there" would route to (read by LEAF). */
  get lastStoreText(): string {
    return this._lastStoreText
  }
  get offer(): string | null {
    return this.offerNode
  }
  /** Voice guide state (read by LEAF). */
  get guideOn(): boolean {
    return this._guideOn
  }
  get lastCue(): string {
    return this._lastCue
  }
  get headsUps(): number {
    return this._headsUps
  }
  get voiceOut(): VoiceOut | null {
    return this.voice
  }
  /** Last chat answer and how many answers so far (read by LEAF). */
  get lastAnswer(): ChatAnswer | null {
    return this._lastAnswer
  }
  get answers(): number {
    return this._answers
  }
  /** The companion pacer (read by LEAF). */
  get companion(): CompanionPacer {
    return this.pacer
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
    const vv = validateVenue(DEMO_VENUE, checked.map, ITEM_MODEL_KEYS)
    if (vv.ok) this.venue = vv.venue
    else print(`[Trip] venue rejected: ${(vv as {errors: string[]}).errors.join("; ")}`)
    // Live chat needs RSG on Specs; preview and no-network answer offline (canned lines, labelled).
    this.chat = new CompanionChat({
      port: NO_LLM,
      timer: lensTimer(this),
      places: placesOf(checked.map),
      offline: true,
      onState: (st) => (this.chatState = st),
    })
    this.voice = new VoiceOut(
      this.sceneObject,
      this.voiceClips ?? [],
      (sec) => this.router.clipStarted(getTime(), sec),
      () => this.router.clipStopped(getTime()),
    )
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
    this.dog = this.findChild<CompanionView>(CompanionView.getTypeName() as unknown as string)
    this.peek = this.findChild<ItemPeek>(ItemPeek.getTypeName() as unknown as string)
    if (!this.dog) print("[Trip] no CompanionView child: companion off")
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
    this.panel.onVoiceGuide.add(() => this.onVoiceGuide())
    this.panel.onFakeObstacle.add(() => this.onFakeObstacle())
    this.panel.onTakeMeThere.add(() => this.takeMeThere())
    this.panel.onBack.add(() => this.answerBack())
    // The item floats in the menu's answer space (made at run time, so it is handed over here).
    if (this.peek && !this.peek.anchor) this.peek.anchor = this.panel.peekAnchor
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
    this.menu.routeEnded()
    this.scanFrame = this.frameHere()
    this.scanFloor = flow.start!.floor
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
      this.routeFromHere("")
    }
  }

  private onPlace(id: string): void {
    const flow = this._flow!
    const r = flow.choosePlace(id)
    print(`[Trip] place ${id}: ${r.ok ? flow.step : (r as {error: string}).error}`)
    if (r.ok) this.routeFromHere("")
  }

  /** After a scan the route starts at the sign; later (after "stop") it re-plans from the node nearest to you. */
  private routeFromHere(reason: string): void {
    const here = this.frame !== null ? this.hereNode() : null
    if (here !== null && this._flow!.replanFrom(here.id).ok) this.useRoute(reason)
    else this.startRoute()
  }

  /** A new route from the scanned sign: you stand at its node, facing your gaze. */
  private startRoute(): void {
    this.frame = this.frameHere()
    this.floor.reset()
    this.lastFloorSample = -1
    this._demoWalk = false
    this.simPos = null
    this.useRoute("")
  }

  /** Plan frame with you standing at the scanned sign's node, facing your gaze. */
  private frameHere(at: {x: number; y: number} = this._flow!.start!): PlanFrame {
    const cam = this.camera.getTransform()
    const p = cam.getWorldPosition()
    const look = cam.getWorldRotation().multiplyVec3(new vec3(0, 0, -1))
    const yawDeg = (Math.atan2(-look.x, -look.z) * 180) / Math.PI
    return new PlanFrame({anchorWorld: {x: p.x, z: p.z}, anchorPlan: {x: at.x, y: at.y}, yawDeg, floorY: p.y - EYE_HEIGHT_CM})
  }

  /** Take the flow's current route (after start, lift out, or off route). */
  private useRoute(reason: string): void {
    const flow = this._flow!
    const route = flow.route!
    const panel = this.panel!
    this.chimedFor = ""
    this.guideEvents = []
    this.guide.reset()
    const start = routeStart(reason)
    if (start.rerouted) this.guideEvents.push("rerouted")
    if (reason.indexOf("out of service") >= 0) this.guideEvents.push("liftOutOfService")
    if (route.ok) {
      this._cursor = new RouteCursor(route as OkRoute)
      this.pacer.setRoute(route as OkRoute)
      if (this.simPos !== null) this.simPos = {x: flow.start!.x, y: flow.start!.y}
      const via = route.legs.find((l) => l.kind !== "walk")?.kind
      panel.setStatus(`${reason}${flow.destination!.label}${via ? ` · via ${via}` : ""}`)
      panel.showSection("trip")
      // A new destination: the menu goes away (the floor route guides you; "menu" brings it back). Re-routes leave it as it is.
      if (!start.rerouted) this.menu.routeStarted()
      if (!this._guideOn) this.speak(lineCue(start.line))
      print(`[Trip] route ${route.nodes.map((n) => n.id).join(" > ")} (${route.lengthM.toFixed(1)} m)`)
    } else {
      this._cursor = null
      this.pacer.clear()
      this.dog?.hide()
      this.view!.hide()
      this.guideEvents = []
      if (this._guideOn) this.speak(eventCue("noRoute"))
      const none = route as {reason: string; askStaff: {label?: string} | null}
      panel.setStatus(`${reason}No ${flow.mode === "stepFree" ? "step-free " : ""}way found. Please ask staff at the ${none.askStaff?.label ?? "information desk"}.`)
      panel.setTrip("", "", "", this.liftLabel(), "")
      panel.showSection("trip")
      this.menu.routeEnded()
      print(`[Trip] no route: ${none.reason}`)
    }
  }

  /** "stop": guidance off, but keep where you are (frame, floor, demo position) for the next route. */
  private stopGuidance(): void {
    this._cursor = null
    this.guide.reset()
    this.guideEvents = []
    this.voice?.stop()
    this.pacer.clear()
    this.dog?.hide()
    this._demoWalk = false
    this.view?.hide()
  }

  /** A new scan: everything resets. */
  private endTrip(): void {
    this.youFloor = null
    this.cardFloor = null
    this._cursor = null
    this.guide.reset()
    this.guideEvents = []
    this.voice?.stop()
    this.pacer.clear()
    this.dog?.hide()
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
    const targets = this.venue ? placesOf(this.map).concat(storeTargets(this.venue, this.map)) : placesOf(this.map)
    const intent = this.router.handle(text, targets, {source, nowS: getTime()})
    this._lastIntent = intent.kind
    print(`[Trip] heard (${source}) "${text}" → ${intent.kind}`)
    switch (intent.kind) {
      case "ignored":
        return
      case "route":
        this.goTo(intent.place)
        return
      case "route-unknown":
        if (/^(there|that one|that store|it)$/.test(intent.heard) && this.offerNode !== null) {
          this.takeMeThere()
          return
        }
        panel.setStatus(`No "${intent.heard}" here. Try ${placesOf(this.map).map((p) => p.label).join(", ")}.`)
        return
      case "store":
        this.onStoreQuestion(text, intent.query, intent.ask)
        return
      case "chat":
        this.askPip(text)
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
    this.routeFromHere(this._cursor !== null ? NEW_DESTINATION : "")
  }

  private onCommand(command: Command): void {
    const flow = this._flow!
    const panel = this.panel!
    if (command === "stop") {
      this.chat?.cancel()
      this.showCaption([])
      this.peek?.clear()
      this.offerNode = null
      this.panel?.setOffer(false)
      if (!flow.cancel().ok) return
      this.stopGuidance()
      this.menu.routeEnded()
      if (flow.step === "pickPlace") {
        panel.setStatus("Stopped. Pick a place, or say where to.")
        panel.showSection("places")
      } else {
        panel.setStatus("Stopped. How do you get around?")
        panel.showSection("mode")
      }
    } else if (command === "menu" || command === "hideMenu") {
      this.menu.command(command)
      print(`[Trip] menu ${this.menu.open ? "shown" : "hidden"}`)
    } else if (command === "repeat") {
      if (this._guideOn) this.repeatAsked = true
      else if (panel.nextStep !== "") panel.setStatus(`Next: ${panel.nextStep}`)
    } else {
      this._muted = !this._muted
      if (this.voice) {
        this.voice.muted = this._muted
        if (this._muted) this.voice.stop()
      }
      panel.setStatus(this._muted ? `Sounds off. Say "mute" again to turn them on.` : "Sounds on.")
    }
  }

  /** A store question: facts and the template answer come from core; Pip may only rephrase them (FactGuard). */
  private onStoreQuestion(text: string, query: string, ask: StoreAsk | undefined): void {
    const venue = this.venue
    const panel = this.panel!
    if (!venue) {
      panel.setStatus("Store data is not loaded.")
      return
    }
    const d = new Date()
    const pad = (n: number) => (n < 10 ? `0${n}` : `${n}`)
    const now = {day: d.getDay(), minutes: d.getHours() * 60 + d.getMinutes(), date: `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`}
    const a = askStore(venue, {query, ask}, now, {lastStoreId: this.lastStoreId ?? undefined})
    this.lastStoreId = a.storeId ?? this.lastStoreId
    this.offerNode = a.offerRoute ? a.entranceNode : null
    panel.setOffer(this.offerNode !== null)
    this._lastStoreText = a.text
    panel.setStatus(a.text)
    this.peek?.show(a.model, a.deal ? {text: a.deal.text, sponsored: a.deal.sponsored} : null)
    print(`[Trip] store "${query}" → ${a.found ? a.storeId : "not found"}`)
    this.chat?.rephrase(text, factLines(a.facts), a.text, replyGuard(a.facts, venue), this.pipState()).then((r) => {
      if (r.kind !== "answer") return
      this._lastStoreText = r.text
      panel.setStatus(r.text)
      this.showCaption(r.sentences)
    })
  }

  /** Back on a store answer: put it away (the mode or place list shows again). */
  private answerBack(): void {
    this.offerNode = null
    this.panel?.setOffer(false)
    this.peek?.clear()
  }

  private takeMeThere(): void {
    const node = this.offerNode
    if (node === null || !this.map) return
    const shop = this.map.nodes.find((n) => n.id === node)
    if (!shop) return
    this.offerNode = null
    this.panel?.setOffer(false)
    this.peek?.clear()
    this.goTo(shop)
  }

  /** What Pip knows right now (plain data; Pip never decides routes). */
  private pipState(): PipState {
    const flow = this._flow!
    const st: PipState = {stepFree: flow.mode === "stepFree"}
    if (flow.start) st.here = flow.start.label ?? flow.start.id
    if (flow.destination) st.destination = flow.destination.label ?? flow.destination.id
    if (this._cursor && this._cursor.status !== "arrived") st.nextTurn = describeAhead(this._cursor.next())
    return st
  }

  private askPip(text: string): void {
    const chat = this.chat
    if (!chat) return
    chat.ask(text, this.pipState()).then((r) => {
      if (r.kind === "not-chat") return
      if (r.kind === "cancelled") return
      this._lastAnswer = r
      this._answers++
      const canned = r.source !== "llm"
      this.panel?.setStatus(`Pip: ${r.text}${canned ? "  (offline reply)" : ""}`)
      this.showCaption(r.sentences)
    })
  }

  /** Shows sentences one at a time in the dog's bubble, then tells chat Pip is done talking. */
  private showCaption(sentences: string[]): void {
    if (this.captionStop) this.captionStop()
    this.captionStop = null
    if (sentences.length === 0) {
      this.dog?.say("")
      return
    }
    const timer = lensTimer(this)
    let i = 0
    const next = () => {
      if (i >= sentences.length) {
        this.dog?.say("")
        this.chat?.doneTalking()
        this.captionStop = null
        return
      }
      this.dog?.say(sentences[i++])
      this.captionStop = timer.after(CAPTION_S * 1000, next)
    }
    next()
  }

  // ---- voice guide and obstacle heads-up ---------------------------------

  private onVoiceGuide(): void {
    this._guideOn = !this._guideOn
    this.guide.reset()
    if (this._guideOn && this.listener && this.keepAlive.gaveUp) {
      this.keepAlive.reset()
      this.listener.start()
      this.panel?.setVoiceNote(`Say "Take me to ...", or type`)
    }
    if (this.view) this.view.threadOnly = this._guideOn
    this.panel?.setGuideLabel(this._guideOn ? "Guide off" : "Voice guide")
    this.speak(lineCue(this._guideOn ? "voice_guide_on" : "voice_guide_off"))
    print(`[Trip] voice guide ${this._guideOn ? "on" : "off"}`)
  }

  /** Demo control: a simulated obstacle 0.8 m ahead for 1.5 s (labelled; World Query hits are Specs-only). */
  private onFakeObstacle(): void {
    this.fakeHits.set(0.8)
    this.fakeObstacleUntil = getTime() + 1.5
  }

  private tickGuide(cursor: RouteCursor, you: P2, heading: P2, now: number): void {
    if (this.fakeObstacleUntil > 0 && now > this.fakeObstacleUntil) {
      this.fakeHits.set(null)
      this.fakeObstacleUntil = 0
    }
    const reading = this.obstacle.tick(this.fakeHits, now)
    if (reading && reading.warn) {
      this._headsUps++
      this.panel?.setStatus(`Something ahead. ${HEADS_UP_LABEL}`)
      if (this._guideOn) this.guideEvents.push("obstacle")
      else this.speak(eventCue("obstacle"))
      print(`[Trip] heads-up: nearest ${reading.nearestM} m`)
    }
    if (!this._guideOn) {
      this.guideEvents = []
      return
    }
    const ahead = cursor.sliceAhead(2)
    const end = ahead[ahead.length - 1]
    const dir = {x: end.x - you.x, y: end.y - you.y}
    const pathAngleDeg = Math.hypot(dir.x, dir.y) > 0.2 ? signedAngleDeg(heading, dir) : null
    const cue = this.guide.tick({
      nowS: now,
      ahead: cursor.status === "arrived" ? null : cursor.next(),
      status: cursor.status,
      pathAngleDeg,
      playing: (this.voice !== null && this.voice.playing) || (this.audio !== null && this.audio.isPlaying()),
      repeat: this.repeatAsked,
      events: this.guideEvents,
    })
    this.guideEvents = []
    this.repeatAsked = false
    if (cue) this.speak(cue)
  }

  private speak(cue: Cue): void {
    if (!this.voice) return
    if (this.voice.say(cue.keys, cue.caption)) this._lastCue = cue.caption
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
    // Nothing to walk once you are there (and a press here must not carry over to the next route).
    if (!this._cursor || !this.floor.found || this._cursor.status === "arrived") return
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
    // The menu makes room for the item while it is shown; the sign steps aside while the menu is open in front of it or a route runs.
    if (this.panel) this.panel.setPeekSpace(this.peek !== null && this.peek.hasModel)
    if (this.sign) {
      const show = signShown({scanned: this.scanned, menuOpen: this.menu.open, routing: flow?.step === "routing"})
      if (this.sign.sceneObject.enabled !== show) this.sign.sceneObject.enabled = show
      // Preview only: you already stand in the (mock-up) mall before you scan, at the sign in front of you.
      if (this.scanFrame === null && this.map && global.deviceInfoSystem.isEditor() && getTime() > PRE_SCAN_MALL_S) {
        const node = nodeForSign(this.map, this.sign.signCode)
        if (node) {
          this.scanFrame = this.frameHere(node)
          this.scanFloor = node.floor
        }
      }
    }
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
      this.dog?.hide()
      this.panel.setTrip("Finding the floor…", "Preview stand-in: floor = 1.5 m below your eyes", "", this.liftLabel(), "")
      return
    }

    if (this._demoWalk && this.simPos !== null && cursor.status !== "arrived") {
      const ahead = cursor.sliceAhead(DEMO_WALK_MPS * getDeltaTime())
      this.simPos = ahead[ahead.length - 1]
    }
    const you = this.position()
    const status = cursor.update(you, now)
    this.youFloor = cursor.floor
    if (this.cardFloor !== null && this.cardFloor !== cursor.floor) {
      // New floor (after a ride): find its height again before drawing on it.
      this.floor.reset()
      this.lastFloorSample = -1
    }
    this.cardFloor = cursor.floor

    if (status === "offRoute" && now - this.lastReplanS >= REPLAN_MIN_S) {
      this.lastReplanS = now
      const from = nearestNode(this.map!, cursor.floor, you, new Set(flow.outOfService))
      if (from !== null && flow.replanFrom(from.id).ok) {
        print(`[Trip] off route, re-plan from ${from.id}`)
        this.useRoute("Re-routed. ")
        return
      }
    }

    const look = cam.getWorldRotation().multiplyVec3(new vec3(0, 0, -1))
    this.view.render(frame, cursor, you, frame.dirToPlan({x: look.x, y: look.y, z: look.z}))
    const pose = this.pacer.update(getDeltaTime(), personOf(cursor))
    if (pose && this.dog) {
      this.dog.render(frame, pose, this.chatState)
      // A chat caption owns the bubble while it runs; otherwise it shows the voice line being spoken.
      if (this.captionStop === null) this.dog.say(this.voice ? this.voice.caption : "")
    }
    this.tickGuide(cursor, you, frame.dirToPlan({x: look.x, y: look.y, z: look.z}), now)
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
        if (!this._guideOn) this.speak(lineCue("pip_here"))
        panel.setStatus(`You've arrived: ${dest.label ?? dest.id}`)
        this.menu.arrived()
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
    const floor = this._cursor?.floor ?? this.youFloor ?? this._flow!.start!.floor
    return nearestNode(this.map, floor, this.position(), new Set(this._flow!.outOfService))
  }

  private nextLift(): MapNode | null {
    const route = this._flow!.route
    if (!route || !route.ok) return null
    // Only a lift that starts on your floor is still ahead of you.
    const floor = this._cursor?.floor ?? this.youFloor ?? this._flow!.start!.floor
    const onFloor = (id: string) => route.nodes.find((n) => n.id === id)?.floor === floor
    const leg = route.legs.find((l) => l.kind === "lift" && onFloor(l.from))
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
    print("[Audio] chime")
    this.router.clipStarted(getTime(), this.audio.duration > 0 ? this.audio.duration : 2)
  }
}

function describeAhead(next: Ahead): string {
  const m = Math.max(0, Math.round(next.distanceM))
  if (next.kind === "turn") return m === 0 ? `Turn ${next.side} now` : `In ${m} m, turn ${next.side}`
  if (next.kind === "ride") return `${next.ride === "lift" ? "Lift" : next.ride[0].toUpperCase() + next.ride.slice(1)} ahead in ${m} m${next.toFloor !== next.at.floor ? ` · to floor ${next.toFloor}` : ""}`
  return m === 0 ? `${next.at.label ?? "Place"} is here` : `${next.at.label ?? "Place"} in ${m} m`
}
