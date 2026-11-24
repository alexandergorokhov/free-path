// Owns: LEAF check of Step 1: pinch the QR (scan) → pick Step-free → pick Coffee → a lift route exists; re-scan → Walk → Store uses the short stairs.  Talks to: the scene through SIK interactables, TripController (read only).  Must not: call TripController methods directly.
import {Scenario} from "Leaf.lspkg/Scenarios/scenario/Scenario"
import {expect} from "Leaf.lspkg/Utils/common/Expect"
import {findSceneObjectByName, sleep} from "Leaf.lspkg/Utils/common/Utils"
import {DefaultLeafInteractor} from "Leaf.lspkg/Interactors/interactor/DefaultLeafInteractor"
import {findInteractableByName} from "Leaf.lspkg/Interactors/InteractableUtils"
import {TripController} from "../TripController"

@component
export class ScanModeRouteScenario extends Scenario {
  private interactor = new DefaultLeafInteractor()

  private async pinch(name: string): Promise<void> {
    const target = findInteractableByName(name, undefined, true)
    if (!target) throw new Error(`interactable "${name}" not found or not enabled`)
    await this.interactor.trigger(target)
    await sleep(300)
  }

  async run(): Promise<void> {
    await sleep(800)
    const trip = findSceneObjectByName("Trip").getComponent(TripController.getTypeName()) as TripController
    const panel = findSceneObjectByName("TripPanel")
    expect(trip.flow !== null).toBe(true)

    // Scan the sign: panel appears, asking for a mode.
    await this.pinch("QR-Scan")
    expect(panel.enabled).toBe(true)
    expect(trip.flow!.step).toBe("pickMode")
    expect(trip.flow!.start!.id).toBe("entrance")

    // Step-free → places → Coffee (floor 2): route goes by lift, never stairs.
    await this.pinch("Mode-stepFree")
    expect(trip.flow!.step).toBe("pickPlace")
    await this.pinch("Place-coffee")
    expect(trip.flow!.step).toBe("routing")
    const free = trip.flow!.route as any
    expect(free.ok).toBe(true)
    expect(free.legs.some((l: any) => l.kind === "lift")).toBe(true)
    expect(free.legs.some((l: any) => l.kind === "stairs" || l.kind === "escalator")).toBe(false)

    // New scan, Walk, Store: the shorter stairs are allowed.
    await this.pinch("QR-Scan")
    expect(trip.flow!.step).toBe("pickMode")
    await this.pinch("Mode-walk")
    await this.pinch("Place-store")
    const walk = trip.flow!.route as any
    expect(walk.ok).toBe(true)
    expect(walk.legs.some((l: any) => l.kind === "stairs")).toBe(true)
  }
}
