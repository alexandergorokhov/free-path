// Owns: the LEAF check of the preview "Auto tour" button: pinching it plays the whole demo story by itself and ends on its own (Pip answered, a heads-up shown, the voice guide and walk left off).  Talks to: the sign's AutoTour button through SIK; AutoTourDriver and TripController (read only).  Must not: press the story's buttons itself (the Auto tour does), or call TripController methods.
import {Scenario} from "Leaf.lspkg/Scenarios/scenario/Scenario"
import {expect} from "Leaf.lspkg/Utils/common/Expect"
import {findSceneObjectByName, sleep} from "Leaf.lspkg/Utils/common/Utils"
import {DefaultLeafInteractor} from "Leaf.lspkg/Interactors/interactor/DefaultLeafInteractor"
import {findInteractableByName} from "Leaf.lspkg/Interactors/InteractableUtils"
import {TripController} from "../TripController"
import {AutoTourDriver} from "../AutoTourDriver"

@component
export class AutoTourScenario extends Scenario {
  private interactor = new DefaultLeafInteractor()

  private async until(what: string, ok: () => boolean, timeoutMs: number): Promise<void> {
    for (let t = 0; t < timeoutMs; t += 200) {
      if (ok()) return
      await sleep(200)
    }
    throw new Error(`timed out waiting for: ${what}`)
  }

  async run(): Promise<void> {
    await sleep(1500)
    const tripSo = findSceneObjectByName("Trip")
    const trip = tripSo.getComponent(TripController.getTypeName()) as TripController
    const driver = tripSo.getComponent(AutoTourDriver.getTypeName()) as AutoTourDriver
    expect(driver !== null).toBe(true)
    const button = findInteractableByName("AutoTour", undefined, true)
    if (!button) throw new Error("the Auto tour button is not showing")
    const answers0 = trip.answers
    const headsUps0 = trip.headsUps
    await this.interactor.trigger(button)
    await this.until("the tour to start", () => driver.running, 3000)
    print("[AutoTourCheck] started")
    await this.until("the tour to end", () => !driver.running, 200000)
    print(`[AutoTourCheck] ended: ${driver.result}, ${driver.acts} presses`)
    expect(driver.result).toBe("done")
    expect(driver.acts >= 15).toBe(true)
    expect(trip.answers > answers0).toBe(true)
    expect(trip.headsUps > headsUps0).toBe(true)
    expect(trip.demoWalking).toBe(false)
    expect(trip.guideOn).toBe(false)
  }
}
