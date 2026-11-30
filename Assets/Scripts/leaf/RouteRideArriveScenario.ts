// Owns: LEAF check of walking a route in preview: demo walk → off-view arrow when the lift is out of view → ride button takes the lift → arrival card within 3 m.  Talks to: the scene through SIK interactables; TripController, RouteView, TripPanelUI (read only); switches DemoCamera.walkCamera off while it runs (the arrow needs a gaze that does not follow the path) and restores it.  Must not: call TripController or RouteView methods.
import {Scenario} from "Leaf.lspkg/Scenarios/scenario/Scenario"
import {expect} from "Leaf.lspkg/Utils/common/Expect"
import {findSceneObjectByName, sleep} from "Leaf.lspkg/Utils/common/Utils"
import {DefaultLeafInteractor} from "Leaf.lspkg/Interactors/interactor/DefaultLeafInteractor"
import {findInteractableByName} from "Leaf.lspkg/Interactors/InteractableUtils"
import {TripController} from "../TripController"
import {RouteView} from "../RouteView"
import {TripPanelUI} from "../TripPanelUI"
import {DemoCamera} from "../DemoCamera"

@component
export class RouteRideArriveScenario extends Scenario {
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
    const view = findSceneObjectByName("RouteView").getComponent(RouteView.getTypeName()) as RouteView
    const panel = findSceneObjectByName("TripPanel").getComponent(TripPanelUI.getTypeName()) as TripPanelUI
    // The arrow is for a gaze that does not follow the path (as on Specs): keep the preview camera still.
    const rig = findSceneObjectByName("CameraRig").getComponent(DemoCamera.getTypeName()) as DemoCamera
    const was = rig.walkCamera
    rig.walkCamera = false
    try {
      await this.steps(trip, view, panel)
    } finally {
      rig.walkCamera = was
    }
  }

  private async steps(trip: TripController, view: RouteView, panel: TripPanelUI): Promise<void> {

    await this.pinch("QR-Scan")
    await this.pinch("Mode-stepFree")
    await this.pinch("Place-coffee")
    await this.until("floor found", () => trip.floorFound, 3000)
    await this.pinch("DemoWalk")
    expect(trip.demoWalking).toBe(true)

    // Past the hall the lift is ~34° to the left: out of view, so the arrow says look left.
    await this.until("past the hall", () => trip.cursor!.progressM > 7, 10000)
    expect(trip.cursor!.next().kind).toBe("ride")
    expect(view.arrowSide).toBe("left")
    expect(view.chevronSpanM <= 3.0001).toBe(true)

    // Demo walk stops at the lift; the notice names it.
    await this.until("at the lift", () => {
      const n = trip.cursor!.next()
      return n.kind === "ride" && n.distanceM < 0.05
    }, 10000)
    expect(panel.nextStep.indexOf("Lift ahead") >= 0).toBe(true)
    expect(trip.cursor!.floor).toBe(1)

    await this.pinch("Ride")
    expect(trip.cursor!.floor).toBe(2)

    await this.until("arrived", () => trip.cursor!.status === "arrived", 15000)
    const you = trip.you!
    const dest = trip.cursor!.destination
    expect(Math.hypot(you.x - dest.x, you.y - dest.y) <= 3).toBe(true)
    expect(panel.status.indexOf("arrived") >= 0).toBe(true)
    expect(trip.demoWalking).toBe(false)
    expect(view.chevronCount).toBe(0)
  }
}
