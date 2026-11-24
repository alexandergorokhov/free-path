// Owns: the trip panel (status line, Walk / Step-free buttons, list of places) built with UI Kit.  Talks to: TripController via events + setters.  Must not: route, hold trip state, or read the map.
import {BackPlate} from "SpectaclesUIKit.lspkg/Scripts/BackPlate"
import {Button} from "SpectaclesUIKit.lspkg/Scripts/Components/Button/Button"
import {FlexItem} from "SpectaclesUIKit.lspkg/Scripts/Components/Layout2D/Flex/FlexItem"
import {FlexLayout} from "SpectaclesUIKit.lspkg/Scripts/Components/Layout2D/Flex/FlexLayout"
import {FlexAlign, FlexAlignSelf, FlexDirection, FlexJustify} from "SpectaclesUIKit.lspkg/Scripts/Components/Layout2D/Flex/FlexTypes"
import Event, {PublicApi} from "SpectaclesInteractionKit.lspkg/Utils/Event"

type TextRole = "Headline2" | "Subheadline" | "Button" | "Body" | "Caption"
const TYPE_SCALE: Record<TextRole, {size: number; weight: number}> = {
  Headline2: {size: 48, weight: 700},
  Subheadline: {size: 41, weight: 700},
  Button: {size: 39, weight: 500},
  Body: {size: 39, weight: 500},
  Caption: {size: 38, weight: 500},
}
const BUTTON_LABEL_Z = 0.08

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

  private status!: Text
  private modeRow!: SceneObject
  private placeCol!: SceneObject
  private placeButtons = new Map<string, SceneObject>()
  private _onMode = new Event<PanelMode>()
  private _onPlace = new Event<string>()

  get onMode(): PublicApi<PanelMode> {
    return this._onMode.publicApi()
  }
  get onPlace(): PublicApi<string> {
    return this._onPlace.publicApi()
  }

  /** Shows the mode buttons, the places, or neither. */
  showSection(section: "mode" | "places" | "none"): void {
    this.modeRow.enabled = section === "mode"
    this.placeCol.enabled = section === "places"
  }

  setStatus(text: string): void {
    this.status.text = text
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

    const content = global.scene.createSceneObject("Content")
    content.setParent(this.sceneObject)
    content.getTransform().setLocalPosition(new vec3(0, 0, 0.6))
    const flex = content.createComponent(FlexLayout.getTypeName()) as FlexLayout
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
    })

    this.addColumnText(content, "Where to?", "Headline2", 2.6)
    this.status = this.addColumnText(content, "Pinch the QR code on the sign", "Body", 3.6)
    this.status.textFill.color = this.statusColor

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

  private addButton(parent: SceneObject, name: string, label: string, w: number, h: number, onClick: () => void): SceneObject {
    const so = global.scene.createSceneObject(name)
    so.setParent(parent)
    const btn = so.createComponent(Button.getTypeName()) as Button
    btn.size = new vec3(w, h, 1)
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
    return so
  }
}
