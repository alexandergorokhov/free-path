// Owns: the trip panel (square, semi-transparent glass look via GlassStyle; status line, Walk / Step-free buttons, list of places, trip section: pill, next step, Ride / Demo walk / Lift out, Voice guide / Fake obstacle / Menu, typed box + voice note) built with UI Kit, its answer form (a store answer: room for the item peek, Take me there / Back, the mode and place lists put away) and its compact form (preview stand-in strip: status line, buttons and typed box).  Talks to: TripController via events + setters.  Must not: route, hold trip state, or read the map.
import {BackPlate} from "SpectaclesUIKit.lspkg/Scripts/BackPlate"
import {Button} from "SpectaclesUIKit.lspkg/Scripts/Components/Button/Button"
import {FlexItem} from "SpectaclesUIKit.lspkg/Scripts/Components/Layout2D/Flex/FlexItem"
import {FlexLayout} from "SpectaclesUIKit.lspkg/Scripts/Components/Layout2D/Flex/FlexLayout"
import {FlexAlign, FlexAlignSelf, FlexDirection, FlexJustify} from "SpectaclesUIKit.lspkg/Scripts/Components/Layout2D/Flex/FlexTypes"
import {TextInputField} from "SpectaclesUIKit.lspkg/Scripts/Components/TextInputField/TextInputField"
import Event, {PublicApi} from "SpectaclesInteractionKit.lspkg/Utils/Event"
import {glassButton, glassPlate} from "./GlassStyle"

type TextRole = "Headline2" | "Subheadline" | "Button" | "Body" | "Caption"
const TYPE_SCALE: Record<TextRole, {size: number; weight: number}> = {
  Headline2: {size: 52, weight: 700},
  Subheadline: {size: 45, weight: 700},
  Button: {size: 42, weight: 500},
  Body: {size: 43, weight: 500},
  Caption: {size: 38, weight: 500},
}
const BUTTON_LABEL_Z = 0.08
/** Height of the empty space under a store answer where the item peek floats (cm). */
const PEEK_SPACE_CM = 13
const DIM_LABEL = new vec4(1, 1, 1, 0.35)
const FULL_LABEL = new vec4(1, 1, 1, 1)

export type PanelPlace = {id: string; label: string}
export type PanelMode = "walk" | "stepFree"

@component
export class TripPanelUI extends BaseScriptComponent {
  @ui.label("Trip panel: status, mode buttons, places")
  @ui.separator
  @ui.group_start("Settings")
  @input
  @hint("Panel width in cm")
  @widget(new SliderWidget(20, 50, 1))
  panelWidth: number = 30
  @input
  @hint("Distance from the eyes in cm; text sizes scale with it")
  @widget(new SliderWidget(40, 150, 5))
  viewDistanceCm: number = 75
  @input
  @hint("Status text colour (keep light: the display is additive)")
  @widget(new ColorWidget())
  statusColor: vec4 = new vec4(0.55, 0.95, 1, 1)
  @ui.group_end

  private statusText!: Text
  private titleText!: Text
  private tripFlex!: FlexLayout
  private menuLabel!: Text
  private compact = false
  private modeRow!: SceneObject
  private placeCol!: SceneObject
  private placeButtons = new Map<string, SceneObject>()
  private buttons: Button[] = []
  private clicks = new Map<string, {so: SceneObject; onClick: () => void}>()
  private tripCol!: SceneObject
  private contentFlex!: FlexLayout
  private pillText!: Text
  private nextText!: Text
  private rideLabel!: Text
  private liftLabel!: Text
  private walkLabel!: Text
  private _onMode = new Event<PanelMode>()
  private _onPlace = new Event<string>()
  private _onRide = new Event<void>()
  private _onDemoWalk = new Event<void>()
  private _onLiftOut = new Event<void>()
  private _onTyped = new Event<string>()
  private _onVoiceGuide = new Event<void>()
  private _onTakeMeThere = new Event<void>()
  private _onBack = new Event<void>()
  private takeBtn!: SceneObject
  private answerCol!: SceneObject
  private answerFlex!: FlexLayout
  private peekSpace!: SceneObject
  private offerRow!: SceneObject
  private offerOn = false
  private peekOn = false
  private section: "mode" | "places" | "trip" | "none" = "none"
  get onTakeMeThere(): PublicApi<void> {
    return this._onTakeMeThere.publicApi()
  }
  /** "Back" on a store answer: put the answer away and show the lists again. */
  get onBack(): PublicApi<void> {
    return this._onBack.publicApi()
  }
  /** Where the item peek floats (the empty space under the answer); read by ItemPeek. Disabled when there is no room for it. */
  get peekAnchor(): SceneObject {
    return this.peekSpace
  }
  /** Shows or hides "Take me there" (with Back) under the answer. */
  setOffer(on: boolean): void {
    if (on === this.offerOn) return
    this.offerOn = on
    this.applySections()
  }
  /** Makes room for the item peek under the answer (or takes it away). */
  setPeekSpace(on: boolean): void {
    if (on === this.peekOn) return
    this.peekOn = on
    this.applySections()
  }
  /** Read by LEAF: a store answer is up (lists put away). */
  get answering(): boolean {
    return this.offerOn || this.peekOn
  }
  private _onFakeObstacle = new Event<void>()
  private guideLabel!: Text
  get onVoiceGuide(): PublicApi<void> {
    return this._onVoiceGuide.publicApi()
  }
  get onFakeObstacle(): PublicApi<void> {
    return this._onFakeObstacle.publicApi()
  }
  setGuideLabel(text: string): void {
    this.guideLabel.text = text
  }
  private askCol!: SceneObject
  private askFlex!: FlexLayout
  private typedBox!: TextInputField
  private voiceNote!: Text
  private tripNote!: Text

  /** A phrase typed in the box (Go or the return key). Same router as voice. */
  get onTyped(): PublicApi<string> {
    return this._onTyped.publicApi()
  }
  setVoiceNote(text: string): void {
    this.voiceNote.text = text
  }
  /** Read by LEAF. */
  get voiceNoteText(): string {
    return this.voiceNote.text
  }

  get onRide(): PublicApi<void> {
    return this._onRide.publicApi()
  }
  get onDemoWalk(): PublicApi<void> {
    return this._onDemoWalk.publicApi()
  }
  get onLiftOut(): PublicApi<void> {
    return this._onLiftOut.publicApi()
  }

  /** Trip section texts. An empty ride / lift / walk label shows the button's name, dimmed (nothing to do right now). */
  setTrip(pill: string, next: string, ride: string, lift: string, walk: string): void {
    this.pillText.text = pill
    this.nextText.text = next
    this.setLabel(this.rideLabel, ride, "Ride")
    this.setLabel(this.liftLabel, lift, "Lift out")
    this.setLabel(this.walkLabel, walk, "Demo walk")
  }

  /** Called every frame: only touches the text when it changes. */
  private setLabel(t: Text, text: string, idle: string): void {
    const want = text === "" ? idle : text
    if (t.text === want) return
    t.text = want
    t.textFill.color = text === "" ? DIM_LABEL : FULL_LABEL
  }
  /** Read by LEAF. */
  get pill(): string {
    return this.pillText.text
  }
  get nextStep(): string {
    return this.nextText.text
  }
  get status(): string {
    return this.statusText.text
  }

  get onMode(): PublicApi<PanelMode> {
    return this._onMode.publicApi()
  }
  get onPlace(): PublicApi<string> {
    return this._onPlace.publicApi()
  }

  /** Compact: the status line, the stand-in buttons and the typed box (the preview strip while the menu is away). */
  setCompact(on: boolean): void {
    if (on === this.compact) return
    this.compact = on
    // The status line stays: it is where "You've arrived" and Pip's offline replies show while the menu is away.
    // The small stand-in notes go too: the strip stays as small as it can (the full menu still explains them).
    for (const t of [this.titleText, this.pillText, this.nextText, this.tripNote, this.voiceNote]) t.sceneObject.enabled = !on
    this.menuLabel.text = on ? "Menu" : "Hide menu"
    this.tripFlex.refreshChildren()
    this.askFlex.refreshChildren()
    this.applySections()
  }
  /** Read by LEAF. */
  get isCompact(): boolean {
    return this.compact
  }

  /** Shows the mode buttons, the places, or neither. */
  showSection(section: "mode" | "places" | "trip" | "none"): void {
    this.section = section
    this.applySections()
  }

  /** One place for what shows: a store answer puts the mode and place lists away until Take me there or Back. */
  private applySections(): void {
    const section = this.section
    const answer = this.offerOn || this.peekOn
    this.modeRow.enabled = section === "mode" && !answer
    this.placeCol.enabled = section === "places" && !answer
    this.tripCol.enabled = section === "trip"
    this.askCol.enabled = section !== "none"
    this.answerCol.enabled = answer && section !== "none"
    this.peekSpace.enabled = this.peekOn && !this.compact
    this.offerRow.enabled = this.offerOn
    // FlexLayout skips disabled children only when it rescans: inner columns first, then the panel.
    this.answerFlex.refreshChildren()
    this.askFlex.refreshChildren()
    this.contentFlex.refreshChildren()
  }

  setStatus(text: string): void {
    this.statusText.text = text
  }

  /** Builds one big button per place. Call once, after onAwake. */
  setPlaces(places: PanelPlace[]): void {
    const flex = this.placeCol.getComponent(FlexLayout.getTypeName()) as FlexLayout
    const items: FlexItem[] = []
    for (const p of places) {
      if (this.placeButtons.has(p.id)) continue
      const so = this.addButton(this.placeCol, `Place-${p.id}`, p.label, this.panelWidth - 4, 4, () => this._onPlace.invoke(p.id))
      this.placeButtons.set(p.id, so)
      items.push(so.getComponent(FlexItem.getTypeName()) as FlexItem)
    }
    flex.addItems(items)
  }

  onAwake(): void {
    this.sceneObject.createComponent("Component.Canvas")
    const plate = this.sceneObject.createComponent(BackPlate.getTypeName()) as BackPlate
    glassPlate(plate)

    const content = global.scene.createSceneObject("Content")
    content.setParent(this.sceneObject)
    content.getTransform().setLocalPosition(new vec3(0, 0, 0.6))
    const flex = content.createComponent(FlexLayout.getTypeName()) as FlexLayout
    this.contentFlex = flex
    flex.width = this.panelWidth
    flex.height = -1
    flex.direction = FlexDirection.Column
    flex.alignItems = FlexAlign.Stretch
    flex.rowGap = 1.2
    flex.paddingTop = 2
    flex.paddingBottom = 2
    flex.paddingLeft = 2
    flex.paddingRight = 2
    flex.onLayoutComplete.add((r) => {
      plate.size = new vec2(r.containerWidth, r.containerHeight)
      // Layout can resize buttons, and UI Kit then puts its rounded corners back.
      for (const b of this.buttons) glassButton(b)
    })

    this.titleText = this.addColumnText(content, "Where to?", "Headline2", 2.6)
    this.statusText = this.addColumnText(content, "Pinch the QR code on the sign", "Body", 3.6)
    this.statusText.textFill.color = this.statusColor

    this.buildAnswer(content)

    this.modeRow = global.scene.createSceneObject("ModeRow")
    this.modeRow.setParent(content)
    const rowFlex = this.modeRow.createComponent(FlexLayout.getTypeName()) as FlexLayout
    rowFlex.direction = FlexDirection.Row
    rowFlex.justifyContent = FlexJustify.SpaceBetween
    rowFlex.alignItems = FlexAlign.Center
    rowFlex.width = -1
    rowFlex.height = 4.5
    const rowItem = this.modeRow.createComponent(FlexItem.getTypeName()) as FlexItem
    rowItem.overrideHeight = 4.5
    const half = (this.panelWidth - 4 - 1) / 2
    this.addButton(this.modeRow, "Mode-walk", "Walk", half, 4, () => this._onMode.invoke("walk"))
    this.addButton(this.modeRow, "Mode-stepFree", "Step-free", half, 4, () => this._onMode.invoke("stepFree"))

    this.placeCol = global.scene.createSceneObject("PlaceList")
    this.placeCol.setParent(content)
    const colFlex = this.placeCol.createComponent(FlexLayout.getTypeName()) as FlexLayout
    colFlex.direction = FlexDirection.Column
    colFlex.alignItems = FlexAlign.Center
    colFlex.rowGap = 1
    colFlex.width = -1
    colFlex.height = -1
    this.placeCol.createComponent(FlexItem.getTypeName())

    this.tripCol = global.scene.createSceneObject("TripSection")
    this.tripCol.setParent(content)
    const tripFlex = this.tripCol.createComponent(FlexLayout.getTypeName()) as FlexLayout
    this.tripFlex = tripFlex
    tripFlex.direction = FlexDirection.Column
    tripFlex.alignItems = FlexAlign.Center
    tripFlex.rowGap = 1
    tripFlex.width = -1
    tripFlex.height = -1
    this.tripCol.createComponent(FlexItem.getTypeName())
    this.pillText = this.addColumnText(this.tripCol, "", "Subheadline", 2.2)
    this.nextText = this.addColumnText(this.tripCol, "", "Body", 2.2)
    const row = global.scene.createSceneObject("TripButtons")
    row.setParent(this.tripCol)
    const tripRowFlex = row.createComponent(FlexLayout.getTypeName()) as FlexLayout
    tripRowFlex.direction = FlexDirection.Row
    tripRowFlex.justifyContent = FlexJustify.SpaceBetween
    tripRowFlex.alignItems = FlexAlign.Center
    tripRowFlex.width = this.panelWidth - 4
    tripRowFlex.height = 3.6
    const tripRowItem = row.createComponent(FlexItem.getTypeName()) as FlexItem
    tripRowItem.overrideHeight = 3.6
    tripRowItem.overrideWidth = this.panelWidth - 4
    const third = (this.panelWidth - 4 - 2) / 3
    this.rideLabel = this.buttonLabel(this.addButton(row, "Ride", "Ride", third, 3.4, () => this._onRide.invoke()))
    this.walkLabel = this.buttonLabel(this.addButton(row, "DemoWalk", "Demo walk", third, 3.4, () => this._onDemoWalk.invoke()))
    this.liftLabel = this.buttonLabel(this.addButton(row, "LiftOut", "Lift out", third, 3.4, () => this._onLiftOut.invoke()))
    const row2 = global.scene.createSceneObject("TripButtons2")
    row2.setParent(this.tripCol)
    const row2Flex = row2.createComponent(FlexLayout.getTypeName()) as FlexLayout
    row2Flex.direction = FlexDirection.Row
    row2Flex.justifyContent = FlexJustify.SpaceBetween
    row2Flex.alignItems = FlexAlign.Center
    row2Flex.width = this.panelWidth - 4
    row2Flex.height = 3.6
    const row2Item = row2.createComponent(FlexItem.getTypeName()) as FlexItem
    row2Item.overrideHeight = 3.6
    row2Item.overrideWidth = this.panelWidth - 4
    const third2 = (this.panelWidth - 4 - 2) / 3
    this.guideLabel = this.buttonLabel(this.addButton(row2, "VoiceGuide", "Voice guide", third2, 3.4, () => this._onVoiceGuide.invoke()))
    this.addButton(row2, "FakeObstacle", "Fake obstacle", third2, 3.4, () => this._onFakeObstacle.invoke())
    // Same as saying "menu" / "hide menu" (goes through the voice router).
    this.menuLabel = this.buttonLabel(this.addButton(row2, "MenuBtn", "Hide menu", third2, 3.4, () => this._onTyped.invoke(this.compact ? "menu" : "hide menu")))
    const note = this.addColumnText(this.tripCol, "Preview stand-ins: Ride, Demo walk, Lift out, Fake obstacle. Menu = saying \"menu\"", "Caption", 1.6)
    this.tripNote = note
    note.size = note.size * 0.7
    note.textFill.color = new vec4(1, 0.85, 0.4, 1)

    this.buildAskBox(content)
  }

  /** Typed box + Go: the preview stand-in for voice ("Take me to …", "stop", "do you have …"). */
  private buildAskBox(content: SceneObject): void {
    this.askCol = global.scene.createSceneObject("AskBox")
    this.askCol.setParent(content)
    const askFlex = this.askCol.createComponent(FlexLayout.getTypeName()) as FlexLayout
    this.askFlex = askFlex
    askFlex.direction = FlexDirection.Column
    askFlex.alignItems = FlexAlign.Center
    askFlex.rowGap = 0.6
    askFlex.width = -1
    askFlex.height = -1
    this.askCol.createComponent(FlexItem.getTypeName())

    const row = global.scene.createSceneObject("AskRow")
    row.setParent(this.askCol)
    const rowFlex = row.createComponent(FlexLayout.getTypeName()) as FlexLayout
    rowFlex.direction = FlexDirection.Row
    rowFlex.justifyContent = FlexJustify.SpaceBetween
    rowFlex.alignItems = FlexAlign.Center
    rowFlex.width = this.panelWidth - 4
    rowFlex.height = 3.6
    const rowItem = row.createComponent(FlexItem.getTypeName()) as FlexItem
    rowItem.overrideHeight = 3.6
    rowItem.overrideWidth = this.panelWidth - 4

    const goW = 6
    const boxW = this.panelWidth - 4 - goW - 1
    const boxSo = global.scene.createSceneObject("TypedBox")
    boxSo.setParent(row)
    this.typedBox = boxSo.createComponent(TextInputField.getTypeName()) as TextInputField
    this.typedBox.size = new vec3(boxW, 3.4, 0)
    this.typedBox.placeholderText = "Take me to the cafe"
    this.typedBox.onReturnKeyPressed.add(() => this.submitTyped())
    const boxItem = boxSo.createComponent(FlexItem.getTypeName()) as FlexItem
    boxItem.overrideWidth = boxW
    boxItem.overrideHeight = 3.4
    this.addButton(row, "TypedGo", "Go", goW, 3.4, () => this.submitTyped(), "Primary")

    this.voiceNote = this.addColumnText(this.askCol, "", "Caption", 1.6)
    this.voiceNote.size = this.voiceNote.size * 0.7
    this.voiceNote.textFill.color = new vec4(1, 0.85, 0.4, 1)
    this.askCol.enabled = false
  }

  /** Under the answer: room for the item peek, then Take me there (accent) and Back. Hidden until an answer. */
  private buildAnswer(content: SceneObject): void {
    this.answerCol = global.scene.createSceneObject("AnswerBox")
    this.answerCol.setParent(content)
    const f = this.answerCol.createComponent(FlexLayout.getTypeName()) as FlexLayout
    this.answerFlex = f
    f.direction = FlexDirection.Column
    f.alignItems = FlexAlign.Center
    f.rowGap = 0.8
    f.width = -1
    f.height = -1
    this.answerCol.createComponent(FlexItem.getTypeName())

    this.peekSpace = global.scene.createSceneObject("PeekSpace")
    this.peekSpace.setParent(this.answerCol)
    const space = this.peekSpace.createComponent(FlexItem.getTypeName()) as FlexItem
    space.overrideWidth = this.panelWidth - 4
    space.overrideHeight = PEEK_SPACE_CM

    this.offerRow = global.scene.createSceneObject("OfferRow")
    this.offerRow.setParent(this.answerCol)
    const rf = this.offerRow.createComponent(FlexLayout.getTypeName()) as FlexLayout
    rf.direction = FlexDirection.Row
    rf.justifyContent = FlexJustify.SpaceBetween
    rf.alignItems = FlexAlign.Center
    rf.width = this.panelWidth - 4
    rf.height = 4
    const ri = this.offerRow.createComponent(FlexItem.getTypeName()) as FlexItem
    ri.overrideHeight = 4
    ri.overrideWidth = this.panelWidth - 4
    const backW = 7
    this.takeBtn = this.addButton(this.offerRow, "TakeMeThere", "Take me there", this.panelWidth - 4 - backW - 1, 4, () => this._onTakeMeThere.invoke(), "Primary")
    this.addButton(this.offerRow, "AnswerBack", "Back", backW, 4, () => this._onBack.invoke())
    this.answerCol.enabled = false
  }

  /** Does what pinching the named button does, if it shows (the preview Auto tour presses like a person). */
  press(name: string): boolean {
    const c = this.clicks.get(name)
    if (!c || !c.so.isEnabledInHierarchy) return false
    c.onClick()
    return true
  }

  /** Types the text in the box and presses Go (the preview Auto tour). */
  typeAndGo(text: string): void {
    this.typedBox.text = text
    this.submitTyped()
  }

  private submitTyped(): void {
    const text = this.typedBox.text ?? ""
    if (text.trim() === "") return
    this.typedBox.text = ""
    this._onTyped.invoke(text)
  }

  private buttonLabel(button: SceneObject): Text {
    return button.getChild(0).getComponent("Component.Text") as Text
  }

  private applyRole(t: Text, role: TextRole): void {
    t.size = TYPE_SCALE[role].size * (this.viewDistanceCm / 110)
    ;(t as Text & {weight?: number}).weight = TYPE_SCALE[role].weight
  }

  private addColumnText(parent: SceneObject, text: string, role: TextRole, heightCm: number): Text {
    const so = global.scene.createSceneObject("Text")
    so.setParent(parent)
    const t = so.createComponent("Component.Text") as Text
    t.text = text
    t.depthTest = true
    this.applyRole(t, role)
    t.horizontalAlignment = HorizontalAlignment.Center
    t.verticalAlignment = VerticalAlignment.Center
    t.horizontalOverflow = HorizontalOverflow.Wrap
    t.verticalOverflow = VerticalOverflow.Overflow
    t.layoutRect = Rect.create(-(this.panelWidth - 4) / 2, (this.panelWidth - 4) / 2, -heightCm / 2, heightCm / 2)
    const item = so.createComponent(FlexItem.getTypeName()) as FlexItem
    item.alignSelf = FlexAlignSelf.Stretch
    item.overrideHeight = heightCm
    return t
  }

  private addButton(parent: SceneObject, name: string, label: string, w: number, h: number, onClick: () => void, style: string = "PrimaryNeutral"): SceneObject {
    const so = global.scene.createSceneObject(name)
    so.setParent(parent)
    const btn = so.createComponent(Button.getTypeName()) as Button
    // Before UI Kit initializes it (on start): the accent style marks the main action.
    btn.setTheme("SnapOS2", style)
    btn.size = new vec3(w, h, 1)
    this.buttons.push(btn)
    glassButton(btn)
    const labelSo = global.scene.createSceneObject("ButtonLabel")
    labelSo.setParent(so)
    labelSo.getTransform().setLocalPosition(new vec3(0, 0, BUTTON_LABEL_Z))
    const t = labelSo.createComponent("Component.Text") as Text
    t.text = label
    t.depthTest = true
    this.applyRole(t, "Button")
    t.horizontalAlignment = HorizontalAlignment.Center
    t.verticalAlignment = VerticalAlignment.Center
    t.horizontalOverflow = HorizontalOverflow.Overflow
    t.verticalOverflow = VerticalOverflow.Overflow
    t.layoutRect = Rect.create(-(w - 0.5) / 2, (w - 0.5) / 2, -1.2, 1.2)
    const item = so.createComponent(FlexItem.getTypeName()) as FlexItem
    item.overrideWidth = w
    item.overrideHeight = h
    btn.onTriggerUp.add(onClick)
    this.clicks.set(name, {so, onClick})
    return so
  }
}
