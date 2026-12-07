// Owns: LEAF check of asking the mall: "Does anyone sell umbrellas?" → answer from store data (Northwind, price, stock), umbrella peek, deal chip marked Sponsored, "Take me there" routes to the shop entrance; an unknown item gets an honest not-found.  Talks to: the scene through SIK interactables and the UI Kit text field (text set as if typed); TripController, ItemPeek (read only).  Must not: call TripController methods.
import {Scenario} from "Leaf.lspkg/Scenarios/scenario/Scenario"
import {expect} from "Leaf.lspkg/Utils/common/Expect"
import {findSceneObjectByName, sleep} from "Leaf.lspkg/Utils/common/Utils"
import {DefaultLeafInteractor} from "Leaf.lspkg/Interactors/interactor/DefaultLeafInteractor"
import {findInteractableByName} from "Leaf.lspkg/Interactors/InteractableUtils"
import {TextInputField} from "SpectaclesUIKit.lspkg/Scripts/Components/TextInputField/TextInputField"
import {TripController} from "../TripController"
import {ItemPeek} from "../ItemPeek"

@component
export class StoreAskScenario extends Scenario {
  private interactor = new DefaultLeafInteractor()

  private async pinch(name: string): Promise<void> {
    const target = findInteractableByName(name, undefined, true)
    if (!target) throw new Error(`interactable "${name}" not found or not enabled`)
    await this.interactor.trigger(target)
    await sleep(300)
  }

  private async type(words: string): Promise<void> {
    const box = findSceneObjectByName("TypedBox").getComponent(TextInputField.getTypeName()) as TextInputField
    box.text = words
    await this.pinch("TypedGo")
  }

  async run(): Promise<void> {
    await sleep(800)
    const trip = findSceneObjectByName("Trip").getComponent(TripController.getTypeName()) as TripController
    const peek = findSceneObjectByName("ItemPeek").getComponent(ItemPeek.getTypeName()) as ItemPeek

    await this.pinch("QR-Scan")
    await this.pinch("Mode-stepFree")

    await this.type("Does anyone sell umbrellas?")
    expect(trip.lastIntent).toBe("store")
    expect(trip.lastStoreText.indexOf("Northwind") >= 0).toBe(true)
    expect(trip.lastStoreText.indexOf("$12") >= 0).toBe(true)
    expect(peek.model).toBe("umbrella")
    expect(peek.hasModel).toBe(true)
    expect(peek.chipText.indexOf("Sponsored") >= 0).toBe(true)
    // The deal shows once: on the chip, not again in the answer.
    expect(trip.lastStoreText.indexOf("20% off")).toBe(-1)
    const shop = trip.offer
    expect(shop !== null).toBe(true)

    await this.pinch("TakeMeThere")
    expect(trip.flow!.step).toBe("routing")
    expect(trip.flow!.destination!.id).toBe(shop!)
    expect(trip.offer).toBe(null)

    await this.type("Do you have a time machine?")
    expect(trip.lastIntent).toBe("store")
    expect(trip.offer).toBe(null)
    expect(trip.lastStoreText.toLowerCase().indexOf("couldn") >= 0).toBe(true)
  }
}
