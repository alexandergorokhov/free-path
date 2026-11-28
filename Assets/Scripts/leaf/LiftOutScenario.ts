// Owns: LEAF check of lift out of service: main lift out → re-route by the east lift; east lift out too → ask staff; then all lifts back (leaves the demo clean).  Talks to: the scene through SIK interactables; TripController, TripPanelUI (read only).  Must not: call TripController methods.
import {Scenario} from "Leaf.lspkg/Scenarios/scenario/Scenario"
import {expect} from "Leaf.lspkg/Utils/common/Expect"
import {findSceneObjectByName, sleep} from "Leaf.lspkg/Utils/common/Utils"
import {DefaultLeafInteractor} from "Leaf.lspkg/Interactors/interactor/DefaultLeafInteractor"
import {findInteractableByName} from "Leaf.lspkg/Interactors/InteractableUtils"
import {TripController} from "../TripController"
import {TripPanelUI} from "../TripPanelUI"

@component
export class LiftOutScenario extends Scenario {
  private interactor = new DefaultLeafInteractor()

  private async pinch(name: string): Promise<void> {
    const target = findInteractableByName(name, undefined, true)
    if (!target) throw new Error(`interactable "${name}" not found or not enabled`)
    await this.interactor.trigger(target)
    await sleep(300)
  }

  private uses(trip: TripController, id: string): boolean {
    const r = trip.flow!.route as any
    return r.ok && r.nodes.some((n: any) => n.id === id)
  }

  async run(): Promise<void> {
    await sleep(800)
    const trip = findSceneObjectByName("Trip").getComponent(TripController.getTypeName()) as TripController
    const panel = findSceneObjectByName("TripPanel").getComponent(TripPanelUI.getTypeName()) as TripPanelUI

    await this.pinch("QR-Scan")
    await this.pinch("Mode-stepFree")
    await this.pinch("Place-coffee")
    expect(this.uses(trip, "liftF1")).toBe(true)
    const closedBefore = trip.flow!.outOfService.length

    await this.pinch("LiftOut")
    expect(trip.flow!.outOfService.length).toBe(closedBefore + 1)
    expect(trip.flow!.step).toBe("routing")
    expect(this.uses(trip, "liftEastF1")).toBe(true)
    expect(this.uses(trip, "liftF1")).toBe(false)
    expect(panel.status.indexOf("out of service") >= 0).toBe(true)

    await this.pinch("LiftOut")
    expect(trip.flow!.step).toBe("askStaff")
    expect(panel.status.indexOf("ask staff") >= 0).toBe(true)

    await this.pinch("LiftOut")
    expect(trip.flow!.outOfService.length).toBe(0)
    expect(trip.flow!.step).toBe("routing")
    expect(this.uses(trip, "liftF1")).toBe(true)
  }
}
