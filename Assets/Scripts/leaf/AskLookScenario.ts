// Owns: LEAF check of how the store-question beat looks: the open menu (with the "Take me there" offer) fits inside the preview camera view, the offer button sits below the typed box (not on it), and the item model is shown at about its set size.  Talks to: the scene through SIK interactables and the UI Kit text field (text set as if typed); ItemPeek, BackPlate (read only), the camera.  Must not: call TripController methods or change any placement.
import {Scenario} from "Leaf.lspkg/Scenarios/scenario/Scenario"
import {expect} from "Leaf.lspkg/Utils/common/Expect"
import {findSceneObjectByName, sleep} from "Leaf.lspkg/Utils/common/Utils"
import {DefaultLeafInteractor} from "Leaf.lspkg/Interactors/interactor/DefaultLeafInteractor"
import {findInteractableByName} from "Leaf.lspkg/Interactors/InteractableUtils"
import {BackPlate} from "SpectaclesUIKit.lspkg/Scripts/BackPlate"
import {TextInputField} from "SpectaclesUIKit.lspkg/Scripts/Components/TextInputField/TextInputField"
import {ItemPeek} from "../ItemPeek"

@component
export class AskLookScenario extends Scenario {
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

  async run(): Promise<void> {
    await sleep(800)
    const peek = findSceneObjectByName("ItemPeek").getComponent(ItemPeek.getTypeName()) as ItemPeek
    const cam = findSceneObjectByName("Camera Object").getComponent("Component.Camera") as Camera

    await this.pinch("QR-Scan")
    await this.pinch("Mode-walk")
    const box = findSceneObjectByName("TypedBox").getComponent(TextInputField.getTypeName()) as TextInputField
    box.text = "Does anyone sell umbrellas?"
    await this.pinch("TypedGo")
    await this.until("item shown", () => peek.hasModel, 3000)
    // Let the panel settle after the offer button appears.
    await sleep(1200)

    // The item is shown at about its set size, not 100x off (the fit maths itself is unit-tested in core/ItemFit).
    const size = peek.modelSizeCm
    print(`[AskLook] item ${peek.model} ${size.toFixed(1)} cm`)
    expect(size > 8 && size < 20).toBe(true)

    // The open menu fits inside the view, with a small margin.
    const panel = findSceneObjectByName("TripPanel")
    const plate = panel.getComponent(BackPlate.getTypeName()) as BackPlate
    const m = panel.getTransform().getWorldTransform()
    const w = plate.size.x / 2
    const h = plate.size.y / 2
    for (const [x, y] of [[-w, -h], [w, -h], [w, h], [-w, h]]) {
      const s = cam.worldSpaceToScreenSpace(m.multiplyPoint(new vec3(x, y, 0)))
      print(`[AskLook] panel corner ${s.x.toFixed(2)}, ${s.y.toFixed(2)}`)
      expect(s.x > 0.02 && s.x < 0.98 && s.y > 0.02 && s.y < 0.98).toBe(true)
    }

    // The offer button is below the typed box, not on top of it.
    const typedY = findSceneObjectByName("TypedBox").getTransform().getWorldPosition().y
    const offerY = findSceneObjectByName("TakeMeThere").getTransform().getWorldPosition().y
    print(`[AskLook] typed box y ${typedY.toFixed(1)}, offer y ${offerY.toFixed(1)}`)
    expect(typedY - offerY > 2).toBe(true)
  }
}
