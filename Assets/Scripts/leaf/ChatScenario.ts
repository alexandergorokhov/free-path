// Owns: LEAF check of chatting with Pip in preview: a chat phrase gets a canned (offline) reply labelled "live chat on Specs", shown in the dog's caption; a route phrase never becomes chat.  Talks to: the scene through SIK interactables and the UI Kit text field (text set as if typed); TripController, TripPanelUI, CompanionView (read only).  Must not: call TripController methods.
import {Scenario} from "Leaf.lspkg/Scenarios/scenario/Scenario"
import {expect} from "Leaf.lspkg/Utils/common/Expect"
import {findSceneObjectByName, sleep} from "Leaf.lspkg/Utils/common/Utils"
import {DefaultLeafInteractor} from "Leaf.lspkg/Interactors/interactor/DefaultLeafInteractor"
import {findInteractableByName} from "Leaf.lspkg/Interactors/InteractableUtils"
import {TextInputField} from "SpectaclesUIKit.lspkg/Scripts/Components/TextInputField/TextInputField"
import {TripController} from "../TripController"
import {TripPanelUI} from "../TripPanelUI"
import {CompanionView} from "../CompanionView"

@component
export class ChatScenario extends Scenario {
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

  private async until(what: string, ok: () => boolean, timeoutMs: number): Promise<void> {
    for (let t = 0; t < timeoutMs; t += 100) {
      if (ok()) return
      await sleep(100)
    }
    throw new Error(`timed out waiting for: ${what}`)
  }

  async run(): Promise<void> {
    await sleep(800)
    const trip = findSceneObjectByName("Trip").getComponent(TripController.getTypeName()) as TripController
    const panel = findSceneObjectByName("TripPanel").getComponent(TripPanelUI.getTypeName()) as TripPanelUI
    const dog = findSceneObjectByName("Companion").getComponent(CompanionView.getTypeName()) as CompanionView

    await this.pinch("QR-Scan")
    await this.pinch("Mode-stepFree")
    await this.pinch("Place-coffee")
    await this.until("dog shown", () => dog.visible, 3000)

    const before = trip.answers
    await this.type("Pip, tell me a joke")
    expect(trip.lastIntent).toBe("chat")
    await this.until("Pip answers", () => trip.answers === before + 1, 2000)
    expect(trip.lastAnswer!.source).toBe("offline")
    expect(panel.status.indexOf("live chat on Specs") >= 0).toBe(true)
    await sleep(100)
    expect(dog.captionText).toBe(trip.lastAnswer!.sentences[0])

    // Route questions never become chat: the route changes instead.
    await this.type("Take me to the restroom")
    expect(trip.lastIntent).toBe("route")
    expect(trip.flow!.destination!.id).toBe("restroom")
  }
}
