// Owns: LEAF check of the companion: hidden until the floor is found, then stands on floorY, has every clip it needs, keeps ~7 m ahead on a demo walk and waits at the lift.  Talks to: the scene through SIK interactables; TripController, CompanionView (read only).  Must not: call TripController or CompanionView methods.
import {Scenario} from "Leaf.lspkg/Scenarios/scenario/Scenario"
import {expect} from "Leaf.lspkg/Utils/common/Expect"
import {findSceneObjectByName, sleep} from "Leaf.lspkg/Utils/common/Utils"
import {DefaultLeafInteractor} from "Leaf.lspkg/Interactors/interactor/DefaultLeafInteractor"
import {findInteractableByName} from "Leaf.lspkg/Interactors/InteractableUtils"
import {TripController} from "../TripController"
import {CompanionView} from "../CompanionView"
import {SHIBA_CLIPS} from "../core/CompanionAnim"
import {LEAD_M} from "../core/CompanionPacer"

@component
export class CompanionScenario extends Scenario {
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
    const trip = findSceneObjectByName("Trip").getComponent(TripController.getTypeName()) as TripController
    const dog = findSceneObjectByName("Companion").getComponent(CompanionView.getTypeName()) as CompanionView

    // Every logical anim has its clip on the model.
    const names = dog.clipNames
    for (const k of Object.keys(SHIBA_CLIPS)) {
      const clip = (SHIBA_CLIPS as any)[k].clip as string
      expect(names.indexOf(clip) >= 0).toBe(true)
    }

    await this.pinch("QR-Scan")
    await this.pinch("Mode-stepFree")
    await this.pinch("Place-coffee")
    await this.until("floor found", () => trip.floorFound, 3000)
    await this.until("dog shown", () => dog.visible, 2000)
    expect(Math.abs(dog.feetY - trip.floorY!) < 1).toBe(true)

    // Standing still, the dog walks out to its lead (~7 m) on the line and stops there.
    await this.until("dog ahead", () => trip.companion.pose!.progressM - trip.cursor!.progressM > LEAD_M - 1, 8000)
    const gap = trip.companion.pose!.progressM - trip.cursor!.progressM
    expect(gap <= LEAD_M + 0.0001).toBe(true)

    await this.pinch("DemoWalk")

    // At the lift the dog waits for you instead of riding alone.
    await this.until("dog waits at the lift", () => trip.companion.state === "waitAtRide", 15000)
    expect(trip.cursor!.floor).toBe(1)
    await this.pinch("DemoWalk")
  }
}
