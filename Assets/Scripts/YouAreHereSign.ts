// Owns: the "You are here" sign with its QR code. Preview stand-ins: pinching the QR counts as the scan; an "Auto tour" button under it (preview only) plays the demo story.  Square glass look (GlassStyle).  Talks to: TripController via onScan, AutoTourDriver via onAutoTour.  Must not: decide what the code means, or show the Auto tour button on Specs.
import {BackPlate} from "SpectaclesUIKit.lspkg/Scripts/BackPlate"
import {Button} from "SpectaclesUIKit.lspkg/Scripts/Components/Button/Button"
import Event, {PublicApi} from "SpectaclesInteractionKit.lspkg/Utils/Event"
import {glassButton, glassPlate} from "./GlassStyle"

@component
export class YouAreHereSign extends BaseScriptComponent {
  @ui.label("You are here sign (QR scan stand-in)")
  @ui.separator
  @ui.group_start("Settings")
  @input
  @hint("QR payload printed on this sign; must match a signCode in the map")
  signCode: string = "fywi:demo-mall:entrance"
  @input
  @hint("Place name shown under the title")
  placeName: string = "Demo Mall · Entrance"
  @input
  @hint("QR code size in cm (design brief: about 20)")
  @widget(new SliderWidget(10, 30, 1))
  qrSizeCm: number = 20
  @ui.group_end

  private _onScan = new Event<string>()

  get onScan(): PublicApi<string> {
    return this._onScan.publicApi()
  }

  private _onAutoTour = new Event<void>()
  private tourLabel: Text | null = null

  get onAutoTour(): PublicApi<void> {
    return this._onAutoTour.publicApi()
  }

  /** Does what pinching the QR does (the preview Auto tour). */
  scan(): void {
    this._onScan.invoke(this.signCode)
  }

  /** "Auto tour" / "Stop tour". */
  setTourLabel(text: string): void {
    if (this.tourLabel) this.tourLabel.text = text
  }

  onAwake(): void {
    this.sceneObject.createComponent("Component.Canvas")
    const plate = this.sceneObject.createComponent(BackPlate.getTypeName()) as BackPlate
    plate.size = new vec2(this.qrSizeCm + 8, this.qrSizeCm + 22)
    glassPlate(plate)

    const top = this.qrSizeCm / 2 + 6
    this.addText("You are here", 80, new vec3(0, top, 0.6), new vec4(1, 1, 1, 1))
    this.addText(this.placeName, 55, new vec3(0, top - 4.5, 0.6), new vec4(1, 1, 1, 0.75))
    this.addText("Preview stand-in: pinch the QR to scan", 52, new vec3(0, -this.qrSizeCm / 2 - 4, 0.6), new vec4(1, 0.85, 0.4, 1))

    const qr = global.scene.createSceneObject("QR-Scan")
    qr.setParent(this.sceneObject)
    qr.getTransform().setLocalPosition(new vec3(0, 0, 0.6))
    const btn = qr.createComponent(Button.getTypeName()) as Button
    btn.size = new vec3(this.qrSizeCm, this.qrSizeCm, 1)
    glassButton(btn)
    const label = global.scene.createSceneObject("QRLabel")
    label.setParent(qr)
    label.getTransform().setLocalPosition(new vec3(0, 0, 0.08))
    const t = label.createComponent("Component.Text") as Text
    t.text = "▣ QR ▣"
    t.size = 70
    t.depthTest = true
    t.horizontalAlignment = HorizontalAlignment.Center
    t.verticalAlignment = VerticalAlignment.Center
    btn.onTriggerUp.add(() => this._onScan.invoke(this.signCode))
    if (global.deviceInfoSystem.isEditor()) this.addTourButton()
  }

  /** Preview only: a small button under the sign that plays the demo story (no LEAF panel needed). */
  private addTourButton(): void {
    const so = global.scene.createSceneObject("AutoTour")
    so.setParent(this.sceneObject)
    so.getTransform().setLocalPosition(new vec3(0, -this.qrSizeCm / 2 - 10, 0.6))
    const btn = so.createComponent(Button.getTypeName()) as Button
    btn.setTheme("SnapOS2", "Primary")
    btn.size = new vec3(this.qrSizeCm, 4, 1)
    glassButton(btn)
    const label = global.scene.createSceneObject("AutoTourLabel")
    label.setParent(so)
    label.getTransform().setLocalPosition(new vec3(0, 0, 0.08))
    const t = label.createComponent("Component.Text") as Text
    t.text = "▶ Auto tour (preview)"
    t.size = 48
    t.depthTest = true
    t.horizontalAlignment = HorizontalAlignment.Center
    t.verticalAlignment = VerticalAlignment.Center
    this.tourLabel = t
    btn.onTriggerUp.add(() => this._onAutoTour.invoke())
  }

  private addText(text: string, size: number, pos: vec3, color: vec4): void {
    const so = global.scene.createSceneObject("Text")
    so.setParent(this.sceneObject)
    so.getTransform().setLocalPosition(pos)
    const t = so.createComponent("Component.Text") as Text
    t.text = text
    t.size = size
    t.depthTest = true
    t.textFill.color = color
    t.horizontalAlignment = HorizontalAlignment.Center
    t.verticalAlignment = VerticalAlignment.Center
    t.horizontalOverflow = HorizontalOverflow.Overflow
  }
}
