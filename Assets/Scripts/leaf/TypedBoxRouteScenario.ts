// Owns: LEAF check of the typed box (preview stand-in for voice): "take me to the cafe" before a mode → asks the mode → routes there; a store question is not a route; "stop" ends the trip; "where's the toilet" routes mid-flow.  Talks to: the scene through SIK interactables and the UI Kit text field (text set as if typed); TripController, TripPanelUI (read only).  Must not: call TripController methods.
import {Scenario} from "Leaf.lspkg/Scenarios/scenario/Scenario"
import {expect} from "Leaf.lspkg/Utils/common/Expect"
import {findSceneObjectByName, sleep} from "Leaf.lspkg/Utils/common/Utils"
import {DefaultLeafInteractor} from "Leaf.lspkg/Interactors/interactor/DefaultLeafInteractor"
import {findInteractableByName} from "Leaf.lspkg/Interactors/InteractableUtils"
import {TextInputField} from "SpectaclesUIKit.lspkg/Scripts/Components/TextInputField/TextInputField"
import {TripController} from "../TripController"
import {TripPanelUI} from "../TripPanelUI"

@component
export class TypedBoxRouteScenario extends Scenario {
  private interactor = new DefaultLeafInteractor()

  private async pinch(name: string): Promise<void> {
    const target = findInteractableByName(name, undefined, true)
    if (!target) throw new Error(`interactable "${name}" not found or not enabled`)
    await this.interactor.trigger(target)
    await sleep(300)
  }

  /** Puts the words in the box (as the keyboard would) and pinches Go. */
  private async type(words: string): Promise<void> {
    const box = findSceneObjectByName("TypedBox").getComponent(TextInputField.getTypeName()) as TextInputField
    box.text = words
    await this.pinch("TypedGo")
  }

  async run(): Promise<void> {
    await sleep(800)
    const trip = findSceneObjectByName("Trip").getComponent(TripController.getTypeName()) as TripController
    const panel = findSceneObjectByName("TripPanel").getComponent(TripPanelUI.getTypeName()) as TripPanelUI

    await this.pinch("QR-Scan")
    expect(trip.flow!.step).toBe("pickMode")
    expect(panel.voiceNoteText.indexOf("stand-in") >= 0).toBe(true)

    await this.type("Take me to the cafe")
    expect(trip.lastIntent).toBe("route")
    expect(trip.flow!.destination!.id).toBe("coffee")
    expect(trip.flow!.step).toBe("pickMode")
    expect(panel.status.indexOf("Coffee") >= 0).toBe(true)

    await this.pinch("Mode-stepFree")
    expect(trip.flow!.step).toBe("routing")
    expect(trip.flow!.destination!.id).toBe("coffee")
    expect(trip.cursor !== null).toBe(true)

    await this.type("Do you have umbrellas?")
    expect(trip.lastIntent).toBe("store")
    expect(trip.flow!.step).toBe("routing")

    await this.type("stop")
    expect(trip.lastIntent).toBe("command")
    expect(trip.flow!.step).toBe("pickPlace")
    expect(trip.cursor).toBe(null)

    await this.type("Where's the toilet")
    expect(trip.flow!.step).toBe("routing")
    expect(trip.flow!.destination!.id).toBe("restroom")
  }
}
