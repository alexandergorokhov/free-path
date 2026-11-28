// Owns: LEAF check of the floor route: thread hidden until the floor is found, chevrons cover at most 3 m ahead, no off-view arrow while the next turn is in view.  Talks to: the scene through SIK interactables; TripController and RouteView (read only).  Must not: call TripController or RouteView methods.
import {Scenario} from "Leaf.lspkg/Scenarios/scenario/Scenario"
import {expect} from "Leaf.lspkg/Utils/common/Expect"
import {findSceneObjectByName, sleep} from "Leaf.lspkg/Utils/common/Utils"
import {DefaultLeafInteractor} from "Leaf.lspkg/Interactors/interactor/DefaultLeafInteractor"
import {findInteractableByName} from "Leaf.lspkg/Interactors/InteractableUtils"
import {TripController} from "../TripController"
import {RouteView} from "../RouteView"

@component
export class RouteFloorScenario extends Scenario {
  private interactor = new DefaultLeafInteractor()

  private async pinch(name: string, settleMs = 300): Promise<void> {
    const target = findInteractableByName(name, undefined, true)
    if (!target) throw new Error(`interactable "${name}" not found or not enabled`)
    await this.interactor.trigger(target)
    if (settleMs > 0) await sleep(settleMs)
  }

  async run(): Promise<void> {
    await sleep(800)
    const trip = findSceneObjectByName("Trip").getComponent(TripController.getTypeName()) as TripController
    const view = findSceneObjectByName("RouteView").getComponent(RouteView.getTypeName()) as RouteView

    await this.pinch("QR-Scan")
    await this.pinch("Mode-stepFree")
    await this.pinch("Place-coffee", 0)

    // Right after the route starts the floor is not found yet: nothing on the floor.
    expect(trip.flow!.step).toBe("routing")
    expect(trip.floorFound).toBe(false)
    expect(view.threadVisible).toBe(false)
    expect(view.chevronCount).toBe(0)

    await sleep(1500)
    expect(trip.floorFound).toBe(true)
    expect(view.threadVisible).toBe(true)
    expect(view.chevronCount > 0).toBe(true)
    expect(view.chevronSpanM > 2.9).toBe(true)
    expect(view.chevronSpanM <= 3.0001).toBe(true)

    // First turn (left at the hall, 6 m) is straight ahead: no arrow.
    expect(trip.cursor!.next().kind).toBe("turn")
    expect(view.arrowSide).toBe(null)
  }
}
