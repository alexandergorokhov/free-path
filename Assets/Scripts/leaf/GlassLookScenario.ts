// Owns: LEAF check of the panel look: the trip panel, the "You are here" sign and their buttons are square and see-through, and Pip's caption sits in a square see-through box; ends while Pip is still talking (for a look at the caption).  Talks to: the scene through SIK interactables and the UI Kit text field (text set as if typed); TripPanelUI, YouAreHereSign, CompanionView, GlassStyle checks (read only).  Must not: call TripController methods or change any look.
import {Scenario} from "Leaf.lspkg/Scenarios/scenario/Scenario"
import {expect} from "Leaf.lspkg/Utils/common/Expect"
import {findSceneObjectByName, sleep} from "Leaf.lspkg/Utils/common/Utils"
import {DefaultLeafInteractor} from "Leaf.lspkg/Interactors/interactor/DefaultLeafInteractor"
import {findInteractableByName} from "Leaf.lspkg/Interactors/InteractableUtils"
import {BackPlate} from "SpectaclesUIKit.lspkg/Scripts/BackPlate"
import {Button} from "SpectaclesUIKit.lspkg/Scripts/Components/Button/Button"
import {TextInputField} from "SpectaclesUIKit.lspkg/Scripts/Components/TextInputField/TextInputField"
import {CompanionView} from "../CompanionView"
import {buttonIsGlass, plateIsGlass} from "../GlassStyle"

@component
export class GlassLookScenario extends Scenario {
  private interactor = new DefaultLeafInteractor()

  private async pinch(name: string): Promise<void> {
    const target = findInteractableByName(name, undefined, true)
    if (!target) throw new Error(`interactable "${name}" not found or not enabled`)
    await this.interactor.trigger(target)
    await sleep(300)
  }

  private async until(what: string, ok: () => boolean, timeoutMs: number): Promise<void> {
    for (let t = 0; t < timeoutMs; t += 100) {
      if (ok()) return
      await sleep(100)
    }
    throw new Error(`timed out waiting for: ${what}`)
  }

  private plate(name: string): BackPlate {
    return findSceneObjectByName(name).getComponent(BackPlate.getTypeName()) as BackPlate
  }

  private button(name: string): Button {
    return findSceneObjectByName(name).getComponent(Button.getTypeName()) as Button
  }

  async run(): Promise<void> {
    await sleep(800)
    expect(plateIsGlass(this.plate("YouAreHereSign"))).toBe(true)
    expect(buttonIsGlass(this.button("QR-Scan"))).toBe(true)

    await this.pinch("QR-Scan")
    expect(plateIsGlass(this.plate("TripPanel"))).toBe(true)
    expect(buttonIsGlass(this.button("Mode-walk"))).toBe(true)
    await this.pinch("Mode-walk")
    expect(buttonIsGlass(this.button("Place-coffee"))).toBe(true)
    await this.pinch("Place-coffee")
    // After the layout settles (UI Kit puts its rounded corners back on a resize).
    await sleep(500)
    expect(buttonIsGlass(this.button("DemoWalk"))).toBe(true)

    const dog = findSceneObjectByName("Companion").getComponent(CompanionView.getTypeName()) as CompanionView
    await this.until("dog shown", () => dog.visible, 3000)
    const box = findSceneObjectByName("TypedBox").getComponent(TextInputField.getTypeName()) as TextInputField
    box.text = "Pip, tell me a joke"
    await this.pinch("TypedGo")
    await this.until("Pip talks", () => dog.captionText !== "", 3000)
    const bg = dog.caption.backgroundSettings
    expect(bg.enabled).toBe(true)
    expect(bg.cornerRadius).toBe(0)
    expect(bg.fill.color.w < 1).toBe(true)
  }
}
