// Owns: LEAF check of the preview mall mock-up: after a scan it shows floor 1 with its store signs, shop furniture and the "preview only" label; after riding the lift it shows floor 2 only; on Specs it never shows.  Talks to: the scene through SIK interactables; TripController, MallView (read only).  Must not: call TripController or MallView methods.
import {Scenario} from "Leaf.lspkg/Scenarios/scenario/Scenario"
import {expect} from "Leaf.lspkg/Utils/common/Expect"
import {findSceneObjectByName, sleep} from "Leaf.lspkg/Utils/common/Utils"
import {DefaultLeafInteractor} from "Leaf.lspkg/Interactors/interactor/DefaultLeafInteractor"
import {findInteractableByName} from "Leaf.lspkg/Interactors/InteractableUtils"
import {TripController} from "../TripController"
import {MallView} from "../MallView"

@component
export class MallViewScenario extends Scenario {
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

  private isOn(name: string): boolean {
    const so = findSceneObjectByName(name)
    return !!so && so.isEnabledInHierarchy
  }

  async run(): Promise<void> {
    await sleep(800)
    const trip = findSceneObjectByName("Trip").getComponent(TripController.getTypeName()) as TripController
    const mall = findSceneObjectByName("MallView").getComponent(MallView.getTypeName()) as MallView

    // Preview: the mock-up is already around you before the scan (the sign's floor), closed off by its outer walls.
    if (global.deviceInfoSystem.isEditor()) {
      expect(mall.shownFloor).toBe(1)
      expect(["Mall outer 0", "Mall outer 1", "Mall outer 2"].some((n) => this.isOn(n))).toBe(true)
      expect(this.isOn("Mall ceiling")).toBe(true)
    }

    await this.pinch("QR-Scan")
    await this.pinch("Mode-stepFree")
    await this.pinch("Place-coffee")
    await this.until("floor found", () => trip.floorFound, 3000)
    await sleep(200)

    if (!global.deviceInfoSystem.isEditor()) {
      // Specs: the real mall is there; nothing is drawn.
      expect(mall.shownFloor).toBe(null)
      expect(mall.signTexts.length).toBe(0)
      expect(mall.propCount).toBe(0)
      return
    }

    expect(mall.shownFloor).toBe(1)
    expect(this.isOn("Mall corridor")).toBe(true)
    // Walls come in shades by the way they face; each shop's sign band has its type's colour.
    expect(["Mall wall 0", "Mall wall 1", "Mall wall 2"].filter((n) => this.isOn(n)).length >= 2).toBe(true)
    expect(this.isOn("Mall fascia outdoor")).toBe(true)
    expect(this.isOn("Mall fascia books")).toBe(true)
    expect(this.isOn("MallMockupLabel")).toBe(true)
    for (const name of ["Northwind Outdoor", "Page Turner Books", "Information desk", "Restroom", "Lift · to floor 2"]) {
      expect(mall.signTexts.indexOf(name) >= 0).toBe(true)
    }
    expect(mall.signTexts.indexOf("Coffee")).toBe(-1)
    print(`[MallView] floor 1 props: ${mall.propCount}`)
    expect(mall.propCount >= 40).toBe(true)
    expect(this.isOn("MallProps")).toBe(true)

    await this.pinch("DemoWalk")
    await this.until("at the lift", () => {
      const n = trip.cursor!.next()
      return n.kind === "ride" && n.distanceM < 0.05
    }, 15000)
    await this.pinch("Ride")
    await this.until("floor 2 shown", () => mall.shownFloor === 2, 5000)
    expect(mall.signTexts.indexOf("Coffee") >= 0).toBe(true)
    expect(mall.signTexts.indexOf("Golden Crust Bakery") >= 0).toBe(true)
    expect(mall.signTexts.indexOf("Northwind Outdoor")).toBe(-1)
    expect(mall.propCount >= 40).toBe(true)
    print(`[MallView] floor 2 signs: ${mall.signTexts.join(", ")}`)
  }
}
